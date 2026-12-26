import { Address, Asset, hash, scValToNative, Transaction, xdr, StrKey } from '@stellar/stellar-sdk'
import {
  CONTRACT,
  NETWORK,
  ISSUER,
  XLM,
  USDC,
  derive,
  isId,
  hex,
  bytes,
  keyVal,
  readEvidenceState,
  decodeOrder,
  rpcCall,
  RpcBackoff,
  network,
  type Order,
  type Entries,
  type Transport,
} from './chain'
import config from '../deployments/testnet.json'

export type Capture = {
  hash: string
  txHash?: string
  status: string
  ledger: number
  createdAt: string | number
  envelopeXdr: string
  resultXdr: string
  resultMetaXdr: string
}
export type Snapshot = { id: string; state: Entries; at: string }
export type Bundle = {
  version: number
  asset?: string
  issuer?: string
  funding?: Capture
  network: string
  contract: string
  wasm: string
  captured: string
  cases: Snapshot[]
  transactions: Capture[]
  simulations: {
    type: string
    code: number
    error: string
    paid: string
    observed: number
    ledger: number
    at: string
  }[]
}
export type Proof = {
  hash: string
  ledger: number
  at: number
  fee: bigint
  op: number
  event: number
  transfer?: number
  kind: string
  from: string
  to: string
  asset: string
  amount: bigint
  id: string
  part: string
  approved: bigint
  paid: bigint
  contract: string
  network: string
}
export type Decision = { status: string; reason: string; proof?: Proof }
export const explorer = (h: string) => 'https://stellar.expert/explorer/testnet/tx/' + h
export const contractLink = 'https://stellar.expert/explorer/testnet/contract/' + CONTRACT
function requireThat(v: unknown, message: string): asserts v {
  if (!v) throw new Error(message)
}
const zero = '0'.repeat(64)
export function assertSuccess(c: Capture) {
  requireThat(
    c.status === 'SUCCESS',
    c.status === 'FAILED' ? 'Failed transaction' : 'Receipt pending or unavailable',
  )
  requireThat(c.txHash === undefined || c.txHash === c.hash, 'Mismatched response hash')
  const tx = new Transaction(c.envelopeXdr, NETWORK)
  // RPC metadata is not signed. Reject impossible values and disagreements with the
  // signed time bounds or with the writes in this operation.
  const at = Number(c.createdAt)
  requireThat(
    Number.isInteger(c.ledger) &&
      c.ledger > 0 &&
      c.ledger <= 0xffffffff &&
      (typeof c.createdAt === 'number' ||
        (typeof c.createdAt === 'string' && /^[1-9]\d*$/.test(c.createdAt))) &&
      Number.isSafeInteger(at) &&
      at > 0 &&
      Number.isFinite(new Date(at * 1000).getTime()) &&
      (!tx.timeBounds ||
        (BigInt(at) >= BigInt(tx.timeBounds.minTime) &&
          (tx.timeBounds.maxTime === '0' || BigInt(at) <= BigInt(tx.timeBounds.maxTime)))),
    'Invalid receipt ledger or time',
  )
  const result = xdr.TransactionResult.fromXDR(c.resultXdr, 'base64')
  const meta = xdr.TransactionMeta.fromXDR(c.resultMetaXdr, 'base64')
  requireThat(
    hex(tx.hash()) === c.hash &&
      result.result.type === 'txSuccess' &&
      result.result.results.length === 1 &&
      tx.operations.length === 1 &&
      meta.type === 'v4' &&
      meta.v4.operations.length === 1,
    'Unsupported or inconsistent transaction',
  )
  const outcome = result.result.results[0]
  const metaOp = meta.v4.operations[0]
  requireThat(
    outcome.type === 'opInner' && outcome.value.type === tx.operations[0].type,
    'Operation result does not match the envelope',
  )
  if (outcome.value.type === 'invokeHostFunction') {
    // Stellar commits the return value and ordered contract events together.
    // Check that the result and metadata describe the same execution.
    const returnValue = meta.v4.sorobanMeta?.returnValue
    requireThat(
      outcome.value.value.type === 'invokeHostFunctionSuccess' && returnValue,
      'Missing successful contract result',
    )
    const execution = new xdr.InvokeHostFunctionSuccessPreImage({
      returnValue,
      events: metaOp.events,
    })
    requireThat(
      hex(hash(execution.toXDR())) === outcome.value.value.value.toString(),
      'Contract events or return value differ from the execution result',
    )
  }
  requireThat(
    metaOp.changes.every(
      (change) =>
        (change.type !== 'ledgerEntryCreated' && change.type !== 'ledgerEntryUpdated') ||
        change.value.lastModifiedLedgerSeq === c.ledger,
    ),
    'Receipt ledger differs from operation writes',
  )
  return {
    tx,
    fee: result.feeCharged,
    events: metaOp.events,
    changes: metaOp.changes,
  }
}
const circleLine = new Asset('USDC', ISSUER).toTrustLineXdrObject().toXDR('base64')
// The operation's before/after balances exclude transaction-level resource fees.
export function checkTransfer(
  changes: xdr.LedgerEntryChange[],
  from: string,
  to: string,
  amount: bigint,
  asset = XLM,
) {
  requireThat(asset === XLM || asset === USDC, 'Unexpected transfer asset')
  const before = new Map<string, bigint>(),
    after = new Map<string, bigint>()
  for (const change of changes) {
    if (change.type !== 'ledgerEntryState' && change.type !== 'ledgerEntryUpdated') continue
    const { data } = change.value
    const entry =
      asset === XLM
        ? data.type === 'account'
          ? data.account
          : undefined
        : data.type === 'trustline' && data.value.asset.toXDR('base64') === circleLine
          ? data.value
          : undefined
    if (!entry) continue
    const account = StrKey.encodeEd25519PublicKey(entry.accountId.ed25519.toXdrObject())
    const values = change.type === 'ledgerEntryState' ? before : after
    requireThat(!values.has(account), 'Ambiguous account balance change')
    values.set(account, entry.balance)
  }
  const delta = (address: string) => {
    if (amount === 0n && !before.has(address) && !after.has(address)) return 0n
    requireThat(before.has(address) && after.has(address), 'Missing account balance change')
    return after.get(address)! - before.get(address)!
  }
  requireThat(
    delta(from) === -amount && delta(to) === amount,
    'Account balances differ from transfer event',
  )
}
// A transfer carrying a recipient memo or muxed ID is outside the supported account
// model. Check raw map entries, including key and value types, before conversion.
function transferAmount(data: xdr.ScVal) {
  if (data.type === 'scvI128') return scValToNative(data)
  if (data.type !== 'scvMap' || data.map?.length !== 1) return undefined
  const [{ key, val }] = data.map
  if (key.type !== 'scvSymbol' || scValToNative(key) !== 'amount' || val.type !== 'scvI128')
    return undefined
  return scValToNative(val)
}

