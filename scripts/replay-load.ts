// Exercise interleaved lookups using the same live verifier as the website.
// No public RPC, wallet prompts, signing requests or submitted transactions.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { NETWORK, USDC, XLM, type Entries, type Transport } from '../src/chain'
import { live, validateBundle, type Capture, type Snapshot } from '../src/verify'
import config from '../deployments/testnet.json'
import wallet from '../evidence/varial/manifest.json'
import { replayVarial } from './verify-varial'

assert.equal(process.argv.length, 2, 'Run without arguments')
let attempts = 0
globalThis.fetch = async () => {
  attempts++
  throw Error('Offline check attempted a network call')
}
const read = (name: string) =>
  readFileSync(new URL('../evidence/' + name + '.json', import.meta.url), 'utf8')
const native = validateBundle(read('testnet/bundle'))
const circle = validateBundle(read('testnet/usdc'))
const raw = read('varial/archive')
replayVarial(raw) // Validate the extension capture before using any records.
const extension: { state: Entries; transactions: Capture[] } = JSON.parse(raw)
const instance: Entries = JSON.parse(read('testnet/deployment')).inst
const transactions = [...native.transactions, ...circle.transactions, ...extension.transactions]
const byHash = new Map(transactions.map((t) => [t.hash, t]))
const byLedger = new Map(transactions.map((t) => [t.ledger, t]))
assert.equal(byHash.size, 16)
assert.equal(byLedger.size, 16, 'Expected one capture per ledger in this sample')

const snapshots: Snapshot[] = [
  ...native.cases,
  ...circle.cases,
  { id: wallet.orderId, state: extension.state, at: wallet.checkedAt },
]
const unit = 10_000_000n
// Check outcomes against the purchase schedules independently of live().
const schedule = [
  { id: config.partial, asset: XLM, amount: 100, approved: 40, parts: [25] },
  ...[[], [25], [25, 15]].map((parts) => ({
    id: config.complete,
    asset: XLM,
    amount: 100,
    approved: 40,
    parts,
  })),
  ...[[], [1], [1, 1]].map((parts) => ({ id: config.usdc, asset: USDC, amount: 3, approved: 2, parts })),
  { id: wallet.orderId, asset: XLM, amount: 100, approved: 100, parts: [25, 75] },
]
const modes = [
  'base',
  'duplicates',
  'foreign',
  'reordered',
  'missing',
  'cursor',
  'cancel',
  'changed',
] as const
type Mode = (typeof modes)[number]
type Params = { keys: string[]; startLedger: number; pagination: { cursor?: string }; hash: string }
const txIds = new Set<string>()
let reads = 0,
  delivered = 0
const timings = { confirmed: [] as number[], withheld: [] as number[], cancelled: [] as number[] }

