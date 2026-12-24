import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  Account,
  Contract,
  Keypair,
  Networks,
  SorobanDataBuilder,
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
} from '@stellar/stellar-sdk'
import {
  CONTRACT,
  ISSUER,
  NETWORK,
  USDC,
  XLM,
  addr,
  checkDeployment,
  hex,
  keyVal,
  readOrder,
  type Order,
} from '../src/chain'
import * as ledger from '../src/wallet/ledger'
import { checkFunds, fundsOf, max, recent, server, status, type Funds } from '../src/wallet/ledger'
import {
  authorize,
  checkWallet,
  confirm,
  connect,
  deriveId,
  operation,
  prepare,
  sameOrder,
  submit,
  validate,
  validateAuth,
  verifySignature,
  type Intent,
  type Wallet,
} from '../src/wallet/flow'

vi.mock('../src/chain', async (importOriginal) => {
  const sdk = await import('@stellar/stellar-sdk')
  return {
    ...(await importOriginal<typeof import('../src/chain')>()),
    CONTRACT: sdk.StrKey.encodeContract(new Uint8Array(32).fill(11)),
    checkDeployment: vi.fn().mockResolvedValue(10),
    readOrder: vi.fn(),
  }
})

const owner = Keypair.random()
const merchant = owner.publicKey()
const buyer = Keypair.random().publicKey()
const id = 'aa'.repeat(32)
const key = 'bb'.repeat(32)
const asset = USDC
const order: Order = {
  id,
  buyer,
  merchant,
  asset,
  amount: 1000n,
  approved: 400n,
  paid: 250n,
  count: 1,
  parts: [{ id: 'cc'.repeat(32), amount: 250n, ledger: 9 }],
}
const pay: Intent = {
  action: 'pay_part',
  sender: merchant,
  target: buyer,
  asset,
  amount: 150n,
  key,
  order,
}
const buy: Intent = { action: 'buy', sender: merchant, target: buyer, asset, amount: 150n, key }
const approve: Intent = {
  ...pay,
  action: 'approve_refund',
  order: { ...order, approved: 0n, paid: 0n, count: 0, parts: [] },
}
const trust: Intent = { action: 'trust', sender: merchant, target: '', asset, amount: 0n, key }
const funds: Funds = {
  seq: 3n,
  spendable: 6000000n,
  room: 900n,
  reserved: 10000000n,
  line: { spendable: 1000n, room: 1000n, authorized: true },
}
function adapter(): Wallet {
  return {
    isConnected: async () => ({ isConnected: true }),
    requestAccess: async () => ({ address: merchant }),
    getAddress: async () => ({ address: merchant }),
    getNetwork: async () => ({ network: 'TESTNET', networkPassphrase: NETWORK }),
    signTransaction: vi.fn(async (s: string) => {
      const signed = TransactionBuilder.fromXdr(s, NETWORK)
      signed.sign(owner)
      return { signedTxXdr: signed.toXdr(), signerAddress: merchant }
    }),
  }
}
function invocation(op: xdr.Operation, subInvocations: xdr.SorobanAuthorizedInvocation[] = []) {
  if (
    op.body.type !== 'invokeHostFunction' ||
    op.body.value.hostFunction.type !== 'hostFunctionTypeInvokeContract'
  )
    throw Error()
  const fn = xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(
    op.body.value.hostFunction.value,
  )
  return new xdr.SorobanAuthorizedInvocation({ function: fn, subInvocations })
}
function auth(i: Intent, to = i.target) {
  const nested =
    i.action === 'approve_refund'
      ? []
      : [
          invocation(
            new Contract(i.asset).call(
              'transfer',
              addr(i.sender),
              addr(to),
              nativeToScVal(i.amount, { type: 'i128' }),
            ),
          ),
        ]
  return [
    new xdr.SorobanAuthorizationEntry({
      credentials: xdr.SorobanCredentials.sorobanCredentialsSourceAccount(),
      rootInvocation: invocation(operation(i), nested),
    }),
  ]
}
function fakeLedger(i: Intent) {
  vi.spyOn(server, 'getLatestLedger').mockResolvedValue({
    headerXdr: { baseReserve: 5000000, baseFee: 100 },
    sequence: 21,
  } as rpc.Api.GetLatestLedgerResponse)
  vi.spyOn(ledger, 'loadFunds').mockResolvedValue(
    i.action === 'trust' ? { ...funds, line: undefined } : funds,
  )
  vi.spyOn(server, 'getAccount').mockResolvedValue(new Account(merchant, '3'))
  if (i.order) vi.mocked(readOrder).mockResolvedValue(i.order)
  if (i.action !== 'trust')
    vi.spyOn(server, 'simulateTransaction').mockResolvedValue({
      _parsed: true,
      latestLedger: 21,
      events: [],
      id: '1',
      minResourceFee: '550',
      transactionData: new SorobanDataBuilder().setResourceFee('550'),
      result: { auth: auth(i), retval: i.action === 'buy' ? keyVal(deriveId(i)) : xdr.ScVal.scvVoid() },
    })
}

