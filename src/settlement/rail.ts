import { FeeBumpTransaction, StrKey, Transaction, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import { hex, isId, NETWORK, parseAmount, RpcBackoff } from '../chain'
import { recipient } from './accounts'

export type RailPayment = {
  hash: string
  operation: string
  from: string
  to: string
  code: string
  issuer: string
  amount: bigint
  ledger: number
}

function check(condition: unknown, message = 'Unsupported Testnet payment.'): asserts condition {
  if (!condition) throw Error(message)
}

function record(input: unknown): Record<string, unknown> {
  check(input && typeof input === 'object' && !Array.isArray(input))
  return input as Record<string, unknown>
}

function plain(account: string) {
  return /^G[A-Z2-7]{55}$/.test(account) && StrKey.isValidEd25519PublicKey(account)
}

function validToken(id: unknown): id is string {
  return typeof id === 'string' && /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= 9223372036854775807n
}

// A fee sponsor pays the network fee. The inner transaction, including
// any per-operation source, determines who sent the actual payment.
function executed(t: Record<string, unknown>, encoded: string, result: string, hash: string) {
  const outer = TransactionBuilder.fromXDR(encoded, NETWORK)
  check(hex(outer.hash()) === hash)
  const outcome = xdr.TransactionResult.fromXDR(result, 'base64').result
  if (outer instanceof FeeBumpTransaction) {
    check(
      outer.toEnvelope().type === 'envelopeTypeTxFeeBump' && outcome.type === 'txFeeBumpInnerSuccess',
    )
    check(
      plain(outer.feeSource) &&
        t.fee_account === outer.feeSource &&
        !('fee_account_muxed' in t) &&
        !('fee_account_muxed_id' in t),
    )
    const tx = outer.innerTransaction,
      execution = hex(tx.hash())
    const inner = record(t.inner_transaction),
      pair = outcome.innerResultPair
    check(
      record(t.fee_bump_transaction).hash === hash &&
        inner.hash === execution &&
        inner.max_fee === tx.fee &&
        hex(pair.transactionHash.value) === execution &&
        pair.result.result.type === 'txSuccess',
    )
    return { tx, execution, results: pair.result.result.results }
  }
  check(
    outer instanceof Transaction &&
      outcome.type === 'txSuccess' &&
      !('fee_bump_transaction' in t) &&
      !('inner_transaction' in t),
  )
  return { tx: outer, execution: hash, results: outcome.results }
}

// The envelope commits to the exact operation. Inclusion, ledger placement and
// execution results still depend on the Horizon response (or archived capture).
function envelope(input: unknown) {
  const t = record(input)
  const { hash, ledger, paging_token: token, envelope_xdr: encoded, result_xdr: result } = t
  check(t.successful === true && typeof hash === 'string' && isId(hash) && t.id === hash)
  check(typeof ledger === 'number' && Number.isInteger(ledger) && ledger > 0 && validToken(token))
  // A Horizon total-order ID packs ledger, transaction and operation in 32/20/12 bits.
  const start = BigInt(token)
  check(start >> 32n === BigInt(ledger) && (start & 4095n) === 0n && (start & 0xfffff000n) !== 0n)
  check(
    typeof encoded === 'string' &&
      encoded.length <= 196608 &&
      typeof result === 'string' &&
      result.length <= 196608,
  )
  const { tx, execution, results } = executed(t, encoded, result, hash)
  check(tx instanceof Transaction && tx.toEnvelope().type === 'envelopeTypeTx')
  check(
    plain(tx.source) &&
      t.source_account === tx.source &&
      !('source_account_muxed' in t) &&
      !('source_account_muxed_id' in t),
  )
  const count = tx.operations.length
  check(count > 0 && count <= 100 && count === t.operation_count)
  check(typeof t.created_at === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(t.created_at))
  const at = Date.parse(t.created_at) / 1000
  check(
    Number.isSafeInteger(at) &&
      at > 0 &&
      (!tx.timeBounds ||
        (BigInt(at) >= BigInt(tx.timeBounds.minTime) &&
          (tx.timeBounds.maxTime === '0' || BigInt(at) <= BigInt(tx.timeBounds.maxTime)))),
  )
  check(results.length === count)
  return { tx, results, execution, hash, ledger, start, at: t.created_at }
}

function payment(
  input: unknown,
  { tx, results, hash, ledger, start, at }: ReturnType<typeof envelope>,
): RailPayment {
  const op = record(input)
  check(
    op.type === 'payment' &&
      op.type_i === 1 &&
      op.transaction_successful === true &&
      op.transaction_hash === hash &&
      op.created_at === at,
  )
  const operation = op.id
  check(validToken(operation) && op.paging_token === operation)
  // Hold the entire ID as bigint. Present-day operation IDs exceed Number.MAX_SAFE_INTEGER.
  const offset = BigInt(operation) - start
  check(offset >= 1n && offset <= BigInt(tx.operations.length))
  const index = Number(offset) - 1
  const actual = tx.operations[index]
  const result = results[index]
  check(
    actual.type === 'payment' &&
      result.type === 'opInner' &&
      result.value.type === 'payment' &&
      result.value.value.type === 'paymentSuccess',
  )
  const from = actual.source ?? tx.source
  const to = actual.destination
  const target = recipient(to)
  check(
    target &&
      plain(from) &&
      from !== target.base &&
      op.source_account === from &&
      op.from === from &&
      op.to === target.base,
  )
  check(!['source_account', 'from'].some((k) => k + '_muxed' in op || k + '_muxed_id' in op))
  if (target.id === undefined) check(!('to_muxed' in op) && !('to_muxed_id' in op))
  else check(op.to_muxed === to && op.to_muxed_id === target.id)
  const { asset } = actual
  const issuer = asset.getIssuer() ?? ''
  const code = asset.getCode()
  check(op.asset_type === asset.getAssetType())
  if (asset.isNative()) check(!('asset_code' in op) && !('asset_issuer' in op))
  else
    check(
      plain(issuer) && issuer !== target.base && op.asset_issuer === issuer && op.asset_code === code,
    )
  check(typeof op.amount === 'string' && op.amount === actual.amount)
  const amount = parseAmount(actual.amount)
  check(amount > 0n)
  return { hash, operation, from, to, code, issuer, amount, ledger }
}

export function decodePayment(operation: unknown, transaction: unknown): RailPayment {
  return payment(operation, envelope(transaction))
}
const horizon = 'https://horizon-testnet.stellar.org'
async function get(path: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const response = await fetch(horizon + path, {
    method: 'GET',
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  })
  if (!response.ok) {
    await response.body?.cancel()
    const after = response.headers.get('retry-after')
    if (response.status === 429 || after) throw new RpcBackoff(response.status, after)
    throw Error('Testnet HTTP ' + response.status)
  }
  const reader = response.body?.getReader()
  check(reader)
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let body = ''
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      check(bytes <= 524288, 'Testnet response too large.')
      body += decoder.decode(chunk.value, { stream: true })
    }
    signal.throwIfAborted()
    return record(JSON.parse(body + decoder.decode()))
  } finally {
    await reader.cancel().catch(() => {})
  }
}