export function inspect(c: Capture): Proof {
  const { tx, fee, events, changes } = assertSuccess(c)
  const operation = tx.operations[0]
  requireThat(
    operation.type === 'invokeHostFunction' && operation.func.type === 'hostFunctionTypeInvokeContract',
    'Unsupported operation',
  )
  const inv = operation.func.invokeContract
  const contract = Address.fromScAddress(inv.contractAddress).toString()
  const fn = inv.functionName.toString(),
    args = inv.args.map((v) => scValToNative(v))
  const records = events.flatMap((ev, i) => {
    if (!ev.contractId || ev.type !== xdr.ContractEventType.contract) return []
    const { topics, data } = ev.body.v0
    const decoded = topics.map((v) => scValToNative(v))
    return [
      {
        contract: StrKey.encodeContract(ev.contractId.toXdrObject()),
        i,
        topics: decoded,
        data: decoded[0] === 'transfer' ? transferAmount(data) : scValToNative(data),
      },
    ]
  })
  const movements = records.filter((e) => e.topics[0] === 'transfer')
  const base = {
    hash: c.hash,
    ledger: c.ledger,
    at: Number(c.createdAt),
    op: 0,
    contract,
    network: NETWORK,
    fee,
  }
  if (contract !== CONTRACT) {
    requireThat(
      [XLM, USDC].includes(contract) && fn === 'transfer' && movements.length === 1,
      'Outside Mirage Lens · unlinked payment',
    )
    const t = movements[0]
    requireThat(
      t.contract === contract &&
        t.topics.length === 4 &&
        t.topics[3] === (contract === XLM ? 'native' : 'USDC:' + ISSUER) &&
        t.topics[1] === args[0] &&
        t.topics[2] === args[1] &&
        args.length === 3 &&
        t.data === args[2],
      'Unlinked or ambiguous transfer',
    )
    checkTransfer(changes, args[0], args[1], args[2], contract)
    return {
      ...base,
      kind: 'direct',
      id: '',
      part: '',
      from: args[0],
      to: args[1],
      amount: args[2],
      asset: contract,
      event: t.i,
      transfer: t.i,
      approved: 0n,
      paid: 0n,
    }
  }
  const lens = records.filter((e) => e.contract === CONTRACT)
  requireThat(lens.length === 1 && lens[0].topics.length === 2, 'Ambiguous contract event')
  const { topics, data: d, i } = lens[0]
  const kind = topics[0],
    id = hex(topics[1]),
    part = hex(d.part)
  const purchase = kind === 'purchase',
    approval = kind === 'approval'
  requireThat(
    isId(id) &&
      isId(part) &&
      typeof d.amount === 'bigint' &&
      d.amount > 0n &&
      [XLM, USDC].includes(d.asset),
    'Invalid amount or asset',
  )
  if (purchase) {
    requireThat(
      fn === 'buy' &&
        args.length === 5 &&
        d.buyer === args[0] &&
        d.merchant === args[1] &&
        id === derive(args[0], args[1], hex(args[2])) &&
        args[3] === d.asset &&
        args[4] === d.amount &&
        part === zero,
      'Purchase invocation mismatch',
    )
  } else if (approval) {
    requireThat(
      fn === 'approve_refund' &&
        args.length === 2 &&
        hex(args[0]) === id &&
        args[1] === d.amount &&
        part === zero &&
        movements.length === 0,
      'Approval mismatch',
    )
  } else {
    requireThat(
      kind === 'refund' &&
        fn === 'pay_part' &&
        args.length === 3 &&
        hex(args[0]) === id &&
        hex(args[1]) === part &&
        part !== zero &&
        args[2] === d.amount,
      'Refund invocation mismatch',
    )
  }
  const from = purchase ? d.buyer : d.merchant,
    to = purchase ? d.merchant : d.buyer
  checkTransfer(changes, from, to, approval ? 0n : d.amount, d.asset)
  const t = movements[0]
  if (!approval) {
    requireThat(
      movements.length === 1 &&
        t.contract === d.asset &&
        t.topics.length === 4 &&
        t.topics[3] === (d.asset === XLM ? 'native' : 'USDC:' + ISSUER),
      'Missing or ambiguous asset transfer',
    )
    requireThat(
      t.topics[1] === from && t.topics[2] === to && t.data === d.amount,
      'Transfer direction, muxing or amount mismatch',
    )
  }
  return {
    ...base,
    id,
    part,
    kind,
    from,
    to,
    asset: d.asset,
    amount: d.amount,
    approved: d.approved,
    paid: d.paid,
    event: i,
    transfer: t?.i,
  }
}
export function reconcile(order: Order, proofs: Proof[], problems: string[] = []) {
  const rows: Decision[] = [],
    positions = new Set<string>(),
    logical = new Map<string, Proof>()
  const add = (proof: Proof, status: string, reason: string) => rows.push({ proof, status, reason })
  const errors = [...problems]
  let sum = 0n
  const cumulative = order.parts.map((p) => (sum += p.amount))
  const gap = order.parts.length < order.count
  if (gap) {
    const missing = order.parts.length + 1
    errors.push(
      'Installment record ' + missing + ' of ' + order.count + ' missing or archived.',
      'Only earlier records can be checked.',
    )
  }
  if (
    (gap ? sum >= order.paid : sum !== order.paid) ||
    order.parts.length > order.count ||
    new Set(order.parts.map((p) => p.id)).size !== order.parts.length ||
    order.parts.some((p, i) => p.amount <= 0n || p.paid !== cumulative[i]) ||
    order.approved > order.amount ||
    order.paid > order.approved
  )
    errors.push('Stored amounts conflict')
  for (const p of proofs) {
    const purchase = p.kind === 'purchase',
      approval = p.kind === 'approval'
    const key = [p.network, p.hash, p.op, p.event].join('/')
    if (positions.has(key)) {
      add(p, 'Duplicate', 'This operation and event were already checked.')
      continue
    }
    positions.add(key)
    if (p.network !== NETWORK) {
      add(p, 'Wrong network', 'Only Stellar Testnet is supported.')
      continue
    }
    if (p.asset !== order.asset) {
      add(p, 'Wrong asset', 'Asset contract or issuer differs from the order.')
      continue
    }
    if (p.kind === 'direct') {
      add(
        p,
        p.to !== order.buyer ? 'Wrong wallet' : 'Unlinked',
        p.to !== order.buyer
          ? 'Destination differs from the original buyer.'
          : 'Direct transfer outside the refund contract.',
      )
      continue
    }
    if (p.contract !== CONTRACT) {
      add(p, 'Unlinked', 'Different contract.')
      continue
    }
    if (p.id !== order.id) {
      add(p, 'Wrong order', 'Order keys differ.')
      continue
    }
    if (
      p.from !== (purchase ? order.buyer : order.merchant) ||
      p.to !== (purchase ? order.merchant : order.buyer)
    ) {
      add(p, 'Wrong wallet', 'The addresses differ from the order.')
      continue
    }
    const index = order.parts.findIndex((q) => q.id === p.part)
    const rec = order.parts[index]
    const ok = purchase
      ? p.amount === order.amount && p.ledger === order.ledger && p.approved === 0n && p.paid === 0n
      : approval
        ? p.amount === order.approved &&
          p.approved === order.approved &&
          p.paid === 0n &&
          p.ledger === order.approval_ledger
        : p.kind === 'refund' &&
          rec &&
          p.amount === rec.amount &&
          p.ledger === rec.ledger &&
          p.approved === order.approved &&
          p.paid === cumulative[index]
    if (!ok) {
      add(p, 'Needs review', 'Stored receipt and transaction disagree.')
      errors.push('Evidence conflict')
      continue
    }
    const k = p.kind + '/' + p.part
    if (logical.has(k)) {
      if (logical.get(k)!.hash !== p.hash) errors.push('Conflicting installment references')
      add(p, 'Duplicate', 'Already linked to this order and installment.')
      continue
    }
    logical.set(k, p)
    add(
      p,
      purchase ? 'Purchase' : approval ? 'Approved' : 'Included',
      purchase
        ? 'Buyer paid the merchant through this contract.'
        : approval
          ? 'The merchant recorded a promise. No funds moved.'
          : 'The invocation, refund event, stored receipt and token movement agree.',
    )
  }
  const matches = rows.filter((r) => r.status === 'Included')
  const checked = matches.reduce((n, r) => n + r.proof!.amount, 0n)
  if (!logical.has('purchase/' + zero)) errors.push('Purchase receipt missing')
  if (order.approved && !logical.has('approval/' + zero)) errors.push('Approval receipt missing')
  if (matches.length !== order.count || checked !== order.paid)
    errors.push('Installment history incomplete')
  const known = errors.length === 0 && order.approved > 0n
  return {
    order,
    rows,
    errors,
    checked,
    returned: known ? checked : null,
    remaining: known ? order.approved - checked : null,
  }
}
export type Report = ReturnType<typeof reconcile>
export function validateBundle(raw: string): Bundle {
  requireThat(raw.length <= 1500000, 'Evidence exceeds size limit')
  const bundle: Bundle = JSON.parse(raw)
  const circle = bundle.asset === USDC
  requireThat(
    bundle.version === 1 &&
      bundle.contract === CONTRACT &&
      bundle.network === NETWORK &&
      bundle.wasm === config.wasm &&
      bundle.cases.length === (circle ? 3 : 4) &&
      (!circle || (bundle.issuer === ISSUER && bundle.cases.every((c) => c.id === config.usdc))) &&
      bundle.transactions.length <= 40,
    'Unknown evidence version or deployment',
  )
  requireThat(
    hex(hash(new TextEncoder().encode(JSON.stringify(bundle)))) ===
      (circle ? config.usdcChecksum : config.checksum),
    'Bundle differs from the published capture. Check the public reference instead.',
  )
  return bundle
}
export function replay(bundle: Bundle, index: number) {
  const { id, state } = bundle.cases[index]
  const order = decodeOrder(id, state)
  const proofs = bundle.transactions
    .map(inspect)
    .filter(
      (p) => (p.id === id && p.ledger <= state.latestLedger) || (index === 0 && p.kind === 'direct'),
    )
  if (index === 0 && order.asset === XLM) {
    const first = proofs.find((p) => p.kind === 'refund')
    if (first) proofs.push(first)
  }
  return reconcile(order, proofs)
}
type Page = { events: { txHash: string; ledger: number; topic: string[] }[]; cursor?: string }
export async function findEvents(
  id: string,
  ledger: number,
  signal?: AbortSignal,
  call: Transport = rpcCall,
) {
  let cursor: string | undefined
  const hashes = new Set<string>()
  for (let page = 0; page < 5; page++) {
    const r: Page = await call<Page>(
      'getEvents',
      {
        ...(cursor ? {} : { startLedger: ledger, endLedger: ledger + 1 }),
        filters: [
          { type: 'contract', contractIds: [CONTRACT], topics: [['*', keyVal(id).toXDR('base64')]] },
        ],
        pagination: { limit: 40, ...(cursor ? { cursor } : {}) },
      },
      signal,
    )
    for (const e of r.events) if (e.ledger === ledger && isId(e.txHash)) hashes.add(e.txHash)
    if (r.events.length < 40) return [...hashes]
    if (!r.cursor || r.cursor === cursor) throw Error('Event page unavailable')
    cursor = r.cursor
  }
  throw Error('Event page limit reached')
}
export async function receipt(h: string, signal?: AbortSignal, call: Transport = rpcCall) {
  bytes(h)
  const tx = await call<Omit<Capture, 'hash'> & { hash?: string }>('getTransaction', { hash: h }, signal)
  requireThat(
    tx.status === 'SUCCESS',
    tx.status === 'FAILED' ? 'Failed transaction' : 'Receipt unavailable or outside RPC history',
  )
  requireThat(tx.hash === undefined || tx.hash === h, 'Mismatched response hash')
  return inspect({ ...tx, hash: h })
}
export async function byHash(h: string, signal?: AbortSignal) {
  await network(signal)
  return receipt(h, signal)
}
export async function live(
  id: string,
  extra: string[] = [],
  cancel?: AbortSignal,
  call: Transport = rpcCall,
) {
  // Up to 34 ledgers and 48 receipts share this budget, including both
  // snapshots and any per-request retries. Never turn a global stop into
  // a string of individual missing receipts or a partial verdict.
  const budget = AbortSignal.timeout(90000)
  const signal = cancel ? AbortSignal.any([cancel, budget]) : budget
  const checkStop = (error: unknown) => {
    signal.throwIfAborted()
    if (error instanceof RpcBackoff) throw error
  }
  signal.throwIfAborted()
  const { order, state } = await readEvidenceState(id, signal, call)
  const ledgers = [
    ...new Set(
      [order.ledger!, order.approval_ledger!, ...order.parts.map((p) => p.ledger)].filter(Boolean),
    ),
  ]
  const hashes = new Set(extra),
    errors: string[] = [],
    proofs: Proof[] = []
  for (const seq of ledgers) {
    try {
      for (const h of await findEvents(id, seq, signal, call)) hashes.add(h)
    } catch (e) {
      checkStop(e)
      errors.push('Ledger ' + seq + ' event lookup unavailable')
    }
  }
  if (hashes.size > 48) throw Error('Too many receipts to check')
  for (const h of hashes) {
    try {
      proofs.push(await receipt(h, signal, call))
    } catch (e) {
      checkStop(e)
      errors.push(h.slice(0, 8) + ' · ' + (e instanceof Error ? e.message : 'unavailable'))
    }
  }
  const latest = await readEvidenceState(id, signal, call)
  signal.throwIfAborted()
  if (
    latest.state.latestLedger < state.latestLedger ||
    latest.state.entries.length !== state.entries.length ||
    latest.state.entries.some((e, i) => e.xdr !== state.entries[i].xdr)
  )
    errors.push('Order changed during verification. Recheck.')
  return {
    report: reconcile(order, proofs, errors),
    ledger: state.latestLedger,
    at: new Date().toISOString(),
  }
}
