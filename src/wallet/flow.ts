import {
  Account,
  Contract,
  Keypair,
  nativeToScVal,
  Operation,
  rpc,
  scValToNative,
  Transaction,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import {
  CONTRACT,
  NETWORK,
  USDC,
  checkDeployment,
  readOrder,
  type Order,
  addr as address,
  keyVal as bytes,
  derive,
} from '../chain'
import {
  type Action,
  type Funds,
  assertTestnet,
  checkFunds,
  hex,
  loadFunds,
  max,
  network,
  orderId,
  requireAccount,
  server,
  unit,
  usd,
} from './ledger'

export type Wallet = Pick<
  typeof import('@stellar/varial-sdk'),
  'isConnected' | 'requestAccess' | 'getNetwork' | 'getAddress' | 'signTransaction'
>

async function bounded<T>(promise: Promise<T>, seconds: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(Error('Wallet timed out. No transaction was submitted.')),
          seconds * 1000,
        )
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export async function checkWallet(api: Wallet, expected: string) {
  const [info, account] = await bounded(Promise.all([api.getNetwork(), api.getAddress()]), 10)
  if (info.error || account.error || account.address !== expected)
    throw Error('Wallet account changed or disconnected. Reconnect to review again.')
  assertTestnet(info.networkPassphrase)
  requireAccount(account.address)
}

export async function connect(api: Wallet) {
  const extension = await bounded(api.isConnected(), 10)
  if (extension.error || !extension.isConnected)
    throw Error('Open this page in a desktop browser with the Varial (Freighter) extension enabled.')
  const access = await bounded(api.requestAccess(), 90)
  if (access.error || !access.address)
    throw Error('Connection cancelled. Your wallet is still disconnected.')
  await Promise.all([network(), checkWallet(api, access.address)])
  return access.address
}

export type Intent = {
  action: Action
  sender: string
  target: string
  asset: string
  amount: bigint
  key: string
  order?: Order
}
export type Review = {
  intent: Intent
  tx: Transaction
  id?: string
  fee: bigint
  sender: Funds
  receiver?: Funds
  base: bigint
  ledger: number
}

const value = (n: bigint) => nativeToScVal(n, { type: 'i128' })
export function deriveId(i: Intent) {
  return derive(i.sender, i.target, i.key)
}

export function validate(i: Intent) {
  if (!['buy', 'approve_refund', 'pay_part', 'trust'].includes(i.action))
    throw Error('Unknown wallet action. Review again.')
  if ((i.action === 'buy' || i.action === 'trust') && i.order)
    throw Error('A new wallet action cannot carry an existing order.')
  requireAccount(i.sender)
  unit(i.asset)
  if (i.action === 'trust') {
    if (i.asset !== USDC || i.amount !== 0n || i.target) throw Error('Unexpected trustline parameters.')
    return
  }
  requireAccount(i.target)
  if (i.sender === i.target) throw Error('Merchant and customer must be different accounts.')
  if (i.amount <= 0n || i.amount > max)
    throw Error('Amount must be positive and within the Stellar account limit.')
  orderId(i.key)
  if (/^0+$/.test(i.key)) throw Error('Empty payment ID.')
  if (i.action === 'buy') return
  const order = i.order
  if (!order || i.sender !== order.merchant)
    throw Error('Only the original merchant can authorize this action.')
  orderId(order.id)
  if (order.asset !== i.asset || order.buyer !== i.target)
    throw Error('The original asset and buyer cannot change.')
  if (i.action === 'approve_refund') {
    if (order.approved || i.amount > order.amount)
      throw Error('Only one approval up to the purchase amount is allowed.')
  } else {
    if (order.parts.some((p) => p.id === i.key)) throw Error('This installment has already been paid.')
    const remainder = order.approved - order.paid
    if (i.amount > remainder) throw Error('Amount exceeds the remaining approval.')
    if (order.count >= 31 && i.amount !== remainder)
      throw Error('Installment 32 must close this order. Fill the remaining amount.')
  }
}

export function operation(i: Intent) {
  validate(i)
  if (i.action === 'trust') return Operation.changeTrust({ asset: usd })
  const contract = new Contract(CONTRACT)
  if (i.action === 'buy')
    return contract.call(
      i.action,
      address(i.sender),
      address(i.target),
      bytes(i.key),
      address(i.asset),
      value(i.amount),
    )
  const ref = bytes(i.order!.id)
  if (i.action === 'pay_part') return contract.call(i.action, ref, bytes(i.key), value(i.amount))
  return contract.call('approve_refund', ref, value(i.amount))
}

function callXdr(op: xdr.Operation) {
  if (
    op.body.type === 'invokeHostFunction' &&
    op.body.value.hostFunction.type === 'hostFunctionTypeInvokeContract'
  )
    return op.body.value.hostFunction.value.toXdr('hex')
  throw Error('Unexpected operation.')
}

export function validateAuth(intent: Intent, auth: xdr.SorobanAuthorizationEntry[]) {
  const entry = auth[0]
  if (auth.length !== 1 || entry.credentials.type !== 'sorobanCredentialsSourceAccount')
    throw Error('Unexpected signer in simulation.')
  const root = entry.rootInvocation
  const nested = root.subInvocations
  if (
    root.function.type !== 'sorobanAuthorizedFunctionTypeContractFn' ||
    root.function.value.toXdr('hex') !== callXdr(operation(intent))
  )
    throw Error('Authorization does not match the selected action.')
  if (intent.action === 'approve_refund' && !nested.length) return
  const transfer = new Contract(intent.asset).call(
    'transfer',
    address(intent.sender),
    address(intent.target),
    value(intent.amount),
  )
  if (
    intent.action === 'approve_refund' ||
    nested.length !== 1 ||
    nested[0].subInvocations.length ||
    nested[0].function.type !== 'sorobanAuthorizedFunctionTypeContractFn' ||
    nested[0].function.value.toXdr('hex') !== callXdr(transfer)
  )
    throw Error('The token authorization differs from the expected transfer.')
}

export function sameOrder(before: Order, now: Order) {
  if (
    before.id !== now.id ||
    before.asset !== now.asset ||
    before.merchant !== now.merchant ||
    before.buyer !== now.buyer ||
    before.amount !== now.amount ||
    before.approved !== now.approved ||
    before.paid !== now.paid ||
    before.count !== now.count ||
    before.ledger !== now.ledger ||
    before.approval_ledger !== now.approval_ledger ||
    before.parts.length !== now.parts.length ||
    before.parts.some((part, index) => {
      const current = now.parts[index]
      return (
        !current ||
        part.id !== current.id ||
        part.amount !== current.amount ||
        part.paid !== current.paid ||
        part.ledger !== current.ledger
      )
    })
  )
    throw Error('Order changed. Refresh it and review the updated amount.')
}

async function guard(api: Wallet, intent: Intent) {
  validate(intent)
  await Promise.all([network(), checkWallet(api, intent.sender)])
  if (intent.action === 'trust') return
  await checkDeployment()
  if (intent.order) sameOrder(intent.order, await readOrder(intent.order.id))
}

// Only the review displayed by this tab can request its exact prepared envelope.
// Consume it before any asynchronous work to prevent overlapping wallet prompts.
const prepared = new WeakMap<Review, string>()
function seal(review: Review): Review {
  prepared.set(review, review.tx.toXdr())
  return Object.freeze(review)
}

async function balances(intent: Intent, base: bigint, minimumLedger: number) {
  return Promise.all([
    loadFunds(intent.sender, base, minimumLedger),
    intent.target ? loadFunds(intent.target, base, minimumLedger) : undefined,
  ])
}

export async function prepare(api: Wallet, input: Intent): Promise<Review> {
  // A form change or refreshed queue row must never update an existing review.
  const intent = structuredClone(input)
  if (intent.order) {
    intent.order.parts.forEach((part) => Object.freeze(part))
    Object.freeze(intent.order.parts)
    Object.freeze(intent.order)
  }
  Object.freeze(intent)
  await guard(api, intent)
  const { headerXdr, sequence: ledger } = await server.getLatestLedger()
  const base = BigInt(headerXdr.baseReserve)
  const [sender, receiver] = await balances(intent, base, ledger)
  const fee = BigInt(headerXdr.baseFee)
  const { asset, amount, action } = intent
  checkFunds(action, sender, receiver, asset, amount, fee, base)
  const tx = new TransactionBuilder(new Account(intent.sender, sender.seq.toString()), {
    networkPassphrase: NETWORK,
    fee: fee.toString(),
  })
    .addOperation(operation(intent))
    .setTimeout(180)
    .build()
  if (action === 'trust') return seal({ tx, intent, sender, fee, base, ledger })
  const simulation = await server.simulateTransaction(tx)
  if (rpc.Api.isSimulationRestore(simulation))
    throw Error('Archived contract data requires restoration before a new review.')
  if (!rpc.Api.isSimulationSuccess(simulation) || !simulation.result)
    throw Error('Simulation rejected. Refresh the order and check balances, limits and installment ID.')
  validateAuth(intent, simulation.result.auth)
  const id = action === 'buy' ? deriveId(intent) : intent.order!.id
  if (action === 'buy' && hex(scValToNative(simulation.result.retval)) !== id)
    throw Error('Simulated order ID differs from the purchase reference.')
  const ready = rpc.assembleTransaction(tx, simulation).build()
  checkFunds(action, sender, receiver, asset, amount, BigInt(ready.fee), base)
  return seal({ tx: ready, intent, id, sender, receiver, fee: BigInt(ready.fee), base, ledger })
}

export function verifySignature(expected: Transaction, signedXdr: string, signer: string) {
  assertTestnet(expected.networkPassphrase)
  const signed = TransactionBuilder.fromXdr(signedXdr, NETWORK)
  if (
    !(signed instanceof Transaction) ||
    signed.source !== signer ||
    hex(signed.hash()) !== hex(expected.hash())
  )
    throw Error('Signed transaction changed. Nothing submitted.')
  if (
    signed.signatures.length !== 1 ||
    !Keypair.fromPublicKey(signer).verify(signed.hash(), signed.signatures[0].signature.value)
  )
    throw Error('Signature does not match the selected account.')
  return signed
}

async function current(api: Wallet, review: Review) {
  const { intent, tx } = review
  await guard(api, intent)
  // A trustline, issuer authorization, liability or receiving limit can
  // change independently of the sender's sequence while the wallet is open.
  const [now, head, [sender, receiver]] = await Promise.all([
    server.getAccount(intent.sender),
    server.getLatestLedger(),
    balances(intent, review.base, review.ledger),
  ])
  const expiry = Number(tx.timeBounds?.maxTime)
  if (
    BigInt(now.sequenceNumber()) + 1n !== BigInt(tx.sequence) ||
    sender.seq + 1n !== BigInt(tx.sequence) ||
    !Number.isSafeInteger(expiry) ||
    expiry <= Math.floor(Date.now() / 1000) + 2
  )
    throw Error('Sequence changed or review expired. Refresh and review again.')
  if (
    !Number.isSafeInteger(head.sequence) ||
    head.sequence < review.ledger ||
    BigInt(head.headerXdr.baseReserve) !== review.base
  )
    throw Error('Testnet ledger or reserve changed. Refresh and review again.')
  checkFunds(intent.action, sender, receiver, intent.asset, intent.amount, review.fee, review.base)
}

export async function authorize(api: Wallet, review: Review, active: () => boolean) {
  const envelope = prepared.get(review)
  if (!envelope || !prepared.delete(review) || !active())
    throw Error('Review closed. Prepare a new review.')
  await current(api, review)
  if (!active()) throw Error('Review closed.')
  if (review.tx.toXdr() !== envelope) throw Error('Transaction changed. Review again.')
  const address = review.intent.sender
  const response = await bounded(
    api.signTransaction(envelope, { address, networkPassphrase: NETWORK }),
    100,
  )
  if (response.error || !response.signedTxXdr)
    throw Error('Signature declined or cancelled. Nothing submitted.')
  if (response.signerAddress !== address) throw Error('Unexpected signing account. Nothing submitted.')
  if (!active() || review.tx.toXdr() !== envelope)
    throw Error('Review closed or changed. Nothing submitted.')
  const signed = verifySignature(review.tx, response.signedTxXdr, address)
  await current(api, review)
  if (!active()) throw Error('Review closed. Nothing submitted.')
  return signed
}

export type Pending = { intent: Intent; id?: string; hash: string; expiry: number }
export type Outcome = 'confirmed' | 'failed' | 'unresolved' | 'expired'
export async function submit(tx: Transaction): Promise<'submitted' | 'rejected' | 'unresolved'> {
  try {
    const result = await server.sendTransaction(tx)
    if (result.hash !== hex(tx.hash())) return 'unresolved'
    if (result.status === 'ERROR') return 'rejected'
    return result.status === 'TRY_AGAIN_LATER' ? 'unresolved' : 'submitted'
  } catch {
    return 'unresolved'
  }
}

// A timeout or missing result never becomes an automatic retry.
export async function confirm(pending: Pending, active: () => boolean, attempts = 12): Promise<Outcome> {
  if (!active()) return 'unresolved'
  await network()
  for (let n = 0; n < attempts && active(); n++) {
    if (n) await new Promise((resolve) => setTimeout(resolve, 1800))
    if (!active()) break
    const result = await server.getTransaction(pending.hash)
    if (!active()) return 'unresolved'
    if (result.status === 'NOT_FOUND') {
      if (
        result.latestLedgerCloseTime > pending.expiry + 10 &&
        result.oldestLedgerCloseTime < pending.expiry - 180
      )
        return 'expired'
      continue
    }
    if (result.txHash !== pending.hash) break
    if (result.status === 'FAILED') return 'failed'
    const parsed = TransactionBuilder.fromXdr(result.envelopeXdr.toXdr('base64'), NETWORK)
    if (result.status === 'SUCCESS' && hex(parsed.hash()) === pending.hash) return 'confirmed'
    break
  }
  return 'unresolved'
}
