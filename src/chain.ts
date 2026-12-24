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
export async function rpcCall<T>(method: string, params?: unknown, signal?: AbortSignal): Promise<T> {
  const timer = AbortSignal.timeout(20000)
  const response = await fetch(RPC, {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: signal ? AbortSignal.any([signal, timer]) : timer,
  })
  if (!response.ok) throw Error('Testnet HTTP ' + response.status + ' · retry later')
  const data = await response.json()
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
  const encoded = keys.map((k) => k.toXDR('base64'))
  const r = await call<Entries>('getLedgerEntries', { keys: encoded }, signal)
  if (
    !Number.isSafeInteger(r.latestLedger) ||
    r.latestLedger <= 0 ||
    !r.entries ||
    r.entries.length !== keys.length
  )
    throw Error('Ledger records missing, archived or reset. Current total unavailable.')
  return {
    latestLedger: r.latestLedger,
    entries: encoded.map((k) => {
      const e = r.entries.find((e) => e.key === k)
      if (
        !e ||
        !Number.isInteger(e.lastModifiedLedgerSeq) ||
        e.lastModifiedLedgerSeq > r.latestLedger ||
        (e.liveUntilLedgerSeq && e.liveUntilLedgerSeq < r.latestLedger)
      )
        throw Error('Record unavailable')
      return e
    }),
  }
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
  const o = decodeEntry(state.entries[0], storage(id))
  if (
    !Number.isInteger(o.count) ||
    o.count < 0 ||
    o.count > 32 ||
    state.entries.length !== o.count + 1 ||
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
  const parts = state.entries.slice(1).map((e, i) => {
    const p = decodeEntry(e, storage(id, i))
    return { ...p, id: hex(p.id) }
  })
  return { ...o, id, parts }
}
export async function readState(id: string, signal?: AbortSignal, call: Transport = rpcCall) {
  await checkDeployment(signal, call)
  const k = storage(id)
  const initial = await entries([k], signal, call)
  const { count } = decodeEntry(initial.entries[0], k)
  if (!Number.isInteger(count) || count < 0 || count > 32) throw Error('Invalid installment count')
  const state = count
    ? await entries([k, ...Array.from({ length: count }, (_, i) => storage(id, i))], signal, call)
    : initial
  return { order: decodeOrder(id, state), state }
}
export async function readOrder(id: string, signal?: AbortSignal) {
  return (await readState(id, signal)).order
}
