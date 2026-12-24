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
const args = process.argv.slice(2)
async function main() {
  const lines: { transactions: Capture[] } = JSON.parse(
    readFileSync('evidence/testnet/trustlines.json', 'utf8'),
  )
  const b = validateBundle(readFileSync('evidence/testnet/bundle.json', 'utf8'))
  if (args[0] === '--replay') {
    for (let i = 0; i < 4; i++) {
      const r = replay(b, i)
      console.log(
        i,
        b.cases[i].at,
        r.order.id,
        r.errors,
        r.rows.map((x) => x.status),
        r.returned === null ? 'review' : fmt(r.returned),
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
    args.splice(0, 2, tx.id)
  }
  const ids = args.length ? [args[0]] : [DEMO, config.complete]
  for (const id of ids) {
    if (!isId(id) || !args.slice(1).every(isId)) throw Error('Invalid order or transaction hash')
    const extra = args.length ? args.slice(1) : id === DEMO ? [b.transactions[3].hash] : []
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
    if (
      !args.length &&
      (r.returned !== (id === DEMO ? 250000000n : 400000000n) || r.order.approved !== 400000000n)
    )
      throw Error('Unexpected Testnet state')
  }
  if (!args.length) {
    for (const h of [
      config.upload,
      config.create,
      ...[...b.transactions, ...lines.transactions].map((t) => t.hash),
    ]) {
      const tx = await rpcCall<Capture>('getTransaction', { hash: h })
      if (tx.status !== 'SUCCESS') {
        console.error('Receipt unavailable', h)
        process.exitCode = 2
        continue
      }
      assertSuccess({ ...tx, hash: h })
      console.log('Confirmed', tx.ledger, h)
    }
  }
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
