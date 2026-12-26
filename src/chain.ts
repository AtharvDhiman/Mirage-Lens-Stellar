import {
  Asset,
  Networks,
  StrKey,
  Address,
  Contract,
  xdr,
  scValToNative,
  hash,
} from '@stellar/stellar-sdk'
import config from '../deployments/testnet.json'

export const CONTRACT = config.contract,
  DEMO = config.partial
export const RPC = 'https://soroban-testnet.stellar.org'
export const NETWORK = Networks.TESTNET
export const ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5'
export const XLM = Asset.native().contractId(NETWORK),
  USDC = new Asset('USDC', ISSUER).contractId(NETWORK)
if (
  NETWORK !== 'Test SDF Network ; September 2015' ||
  XLM !== 'CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC' ||
  USDC !== 'CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA'
)
  throw Error('Unexpected network or asset')
export function validParty(s: string) {
  return s !== ISSUER && /^G[A-Z2-7]{55}$/.test(s) && StrKey.isValidEd25519PublicKey(s)
}
export const MAX = 9223372036854775807n,
  SCALE = 10000000n
export function parseAmount(s: string) {
  if (!/^(0|[1-9]\d{0,11})(\.\d{1,7})?$/.test(s))
    throw Error('Use digits and up to seven decimal places.')
  const [i, f = ''] = s.split('.')
  const n = BigInt(i) * SCALE + BigInt(f.padEnd(7, '0'))
  if (n > MAX) throw Error('Exceeds the Stellar account limit.')
  return n
}
export function formatAmount(n: bigint): string {
  if (n < 0n) return '-' + formatAmount(-n)
  return (
    (n / SCALE).toString() +
    ('.' + (n % SCALE).toString().padStart(7, '0')).replace(/0+$/, '').replace(/\.$/, '')
  )
}
export type Part = { id: string; amount: bigint; ledger: number; paid?: bigint }
export type Order = {
  id: string
  buyer: string
  merchant: string
  asset: string
  amount: bigint
  approved: bigint
  paid: bigint
  count: number
  parts: Part[]
  ledger?: number
  approval_ledger?: number
}
export function hex(bytes: Uint8Array) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}
export const isId = (id: string) => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id)
export function bytes(id: string) {
  if (!isId(id)) throw Error('Expected 64 lowercase hex digits.')
  return Uint8Array.from(id.match(/../g)!, (x) => parseInt(x, 16))
}
export const keyVal = (id: string) => xdr.ScVal.scvBytes(bytes(id))
export const addr = (id: string) => new Address(id).toScVal()
export const sym = (s: string) => xdr.ScVal.scvSymbol(s)
export const derive = (buyer: string, merchant: string, nonce: string) =>
  hex(hash(xdr.ScVal.scvVec([sym('lens_v1'), addr(buyer), addr(merchant), keyVal(nonce)]).toXDR()))
export type Transport = <T>(method: string, params?: unknown, signal?: AbortSignal) => Promise<T>

// A single receipt may be unavailable while its neighbors still verify. A
// rate limit or explicit backoff instead applies to the whole lookup.
export class RpcBackoff extends Error {
  constructor(status: number, after?: string | null) {
    const seconds = after && /^\d{1,5}$/.test(after) ? Number(after) : 0
    const hint = seconds
      ? 'retry in ' + seconds + (seconds === 1 ? ' second' : ' seconds')
      : 'retry later'
    super('Testnet HTTP ' + status + ' · ' + hint)
  }
}

// A transient transport error can interrupt a long verification. Retry only
// named, read-only lookups once, within the original deadline.
const retryableReads = new Set(['getNetwork', 'getLedgerEntries', 'getEvents', 'getTransaction'])
function retryDelay(signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop)
      resolve()
    }, 350)
    function stop() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', stop, { once: true })
  })
}
export async function rpcCall<T>(method: string, params?: unknown, signal?: AbortSignal): Promise<T> {
  const timer = AbortSignal.timeout(20000)
  const deadline = signal ? AbortSignal.any([signal, timer]) : timer
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  const send = () =>
    fetch(RPC, {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: deadline,
    })
  deadline.throwIfAborted()
  let response: Response | undefined
  try {
    response = await send()
  } catch (error) {
    deadline.throwIfAborted()
    if (!(error instanceof TypeError) || !retryableReads.has(method)) throw error
  }
  if (
    !response ||
    (retryableReads.has(method) &&
      [502, 503, 504].includes(response.status) &&
      !response.headers?.has('Retry-After'))
  ) {
    await retryDelay(deadline)
    deadline.throwIfAborted()
    response = await send()
  }
  deadline.throwIfAborted()
  if (!response.ok) {
    const after = response.headers?.get('Retry-After')
    if (response.status === 429 || after != null) throw new RpcBackoff(response.status, after)
    throw Error('Testnet HTTP ' + response.status + ' · retry later')
  }
  const data = await response.json()
  deadline.throwIfAborted()
  if (data.error || !data.result)
    throw Error('Testnet ' + method + ' unavailable · ' + (data.error?.message ?? 'invalid response'))
  return data.result
}
export async function network(signal?: AbortSignal, call: Transport = rpcCall) {
  const r = await call<{ passphrase: string }>('getNetwork', undefined, signal)
  if (r.passphrase !== NETWORK) throw Error('Wrong network. Stellar Testnet required.')
}
export type Entry = {
  key: string
  xdr: string
  lastModifiedLedgerSeq: number
  liveUntilLedgerSeq?: number
}
export type Entries = { latestLedger: number; entries: Entry[] }
export async function entries(keys: xdr.LedgerKey[], signal?: AbortSignal, call: Transport = rpcCall) {
  return ledgerRecords(keys, signal, call, false)
}

