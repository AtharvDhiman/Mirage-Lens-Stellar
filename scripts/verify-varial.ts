import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { Keypair, Networks } from '@stellar/stellar-sdk'
import deployment from '../deployments/testnet.json'
import run from '../evidence/varial/manifest.json'
import {
  CONTRACT,
  NETWORK,
  RPC,
  XLM,
  checkInstance,
  decodeOrder,
  formatAmount as fmt,
  isId,
  parseAmount,
  rpcCall,
  validParty,
  type Entries,
  type Entry,
  type Transport,
} from '../src/chain'
import {
  assertSuccess,
  contractLink,
  explorer,
  inspect,
  live,
  reconcile,
  type Capture,
  type Report,
} from '../src/verify'

const archiveURL = new URL('../evidence/varial/archive.json', import.meta.url)
const schedule = ['buy', 'approve_refund', 'pay_part', 'pay_part']
const decisions = ['Purchase', 'Approved', 'Included', 'Included']
const parties = [run.buyer, run.merchant]

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw Error(message)
}

function validateRun() {
  check(
    run.version === 1 &&
      run.network === Networks.TESTNET &&
      run.network === NETWORK &&
      RPC === 'https://soroban-testnet.stellar.org' &&
      run.contract === CONTRACT &&
      run.wasm === deployment.wasm &&
      run.asset === XLM,
    'Unexpected network, deployment or asset',
  )
  check(
    isId(run.orderId) && parties.every(validParty) && run.buyer !== run.merchant,
    'Invalid order or parties',
  )
  check(
    run.transactions.length === 4 &&
      new Set(run.transactions.map((t) => t.hash)).size === 4 &&
      run.transactions.every(
        (t, i) =>
          t.method === schedule[i] &&
          isId(t.hash) &&
          Number.isSafeInteger(t.ledger) &&
          t.ledger > (run.transactions[i - 1]?.ledger ?? 0) &&
          t.ledger <= run.checkedLedger,
      ),
    'Invalid schedule or hash list',
  )
}

// Both modes use the shared operation, balance, event and storage checks in src/verify.ts.
// Also require the attested account signatures and the exact four public references.
function audit(report: Report, captures: Capture[], ledger: number, at: string) {
  const o = report.order
  const [purchase, approval, first, last] = run.transactions.map((t) => parseAmount(t.amount))
  check(!report.errors.length, 'Needs review · ' + report.errors.join(' · '))
  check(
    o.id === run.orderId &&
      o.buyer === run.buyer &&
      o.merchant === run.merchant &&
      o.asset === XLM &&
      o.amount === purchase &&
      o.approved === approval &&
      o.count === 2 &&
      first + last === approval &&
      o.paid === approval &&
      report.returned === approval &&
      report.remaining === 0n,
    'The terminal order differs from the recorded run',
  )
  check(
    report.rows.length === 4 &&
      captures.length === 4 &&
      Number.isSafeInteger(ledger) &&
      ledger >= run.checkedLedger &&
      Number.isFinite(Date.parse(at)),
    'Missing or stale evidence',
  )
  const fees = [0n, 0n]
  const lines = ['Order ' + run.orderId, contractLink, 'Buyer ' + run.buyer, 'Merchant ' + run.merchant]
  for (const [i, t] of run.transactions.entries()) {
    const row = report.rows.find((r) => r.proof?.hash === t.hash)
    const proof = row?.proof
    const raw = captures.find((c) => c.hash === t.hash)
    const payer = i === 0 ? 0 : 1
    check(
      raw &&
        proof &&
        row?.status === decisions[i] &&
        proof.hash === raw.hash &&
        proof.ledger === t.ledger &&
        proof.amount === parseAmount(t.amount) &&
        proof.fee === parseAmount(t.fee) &&
        proof.fee > 0n &&
        (i < 2 || (proof.part === t.installment && proof.part === o.parts[i - 2].id)),
      'Receipt or installment mismatch at step ' + (i + 1),
    )
    const { tx } = assertSuccess(raw)
    const source = parties[payer]
    check(
      tx.source === source &&
        (!tx.operations[0].source || tx.operations[0].source === source) &&
        tx.signatures.some((s) => Keypair.fromPublicKey(source).verify(tx.hash(), s.signature.value)),
      'Invalid transaction signature at step ' + (i + 1),
    )
    fees[payer] += proof.fee
    lines.push(
      t.method +
        ' · ' +
        fmt(proof.amount) +
        ' XLM · ledger ' +
        proof.ledger +
        ' · ' +
        new Date(proof.at * 1000).toISOString(),
      '  Operation ' +
        proof.op +
        ' · contract event ' +
        proof.event +
        ' · native transfer ' +
        (proof.transfer === undefined ? 'none' : 'event ' + proof.transfer) +
        ' · fee ' +
        fmt(proof.fee) +
        ' XLM',
      '  ' + explorer(proof.hash),
    )
  }
  lines.push(
    'Purchased ' +
      fmt(purchase) +
      ' XLM · approved ' +
      fmt(approval) +
      ' XLM · returned ' +
      fmt(first) +
      ' + ' +
      fmt(last) +
      ' = ' +
      fmt(report.returned) +
      ' XLM · remaining ' +
      fmt(report.remaining) +
      ' XLM',
    'Fees excluded · buyer ' + fmt(fees[0]) + ' XLM · merchant ' + fmt(fees[1]) + ' XLM',
    'Net change including fees across these four transactions · buyer ' +
      fmt(approval - purchase - fees[0]) +
      ' XLM · merchant ' +
      fmt(purchase - approval - fees[1]) +
      ' XLM',
  )
  return { ledger, at, lines, returned: report.returned, remaining: report.remaining, fees }
}