beforeEach(() => {
  vi.spyOn(server, 'getNetwork').mockResolvedValue({ passphrase: NETWORK, protocolVersion: '30' })
  vi.spyOn(server, 'sendTransaction').mockRejectedValue(Error('No real submission in this test'))
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('Varial adapter with mocked RPC', () => {
  it('requires the extension and explicit connection', async () => {
    const api = adapter()
    api.isConnected = async () => ({ isConnected: false })
    await expect(connect(api)).rejects.toThrow('extension')
    api.isConnected = async () => ({ isConnected: true })
    api.requestAccess = async () => ({ address: '' })
    await expect(connect(api)).rejects.toThrow('cancelled')
    expect(api.signTransaction).not.toHaveBeenCalled()
  })
  it('rejects mismatched wallet and RPC passphrases independently', async () => {
    const api = adapter()
    api.getNetwork = async () => ({ network: 'TESTNET', networkPassphrase: Networks.PUBLIC })
    await expect(connect(api)).rejects.toThrow('Wrong network')
    vi.mocked(server.getNetwork).mockResolvedValue({
      passphrase: Networks.PUBLIC,
      protocolVersion: '30',
    })
    await expect(prepare(adapter(), buy)).rejects.toThrow('Wrong network')
    expect(checkDeployment).not.toHaveBeenCalled()
  })
  it('notices a changed wallet account', async () => {
    await expect(checkWallet(adapter(), buyer)).rejects.toThrow('changed')
  })
  it.each([buy, pay, approve, trust])(
    'prepares and signs a mock $action with the exact SDK payload',
    async (i) => {
      fakeLedger(i)
      const api = adapter()
      const review = await prepare(api, i)
      expect(review.fee).toBe(i.action === 'trust' ? 100n : 650n)
      expect(api.signTransaction).not.toHaveBeenCalled()
      const signed = await authorize(api, review, () => true)
      expect(hex(signed.hash())).toBe(hex(review.tx.hash()))
      expect(api.signTransaction).toHaveBeenCalledOnce()
      expect(server.sendTransaction).not.toHaveBeenCalled()
    },
  )
  it('rejects cancelled signatures and never submits', async () => {
    fakeLedger(pay)
    const api = adapter()
    const review = await prepare(api, pay)
    api.signTransaction = async () => ({ signedTxXdr: '', signerAddress: '' })
    await expect(authorize(api, review, () => true)).rejects.toThrow('cancelled')
    expect(server.sendTransaction).not.toHaveBeenCalled()
  })
  it('requires renewed review when the source sequence changes', async () => {
    fakeLedger(pay)
    const api = adapter()
    const review = await prepare(api, pay)
    vi.mocked(server.getAccount).mockResolvedValue(new Account(merchant, '4'))
    await expect(authorize(api, review, () => true)).rejects.toThrow('Sequence changed')
    expect(api.signTransaction).not.toHaveBeenCalled()
  })
  it('blocks account changes during wallet signing', async () => {
    fakeLedger(pay)
    const api = adapter()
    const review = await prepare(api, pay)
    const original = api.signTransaction
    api.signTransaction = async (s) => {
      api.getAddress = async () => ({ address: buyer })
      return original(s)
    }
    await expect(authorize(api, review, () => true)).rejects.toThrow('changed')
  })
  it('rejects tampered amount, different signing key and unsigned envelope', async () => {
    fakeLedger(pay)
    const review = await prepare(adapter(), pay)
    const changed = new TransactionBuilder(new Account(merchant, '3'), {
      fee: '100',
      networkPassphrase: NETWORK,
    })
      .addOperation(operation({ ...pay, amount: 1n }))
      .setTimeout(60)
      .build()
    changed.sign(owner)
    expect(() => verifySignature(review.tx, changed.toXdr(), merchant)).toThrow('changed')
    expect(() => verifySignature(review.tx, review.tx.toXdr(), merchant)).toThrow('Signature')
    const altered = TransactionBuilder.fromXdr(review.tx.toXdr(), NETWORK)
    altered.sign(Keypair.random())
    expect(() => verifySignature(review.tx, altered.toXdr(), merchant)).toThrow('Signature')
  })
  it('rejects unexpected nested destination, different action and missing authorization', () => {
    expect(() => validateAuth(pay, auth(pay, merchant))).toThrow('transfer')
    expect(() => validateAuth(pay, auth(approve))).toThrow('action')
    expect(() => validateAuth(pay, [])).toThrow('signer')
  })
  it('keeps a missing confirmation unresolved and checks the envelope on success', async () => {
    fakeLedger(pay)
    const tx = (await prepare(adapter(), pay)).tx
    const hash = hex(tx.hash())
    const pending = { intent: pay, id, hash, expiry: 0 }
    await expect(submit(tx)).resolves.toBe('unresolved')
    vi.spyOn(server, 'getTransaction').mockResolvedValue({
      status: 'NOT_FOUND',
    } as rpc.Api.GetTransactionResponse)
    await expect(confirm(pending, () => true, 1)).resolves.toBe('unresolved')
    vi.mocked(server.getTransaction).mockResolvedValue({
      status: 'NOT_FOUND',
      latestLedgerCloseTime: 220,
      oldestLedgerCloseTime: 1,
    } as rpc.Api.GetTransactionResponse)
    await expect(confirm({ ...pending, expiry: 200 }, () => true, 1)).resolves.toBe('expired')
    vi.mocked(server.getTransaction).mockResolvedValue({
      status: 'SUCCESS',
      txHash: hash,
      envelopeXdr: tx.toEnvelope(),
    } as rpc.Api.GetTransactionResponse)
    await expect(confirm(pending, () => true, 1)).resolves.toBe('confirmed')
    vi.mocked(server.getTransaction).mockResolvedValue({
      status: 'FAILED',
      txHash: hash,
    } as rpc.Api.GetTransactionResponse)
    await expect(confirm(pending, () => true, 1)).resolves.toBe('failed')
    expect(server.sendTransaction).toHaveBeenCalledOnce()
  })
})

describe('merchant limits and Testnet USDC preflight', () => {
  it('reserves include sponsorship and liabilities', () => {
    const account = {
      numSubEntries: 3,
      balance: 100n,
      seqNum: 3n,
      ext: {
        value: {
          ext: { value: { numSponsored: 1, numSponsoring: 2 } },
          liabilities: { selling: 4n, buying: 7n },
        },
      },
    } as xdr.AccountEntry
    const line = {
      balance: 30n,
      limit: 41n,
      flags: 1,
      ext: { value: { liabilities: { selling: 2n, buying: 3n } } },
    } as xdr.TrustLineEntry
    expect(fundsOf(account, 5n, line)).toEqual({
      seq: 3n,
      spendable: 66n,
      reserved: 30n,
      room: max - 107n,
      line: { spendable: 28n, room: 8n, authorized: true },
    })
  })
  it('requires positive balances after fees and offers, and enough recipient room', () => {
    const check = (sender: Funds, receiver: Funds, token: string) =>
      checkFunds('buy', sender, receiver, token, 150n, 10n, 5n)
    expect(() => check({ ...funds, spendable: 159n }, funds, XLM)).toThrow('Insufficient')
    expect(() => check({ ...funds, spendable: 160n }, funds, XLM)).not.toThrow()
    expect(() => check(funds, { ...funds, room: 149n }, XLM)).toThrow('limit')
    expect(() => check({ ...funds, line: { ...funds.line!, spendable: 149n } }, funds, USDC)).toThrow(
      'USDC',
    )
    expect(() => check(funds, { ...funds, line: { ...funds.line!, room: 149n } }, USDC)).toThrow('limit')
  })
  it('refuses missing, unauthorized, same-symbol substitute and existing trustlines', () => {
    const bare = { ...funds, line: undefined }
    expect(() => checkFunds('buy', bare, funds, USDC, 10n, 1n, 2n)).toThrow('missing')
    expect(() => checkFunds('buy', funds, bare, USDC, 10n, 1n, 2n)).toThrow('other party')
    expect(() =>
      checkFunds(
        'pay_part',
        funds,
        { ...funds, line: { ...funds.line!, authorized: false } },
        USDC,
        1n,
        2n,
        3n,
      ),
    ).toThrow('authorization')
    expect(() => checkFunds('buy', funds, funds, 'USDC', 10n, 1n, 2n)).toThrow('issuer')
    expect(() => checkFunds('trust', funds, undefined, USDC, 0n, 1n, 2n)).toThrow('already exists')
    expect(() => checkFunds('trust', { ...bare, spendable: 2n }, undefined, USDC, 0n, 1n, 2n)).toThrow(
      'reserve',
    )
  })
  it('checks caps, immutable parties and replay keys', () => {
    expect(() => validate({ ...pay, amount: 151n })).toThrow('remaining')
    expect(() => validate({ ...pay, order: { ...order, count: 31 }, amount: 140n })).toThrow(
      'must close',
    )
    expect(() => validate({ ...pay, amount: 0n })).toThrow('positive')
    expect(() => validate({ ...pay, key: order.parts[0].id })).toThrow('already')
    expect(() => validate({ ...pay, target: Keypair.random().publicKey() })).toThrow('buyer')
    expect(() => validate({ ...pay, asset: XLM })).toThrow('asset')
    expect(() => validate({ ...pay, sender: Keypair.random().publicKey() })).toThrow('merchant')
    expect(() => validate({ ...approve, order })).toThrow('approval')
    expect(() => sameOrder(order, { ...order, paid: 400n })).toThrow('changed')
    for (const bad of [ISSUER, CONTRACT, 'G123', 'M123', StrKey.encodeContract(new Uint8Array(32))]) {
      expect(() => validate({ ...buy, target: bad })).toThrow('G account')
    }
  })
  it('labels the active stages correctly', () => {
    expect(
      [approve.order!, { ...order, paid: 0n }, order, { ...order, paid: 400n }].map(status),
    ).toEqual(['Purchased', 'Approved', 'Partial', 'Refunded'])
  })
  it('paginates known-contract events, deduplicates IDs and rechecks merchant from state', async () => {
    const event = {
      contractId: new Contract(CONTRACT),
      ledger: 9999,
      topic: [xdr.ScVal.scvSymbol('purchase'), keyVal(id)],
      value: nativeToScVal({ merchant: addr(merchant) }),
    }
    vi.spyOn(server, 'getHealth').mockResolvedValue({
      latestLedger: 10000,
      oldestLedger: 20,
      status: 'healthy',
      ledgerRetentionWindow: 10000,
    })
    vi.spyOn(server, 'getEvents').mockResolvedValue({
      events: Array(12).fill(event),
      cursor: 'next',
    } as rpc.Api.GetEventsResponse)
    vi.mocked(readOrder).mockResolvedValue(order)
    const page = await recent(merchant)
    expect(page.rows).toEqual([order])
    expect(readOrder).toHaveBeenCalledOnce()
    expect(server.getEvents).toHaveBeenCalledWith({
      startLedger: 2001,
      endLedger: 10001,
      limit: 12,
      filters: [{ type: 'contract', contractIds: [CONTRACT] }],
    })
    vi.mocked(readOrder).mockResolvedValue({ ...order, merchant: buyer })
    expect((await recent(merchant, page.next)).rows).toEqual([])
    expect(server.getEvents).toHaveBeenLastCalledWith({
      cursor: 'next',
      limit: 12,
      filters: [{ type: 'contract', contractIds: [CONTRACT] }],
    })
  })
})