// Only the read-only verifier may retain a partial batch. Key 0 (the order)
// remains mandatory. Never shift a later installment into a missing index.
async function ledgerRecords(
  keys: xdr.LedgerKey[],
  signal: AbortSignal | undefined,
  call: Transport,
  allowPrefix: boolean,
) {
  const encoded = keys.map((k) => k.toXDR('base64'))
  const r = await call<Entries>('getLedgerEntries', { keys: encoded }, signal)
  if (
    !Number.isSafeInteger(r.latestLedger) ||
    r.latestLedger <= 0 ||
    !Array.isArray(r.entries) ||
    !r.entries.length ||
    r.entries.some((e) => !encoded.includes(e.key)) ||
    new Set(r.entries.map((e) => e.key)).size !== r.entries.length
  )
    throw Error('Ledger records missing, archived or reset. Current total unavailable.')
  const ordered: Entry[] = []
  for (const key of encoded) {
    const e = r.entries.find((item) => item.key === key)
    if (!e || (e.liveUntilLedgerSeq !== undefined && e.liveUntilLedgerSeq < r.latestLedger)) {
      if (allowPrefix && ordered.length) break
      throw Error('Ledger record missing, archived or reset. Current total unavailable.')
    }
    if (
      !Number.isInteger(e.lastModifiedLedgerSeq) ||
      e.lastModifiedLedgerSeq < 0 ||
      e.lastModifiedLedgerSeq > r.latestLedger ||
      (e.liveUntilLedgerSeq !== undefined && !Number.isInteger(e.liveUntilLedgerSeq))
    )
      throw Error('Record unavailable')
    ordered.push(e)
  }
  return { latestLedger: r.latestLedger, entries: ordered }
}
export function checkInstance(e: Entry, wasm = config.wasm, expected = CONTRACT) {
  const data = xdr.LedgerEntryData.fromXDR(e.xdr, 'base64')
  if (
    e.key !== new Contract(expected).getFootprint().toXDR('base64') ||
    data.type !== 'contractData' ||
    Address.fromScAddress(data.contractData.contract).toString() !== expected ||
    data.contractData.key.type !== 'scvLedgerKeyContractInstance' ||
    data.contractData.val.type !== 'scvContractInstance'
  )
    throw Error('Contract instance unavailable')
  const exec = data.contractData.val.instance.executable
  if (exec.type !== 'contractExecutableWasm' || exec.wasmHash.toString() !== wasm)
    throw Error('Unexpected contract executable')
}
export async function checkDeployment(signal?: AbortSignal, call: Transport = rpcCall) {
  await network(signal, call)
  const r = await entries([new Contract(CONTRACT).getFootprint()], signal, call)
  checkInstance(r.entries[0])
  return r.latestLedger
}
export function storage(id: string, index?: number) {
  const key = xdr.ScVal.scvVec(
    index === undefined
      ? [sym('Order'), keyVal(id)]
      : [sym('Part'), keyVal(id), xdr.ScVal.scvU32(index)],
  )
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(CONTRACT).toScAddress(),
      key,
      durability: xdr.ContractDataDurability.persistent,
    }),
  )
}
export function decodeEntry(e: Entry, key: xdr.LedgerKey) {
  const d = xdr.LedgerEntryData.fromXDR(e.xdr, 'base64')
  if (
    key.toXDR('base64') !== e.key ||
    key.type !== 'contractData' ||
    d.type !== 'contractData' ||
    d.contractData.contract.toXDR('hex') !== key.contractData.contract.toXDR('hex') ||
    d.contractData.key.toXDR('hex') !== key.contractData.key.toXDR('hex') ||
    d.contractData.durability !== xdr.ContractDataDurability.persistent
  )
    throw Error('Mismatched ledger key')
  return scValToNative(d.contractData.val)
}
export function decodeOrder(id: string, state: Entries): Order {
  return decodeRecords(id, state, false)
}