type Archive = {
  version: number
  capturedAt: string
  instance: Entry
  state: Entries
  transactions: Capture[]
}

export function replayVarial(raw = readFileSync(archiveURL, 'utf8')) {
  validateRun()
  check(raw.length <= 500_000, 'Archive exceeds the size limit')
  const data: Archive = JSON.parse(raw)
  const digest = createHash('sha256').update(JSON.stringify(data)).digest('hex')
  check(data.version === 1 && digest === run.archiveSha256, 'Archive differs from the published capture')
  checkInstance(data.instance)
  const order = decodeOrder(run.orderId, data.state)
  const report = reconcile(order, data.transactions.map(inspect))
  return audit(report, data.transactions, data.state.latestLedger, data.capturedAt)
}

async function verifyLive() {
  validateRun()
  const captures: Capture[] = []
  const read: Transport = async <T>(method: string, params?: unknown, signal?: AbortSignal) => {
    check(
      ['getNetwork', 'getLedgerEntries', 'getEvents', 'getTransaction'].includes(method),
      'Read-only RPC required',
    )
    const response = await rpcCall<T>(method, params, signal)
    if (method === 'getTransaction') {
      const hash = (params as { hash: string }).hash
      const tx = response as Capture & { txHash?: string }
      check(!tx.txHash || tx.txHash === hash, 'Mismatched response hash')
      captures.push({ ...tx, hash })
    }
    return response
  }
  // Let live() discover hashes from filtered events, without passing any archived receipts.
  const { report, ledger, at } = await live(run.orderId, [], undefined, read)
  return audit(report, captures, ledger, at)
}

async function main() {
  const args = process.argv.slice(2)
  check(
    !args.length || (args.length === 1 && args[0] === '--live'),
    'Usage: npx tsx scripts/verify-varial.ts [--live]',
  )
  const result = args.length ? await verifyLive() : replayVarial()
  console.log(
    args.length ? 'Live Stellar Testnet check' : 'Archived Testnet replay',
    result.at,
    '· ledger',
    result.ledger,
  )
  console.log(result.lines.join('\n'))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(
      'Verification incomplete · ' + (e instanceof Error ? e.message : 'Evidence unavailable'),
    )
    process.exitCode = 1
  })
}
