// Optional public compatibility measurement. Only the summary can leave this script.
// Do not follow Horizon links or pass user-controlled RPC endpoints into this check.
import { recipient } from '../src/settlement/accounts'
import { Networks } from '@stellar/stellar-sdk'
import { isDeepStrictEqual } from 'node:util'
import { isId, formatAmount, MAX } from '../src/chain'
import { required, retryRows } from '../src/settlement/sdpInput'
import { reviewRetries } from '../src/settlement/retry'
import { pooledHash } from '../src/settlement/pooledExample'
import { sampleHash } from '../src/settlement/example'
import { decodePayment, discoverPayments, type RailPayment } from '../src/settlement/rail'

type Json = Record<string, unknown>
function requireField(condition: unknown): asserts condition {
  if (!condition) throw Error()
}
function object(v: unknown): Json {
  requireField(typeof v === 'object' && v !== null && !Array.isArray(v))
  return v as Json
}

const base = 'https://horizon-testnet.stellar.org'
const deadline = AbortSignal.timeout(120000)
const pageSize = 200
const maxPages = 10
const target = 150

async function read(path: string) {
  const r = await fetch(base + path, {
    method: 'GET',
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    signal: AbortSignal.any([deadline, AbortSignal.timeout(20000)]),
  })
  if (!r.ok) {
    await r.body?.cancel()
    throw Error()
  }
  const stream = r.body?.getReader()
  requireField(stream)
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let data = ''
  try {
    for (;;) {
      const { done, value } = await stream.read()
      if (done) break
      bytes += value.length
      requireField(bytes <= 8 * 1024 * 1024)
      data += decoder.decode(value, { stream: true })
    }
    return object(JSON.parse(data + decoder.decode()))
  } finally {
    await stream.cancel().catch(() => {})
  }
}