async function network(signal: AbortSignal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(60000)])
  check((await get('/', deadline)).network_passphrase === NETWORK, 'Expected Stellar Testnet.')
  return deadline
}

type Request = Pick<RailPayment, 'hash' | 'operation'>

// Send only the public operation ID. The joined transaction binds each row
// to its requested hash without sending ticket references or account details.
export async function readPayments(requests: Request[], signal: AbortSignal): Promise<RailPayment[]> {
  signal.throwIfAborted()
  const pairs = new Set<string>()
  const requested = new Map<string, Set<string>>()
  for (const { hash, operation } of requests) {
    check(isId(hash) && validToken(operation), 'Expected a transaction hash and decimal operation ID.')
    pairs.add(hash + '/' + operation)
    check(pairs.size <= 30, 'Check at most 30 distinct references.')
    const hashes = requested.get(operation) ?? new Set<string>()
    hashes.add(hash)
    requested.set(operation, hashes)
  }
  if (!pairs.size) return []
  const deadline = await network(signal)
  const rows: RailPayment[] = []
  const starts = new Map<string, { hash: string; start: bigint }>()
  const conflicted = new Set<string>()
  const ids = Array.from(requested.keys())
  // Finish each group before starting another so backoff stops the batch.
  for (let i = 0; i < ids.length; i += 3) {
    const checked = await Promise.all(
      ids.slice(i, i + 3).map(async (operation) => {
        try {
          const op = await get('/operations/' + operation + '?join=transactions', deadline)
          const tx = record(op.transaction)
          const source = envelope(tx)
          const row = payment(op, source)
          check(operation === row.operation && requested.get(operation)?.has(row.hash))
          // One inner execution must never be counted via competing wrappers
          // or a mixture of the standalone and sponsored forms.
          const first = starts.get(source.execution)
          if (first && (first.start !== source.start || first.hash !== row.hash)) {
            conflicted.add(first.hash)
            conflicted.add(row.hash)
          }
          if (!first) starts.set(source.execution, { hash: row.hash, start: source.start })
          return row
        } catch (error) {
          deadline.throwIfAborted()
          if (error instanceof RpcBackoff) throw error
          // A missing or invalid receipt never turns into an inferred payment.
          return undefined
        }
      }),
    )
    for (const row of checked) if (row) rows.push(row)
  }
  deadline.throwIfAborted()
  return rows.filter((r) => !conflicted.has(r.hash))
}

export type Execution = {
  ledger: number
  position: bigint
  at: string
  envelope: string
  result: string
  sponsored: boolean
  skipped: number
}

// Discovery presents candidates only. Selecting a reference is a separate
// action. One ascending page covers the protocol maximum of 100 operations.
// The optional observer supplies the checked execution identity to callers
// comparing multiple transactions, including when none of the slots qualify.
export async function discoverPayments(
  hash: string,
  signal: AbortSignal,
  onExecution?: (innerHash: string, position: bigint, evidence?: Execution) => void,
): Promise<RailPayment[]> {
  check(isId(hash), 'Expected a Testnet transaction hash.')
  const deadline = await network(signal)
  const path = '/transactions/' + hash
  const raw = await get(path, deadline)
  const tx = envelope(raw)
  check(tx.hash === hash)
  const page = await get(path + '/operations?limit=100', deadline)
  const { records } = record(page._embedded)
  check(
    Array.isArray(records) && records.length === tx.results.length,
    'Incomplete Testnet operation list.',
  )
  const found: RailPayment[] = []
  for (const [index, op] of records.entries()) {
    check(record(op).id === String(tx.start + BigInt(index + 1)), 'Unexpected Testnet operation order.')
    try {
      found.push(payment(op, tx))
    } catch {
      // Ignore non-payment or unsupported rows, never guess a slot.
    }
  }
  deadline.throwIfAborted()
  onExecution?.(tx.execution, tx.start, {
    ledger: tx.ledger,
    position: tx.start,
    at: tx.at,
    envelope: raw.envelope_xdr as string,
    result: raw.result_xdr as string,
    sponsored: 'fee_bump_transaction' in raw,
    skipped: records.length - found.length,
  })
  return found
}
