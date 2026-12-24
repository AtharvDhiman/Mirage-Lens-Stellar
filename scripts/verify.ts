import { readFileSync } from 'node:fs'
import {
  live,
  byHash,
  validateBundle,
  replay,
  explorer,
  assertSuccess,
  type Capture,
} from '../src/verify'
import { network, rpcCall, formatAmount as fmt, XLM, isId, DEMO } from '../src/chain'
import config from '../deployments/testnet.json'
import { checkTrustlines } from './usdc-evidence'
const args = process.argv.slice(2)
function archives() {
  return {
    b: validateBundle(readFileSync('evidence/testnet/bundle.json', 'utf8')),
    circle: validateBundle(readFileSync('evidence/testnet/usdc.json', 'utf8')),
  }
}
async function main() {
  if (args[0] === '--replay') {
    for (const example of Object.values(archives()))
      for (const [i, c] of example.cases.entries()) {
        const r = replay(example, i)
        console.log(
          i,
          c.at,
          r.order.asset === XLM ? 'XLM' : 'USDC',
          r.order.id,
          r.errors,
          r.rows.map((x) => x.status),
          r.returned === null ? 'review' : fmt(r.returned),
          r.remaining === null ? 'review' : fmt(r.remaining),
        )
        if (r.errors.length) process.exitCode = 1
      }
    return
  }
  await network()
  if (args[0] === '--hash') {
    const tx = await byHash(args[1])
    console.log(tx)
    if (!tx.id) throw Error('Unlinked transfer')
    args.splice(0, 2, tx.id, args[1])
  }
  const saved = args.length ? undefined : archives()
  const ids = args.length ? [args[0]] : [DEMO, config.complete, config.usdc]
  for (const id of ids) {
    if (!isId(id) || !args.slice(1).every(isId)) throw Error('Invalid order or transaction hash')
    const extra = saved && id === DEMO ? [saved.b.transactions[3].hash] : args.slice(1)
    const { report: r, ledger, at } = await live(id, extra)
    console.log(at, 'ledger', ledger, id, 'contract paid', fmt(r.order.paid))
    for (const row of r.rows) {
      const p = row.proof!
      console.log(
        row.status,
        fmt(p.amount),
        explorer(p.hash),
        'fee stroops',
        p.fee.toString(),
        'op',
        p.op,
        'event',
        p.event,
        'transfer',
        p.transfer ?? 'none',
      )
    }
    if (r.errors.length || r.remaining === null || r.returned === null) {
      console.error('Needs review', r.errors)
      process.exitCode = 2
      continue
    }
    console.log(
      'Buyer transfer delta excluding fees',
      fmt(r.returned - r.order.amount),
      r.order.asset === XLM ? 'XLM' : 'USDC',
    )
    console.log(
      'Verified returned / remaining',
      fmt(r.returned),
      fmt(r.remaining),
      r.order.asset === XLM ? 'XLM' : 'USDC',
    )
    if (saved) {
      const { b, circle } = saved
      const expected = replay(
        id === config.usdc ? circle : b,
        id === DEMO ? 0 : id === config.complete ? 3 : 2,
      )
      if (
        r.order.id !== expected.order.id ||
        r.order.asset !== expected.order.asset ||
        r.order.amount !== expected.order.amount ||
        r.order.approved !== expected.order.approved ||
        r.returned !== expected.returned ||
        r.remaining !== expected.remaining ||
        r.order.buyer !== expected.order.buyer ||
        r.order.merchant !== expected.order.merchant
      )
        throw Error('Unexpected Testnet state')
    }
  }
  if (saved) {
    const { b, circle } = saved
    const usdcOrder = replay(circle, 2).order
    const lines = checkTrustlines(
      JSON.parse(readFileSync('evidence/testnet/trustlines.json', 'utf8')),
      usdcOrder,
    )
    const fresh: Capture[] = []
    for (const h of [
      config.upload,
      config.create,
      ...[
        ...b.transactions,
        ...lines,
        ...circle.transactions,
        ...(circle.funding ? [circle.funding] : []),
      ].map((t) => t.hash),
    ]) {
      const tx = await rpcCall<Capture>('getTransaction', { hash: h })
      if (tx.status !== 'SUCCESS') {
        console.error('Receipt unavailable', h)
        process.exitCode = 2
        continue
      }
      const capture = { ...tx, hash: h }
      assertSuccess(capture)
      if (lines.some((line) => line.hash === h)) fresh.push(capture)
      console.log('Confirmed', tx.ledger, h)
    }
    if (fresh.length === 2) checkTrustlines({ version: 1, transactions: fresh }, usdcOrder)
  }
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