const counters = () => ({ candidates: 0, accepted: 0, rejected: 0 })
function category(op: Json, tx: Json) {
  if (
    Object.keys(op)
      .concat(Object.keys(tx))
      .some((name) => /_muxed(?:_id)?$/.test(name))
  )
    return 'muxed'
  if (op.from === op.to) return 'selfPayment'
  if (typeof op.asset_issuer === 'string' && op.to === op.asset_issuer) return 'issuerDestination'
  return 'other'
}
async function sample() {
  const args = process.argv.slice(2)
  const upper = args[1] ?? ''
  requireField(
    args.length === 0 ||
      (args.length === 2 &&
        args[0] === '--cursor' &&
        /^[1-9][0-9]{0,18}$/.test(upper) &&
        BigInt(upper) <= 9223372036854775807n),
  )
  requireField((await read('/')).network_passphrase === Networks.TESTNET)
  const startedAt = new Date().toISOString()
  const totals = { classic: counters(), feeBump: counters() }
  const exclusions = { muxed: 0, selfPayment: 0, issuerDestination: 0, other: 0 }
  const txs = new Set<string>()
  const supported = new Map<string, RailPayment[]>()
  const sponsored = new Set<string>()
  const muxedRows = { destinationOnly: 0, sourceOrSponsorOnly: 0, both: 0 }
  const retryProbe = {
    singleOperations: 0,
    supported: 0,
    statusConflict: 0,
    linkedByCode: 0,
    oneStroopApart: 0,
    wrongSender: 0,
  }
  let examined = 0,
    nonPayment = 0,
    fixture = 0,
    pages = 0,
    native = 0,
    candidates = 0
  let cursor = upper
  for (; pages < maxPages && candidates < target;) {
    const path =
      '/payments?order=desc&limit=' +
      pageSize +
      '&join=transactions' +
      (cursor ? '&cursor=' + cursor : '')
    const records = object((await read(path))._embedded).records
    requireField(Array.isArray(records) && records.length <= pageSize)
    pages++
    for (const row of records) {
      if (candidates === target) break
      const op = object(row)
      requireField(typeof op.paging_token === 'string' && /^[1-9][0-9]{0,18}$/.test(op.paging_token))
      requireField(!cursor || BigInt(cursor) > BigInt(op.paging_token))
      cursor = op.paging_token
      examined++
      if (op.type !== 'payment') {
        nonPayment++
        continue
      }
      const tx = object(op.transaction)
      requireField(typeof tx.hash === 'string' && isId(tx.hash) && tx.hash === op.transaction_hash)
      if (tx.hash === sampleHash || tx.hash === pooledHash) {
        fixture++
        continue
      }
      if (tx.operation_count === 1) retryProbe.singleOperations++
      const dest = 'to_muxed' in op || 'to_muxed_id' in op
      const other = Object.keys(op)
        .concat(Object.keys(tx))
        .some((name) => /^(?:source_account|fee_account|from)_muxed(?:_id)?$/.test(name))
      if (dest && other) muxedRows.both++
      else if (dest) muxedRows.destinationOnly++
      else if (other) muxedRows.sourceOrSponsorOnly++
      const fee = 'fee_bump_transaction' in tx
      const stats = fee ? totals.feeBump : totals.classic
      txs.add(tx.hash)
      candidates++
      stats.candidates++
      let payment: RailPayment
      try {
        payment = decodePayment(op, tx)
      } catch {
        stats.rejected++
        exclusions[category(op, tx)]++
        continue
      }
      stats.accepted++
      // Only a single-operation transaction supplies a complete test history
      // here. Every status and business reference below is a controlled label.
      if (tx.operation_count === 1) {
        const { code, issuer, hash, from, to, amount } = payment
        const exact = formatAmount(amount)
        const near = formatAmount(amount === MAX ? amount - 1n : amount + 1n)
        const text = [
          [...required, 'ExternalPaymentID'],
          ['a', exact, hash, 'FAILED', code, issuer, to, 'same'],
          ['b', exact, '', 'READY', code, issuer, to, 'same'],
          ['c', near, '', 'PENDING', code, issuer, to, ''],
        ]
          .map((r) => r.join(','))
          .join('\n')
        const input = retryRows(text)
        const ledger = new Map([[hash, [payment]]])
        const tested = reviewRetries(input, from, ledger)
        retryProbe.supported++
        if (tested[0].reason === 'Status conflict' && tested[0].candidates.length === 1)
          retryProbe.statusConflict++
        if (tested[1].reason === 'Related payment' && tested[1].linked.length === 1)
          retryProbe.linkedByCode++
        if (tested[2].reason === 'No match in scope' && !tested[2].candidates.length)
          retryProbe.oneStroopApart++
        const different = recipient(to)!.base
        if (
          different !== from &&
          reviewRetries(input, different, ledger).every(
            (r) => !r.candidates.length && !r.alternate.length && !r.linked.length,
          )
        )
          retryProbe.wrongSender++
      }
      if (!payment.issuer) native++
      if (fee) sponsored.add(payment.hash)
      const group = supported.get(payment.hash) ?? []
      group.push(payment)
      supported.set(payment.hash, group)
    }
    if (records.length < pageSize) break
  }
  // Exercise the alternate route on at most four distinct transactions.
  // Choose one sponsored result first when available, then take the newest.
  const first = sponsored.values().next().value
  const queue = [...new Set([...(first ? [first] : []), ...supported.keys()])].slice(0, 4)
  let compared = 0,
    matching = 0
  for (const hash of queue) {
    const found = await discoverPayments(hash, deadline)
    for (const expected of supported.get(hash)!) {
      compared++
      if (found.some((row) => isDeepStrictEqual(row, expected))) matching++
    }
  }
  const accepted = totals.classic.accepted + totals.feeBump.accepted
  console.log(
    JSON.stringify(
      {
        startedAt,
        finishedAt: new Date().toISOString(),
        pages,
        examined,
        nonPayment,
        fixture,
        candidates,
        transactions: txs.size,
        accepted,
        acceptedTransactions: supported.size,
        acceptedAssets: { native, credit: accepted - native },
        totals,
        muxedRows,
        observedRejectionFeatures: exclusions,
        retryProbe,
        crossCheck: { transactions: queue.length, compared, matching },
      },
      null,
      2,
    ),
  )
  if (
    !compared ||
    compared !== matching ||
    !retryProbe.supported ||
    [
      retryProbe.statusConflict,
      retryProbe.linkedByCode,
      retryProbe.oneStroopApart,
      retryProbe.wrongSender,
    ].some((n) => n !== retryProbe.supported)
  )
    process.exitCode = 1
}
sample().catch(() => {
  console.error('Testnet compatibility check unavailable or incomplete. No sample published.')
  process.exitCode = 1
})