async function verify(index: number, mode: Mode) {
  const original = snapshots[index]
  const expected = schedule[index]
  const paid = BigInt(expected.parts.reduce((s, n) => s + n, 0)) * unit
  assert.equal(original.id, expected.id)
  // Where available, switch to the next captured state of the same order.
  // For final snapshots, let the final installment record disappear on re-read.
  const next = snapshots[index + 1]
  const advances = next?.id === original.id
  const control = new AbortController()
  let pass = 0,
    eventPages = 0

  const served: string[] = []
  const call: Transport = (async (method: string, params?: unknown) => {
    const { keys, startLedger, pagination, hash } = (params ?? {}) as Params
    reads++
    switch (method) {
      case 'getNetwork':
        pass++
        return { passphrase: NETWORK }
      case 'getLedgerEntries': {
        if (keys[0] === instance.entries[0].key) return instance
        const changed = mode === 'changed' && pass === 2
        const state = changed && advances ? next.state : original.state
        const entries = state.entries.filter((e) => keys.includes(e.key))
        if (changed && !advances && entries.length > 1) entries.pop()
        if (mode === 'reordered') entries.reverse()
        return { latestLedger: state.latestLedger, entries }
      }
      case 'getEvents': {
        eventPages++
        if (mode === 'cancel') {
          control.abort()
          control.signal.throwIfAborted()
        }
        const seq = pagination.cursor ? Number(pagination.cursor) : startLedger
        const event = { txHash: byLedger.get(seq)!.hash, ledger: seq, topic: [] }
        if (mode === 'cursor' || (mode === 'duplicates' && !pagination.cursor))
          return { events: Array(40).fill(event), cursor: String(seq) }
        return { events: [event] }
      }
      case 'getTransaction': {
        served.push(hash)
        if (mode === 'missing' && served.length === 2) return { status: 'NOT_FOUND' }
        const t = byHash.get(hash)
        if (!t) throw Error('Unexpected transaction')

        txIds.add(hash)
        delivered++
        return t
      }
      default:
        throw Error('Unrecognized transport request')
    }
  }) as Transport
  const extra =
    mode === 'foreign'
      ? [native.transactions[3].hash, (expected.asset === XLM ? circle : native).transactions[2].hash]
      : []
  const start = performance.now()
  const result = live(original.id, extra, control.signal, call)
  if (mode === 'cancel') {
    await assert.rejects(result, (e: unknown) => control.signal.aborted && e === control.signal.reason)
    assert.equal(eventPages, 1)
    assert.equal(served.length, 0)
    timings.cancelled.push(performance.now() - start)
    return
  }
  const { report: r, ledger } = await result
  const time = performance.now() - start
  assert.equal(pass, 2)
  const pagesPerLedger = mode === 'duplicates' || mode === 'cursor' ? 2 : 1
  assert.equal(eventPages, pagesPerLedger * (2 + expected.parts.length))
  assert.equal(ledger, original.state.latestLedger)
  assert.equal(r.order.id, expected.id)
  assert.equal(r.order.asset, expected.asset)
  assert.equal(r.order.amount, BigInt(expected.amount) * unit)
  assert.equal(r.order.approved, BigInt(expected.approved) * unit)
  assert.equal(r.order.paid, paid)
  assert.equal(new Set(served).size, served.length, 'Repeated event led to duplicate receipt read')
  assert.equal(r.rows.length, served.length - (mode === 'missing' ? 1 : 0))
  if (mode === 'cursor') {
    assert.equal(served.length, 0)
    assert.equal(
      r.errors.filter((x) => x.includes('event lookup unavailable')).length,
      2 + expected.parts.length,
    )
    assert.equal(r.checked, 0n)
  } else {
    assert.equal(served.length, 2 + expected.parts.length + extra.length)
    assert.equal(r.checked, paid)
    const payouts = r.rows.filter((row) => row.status === 'Included').map((row) => row.proof!.amount)
    assert.deepEqual(
      payouts,
      expected.parts.map((part) => BigInt(part) * unit),
    )
    if (mode === 'missing') assert.ok(r.errors.includes('Approval receipt missing'))
    if (mode === 'changed') assert.deepEqual(r.errors, ['Order changed during verification. Recheck.'])
    if (mode === 'foreign')
      assert.deepEqual(
        r.rows.slice(0, 2).map((x) => x.status),
        [expected.asset === XLM ? 'Wrong wallet' : 'Wrong asset', 'Wrong asset'],
      )
  }
  if (mode === 'missing' || mode === 'cursor' || mode === 'changed') {
    assert.ok(r.errors.length)
    assert.equal(r.returned, null)
    assert.equal(r.remaining, null)
    timings.withheld.push(time)
  } else {
    assert.deepEqual(r.errors, [])
    assert.equal(r.returned, paid)
    assert.equal(r.remaining, BigInt(expected.approved) * unit - paid)
    timings.confirmed.push(time)
  }
}

assert.equal(snapshots.length, schedule.length)
assert.equal(schedule.length, modes.length)
const rounds = 64
const size = modes.length * schedule.length * rounds
const start = performance.now()
for (let round = 0; round < rounds; round++) {
  for (let shift = 0; shift < modes.length; shift++) {
    // Each batch overlaps one lookup per mode and one per snapshot.
    await Promise.all(modes.map((mode, i) => verify((i + shift) % schedule.length, mode)))
  }
}
const elapsed = performance.now() - start
assert.equal(attempts, 0)
assert.equal(txIds.size, 16)
assert.equal(timings.confirmed.length, size / 2)
assert.equal(timings.withheld.length, (3 * size) / 8)
assert.equal(timings.cancelled.length, size / 8)

function stats(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b)
  const p = (fraction: number) => Number(sorted[Math.ceil(fraction * sorted.length) - 1].toFixed(2))
  return { count: times.length, p50_ms: p(0.5), p95_ms: p(0.95) }
}
console.log('Offline verification, eight interleaved lookups per batch · Node', process.version)
console.log(
  'Unique orders',
  new Set(snapshots.map((s) => s.id)).size,
  '· snapshots',
  snapshots.length,
  '· distinct archived transactions',
  txIds.size,
)
console.log(
  'Local transport calls',
  reads,
  '· delivered receipts with repeats',
  delivered,
  '· network calls',
  attempts,
)
console.table({
  ...Object.fromEntries(Object.entries(timings).map(([id, t]) => [id, stats(t)])),
  total: stats(Object.values(timings).flat()),
})
console.log('Elapsed milliseconds', elapsed.toFixed(2))