function decodeRecords(id: string, state: Entries, allowPrefix: boolean): Order {
  // A restored record can be newer than its contents, but cannot predate
  // the payment or approval already reflected in its stored counters.
  const recorded = (entry: Entry, ledger: number) =>
    Number.isInteger(entry.lastModifiedLedgerSeq) &&
    entry.lastModifiedLedgerSeq >= ledger &&
    entry.lastModifiedLedgerSeq <= state.latestLedger
  const o = decodeEntry(state.entries[0], storage(id))
  if (
    !Number.isInteger(o.count) ||
    o.count < 0 ||
    o.count > 32 ||
    (o.count === 32 && o.paid !== o.approved) ||
    state.entries.length > o.count + 1 ||
    (!allowPrefix && state.entries.length !== o.count + 1) ||
    !Number.isInteger(o.ledger) ||
    o.ledger <= 0 ||
    o.ledger > state.latestLedger ||
    !Number.isInteger(o.approval_ledger) ||
    (o.approved === 0n ? o.approval_ledger !== 0 : o.approval_ledger < o.ledger) ||
    o.approval_ledger > state.latestLedger ||
    typeof o.amount !== 'bigint' ||
    typeof o.approved !== 'bigint' ||
    typeof o.paid !== 'bigint' ||
    (o.count === 0) !== (o.paid === 0n) ||
    !validParty(o.buyer) ||
    !validParty(o.merchant) ||
    o.buyer === o.merchant ||
    ![XLM, USDC].includes(o.asset) ||
    o.amount <= 0n ||
    o.amount > MAX ||
    o.approved < 0n ||
    o.approved > o.amount ||
    o.paid < 0n ||
    o.paid > o.approved
  )
    throw Error('Inconsistent order')
  // The wallet also consumes these records without first reconciling transactions.
  const seen = new Set<string>()
  let ledger = o.approval_ledger || o.ledger
  let total = 0n
  const parts = state.entries.slice(1).map((e, i) => {
    const p = decodeEntry(e, storage(id, i))
    const part = hex(p.id)
    if (
      !isId(part) ||
      /^0+$/.test(part) ||
      seen.has(part) ||
      !Number.isInteger(p.ledger) ||
      p.ledger < ledger ||
      !recorded(e, p.ledger) ||
      typeof p.amount !== 'bigint' ||
      p.amount <= 0n ||
      total + p.amount !== p.paid
    )
      throw Error('Inconsistent installment record')
    seen.add(part)
    ledger = p.ledger
    total += p.amount
    return { ...p, id: part }
  })
  if (!recorded(state.entries[0], ledger)) throw Error('Inconsistent order write ledger')
  if (parts.length === o.count ? total !== o.paid : total >= o.paid)
    throw Error('Installments conflict with the contract total')
  return { ...o, id, parts }
}
export async function readState(id: string, signal?: AbortSignal, call: Transport = rpcCall) {
  return loadState(id, signal, call, false)
}

// Incomplete entries are useful as evidence only. Never use this for payment
// preparation, order discovery, seeding or replay.
export async function readEvidenceState(id: string, signal?: AbortSignal, call: Transport = rpcCall) {
  return loadState(id, signal, call, true)
}

async function loadState(
  id: string,
  signal: AbortSignal | undefined,
  call: Transport,
  allowPrefix: boolean,
) {
  const deploymentLedger = await checkDeployment(signal, call)
  const k = storage(id)
  const initial = await entries([k], signal, call)
  const { count } = decodeEntry(initial.entries[0], k)
  if (!Number.isInteger(count) || count < 0 || count > 32) throw Error('Invalid installment count')
  const state = count
    ? await ledgerRecords(
        [k, ...Array.from({ length: count }, (_, i) => storage(id, i))],
        signal,
        call,
        allowPrefix,
      )
    : initial
  if (initial.latestLedger < deploymentLedger || state.latestLedger < initial.latestLedger)
    throw Error('Testnet ledger moved backwards. Recheck.')
  if (initial.entries[0].xdr !== state.entries[0].xdr)
    throw Error('Order changed during lookup. Recheck.')
  return { order: decodeRecords(id, state, allowPrefix), state }
}
export async function readOrder(id: string, signal?: AbortSignal) {
  return (await readState(id, signal)).order
}
