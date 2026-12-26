import { type Ledger, units } from './claims'
import { formatAmount } from '../chain'

export const reportLimit = 32768
const hash = /^[0-9a-f]{64}$/i
const id = /^[a-zA-Z0-9._:-]{1,128}$/
type Row = { id_type: 'stellar' | 'external'; id: string; amount: string; fee: string }
function amount(s: unknown) {
  const n = typeof s === 'string' ? units(s) : null
  if (n === null) throw Error()
  return n
}
function object(v: unknown, fields: string[]): v is Record<string, unknown> {
  return (
    typeof v === 'object' &&
    v !== null &&
    !Array.isArray(v) &&
    Object.keys(v).length === fields.length &&
    fields.every((k) => Object.hasOwn(v, k))
  )
}
// Narrow subset of SEP-24 refunds. Only canonical strings without whitespace
// can enter this profile, so round-tripping also rejects duplicate keys.
function read(raw: string) {
  if (!raw.length || raw.length > reportLimit) throw Error()
  const data: unknown = JSON.parse(raw)
  if (
    !object(data, ['amount_refunded', 'amount_fee', 'payments']) ||
    !Array.isArray(data.payments) ||
    !data.payments.length ||
    data.payments.length > 100 ||
    JSON.stringify(data) !== raw.replace(/[ \r\n\t]/g, '')
  )
    throw Error()
  const list: Row[] = []
  let total = 0n,
    fees = 0n
  for (const r of data.payments) {
    if (
      !object(r, ['id', 'id_type', 'amount', 'fee']) ||
      typeof r.id !== 'string' ||
      typeof r.amount !== 'string' ||
      typeof r.fee !== 'string' ||
      (r.id_type !== 'stellar' && r.id_type !== 'external') ||
      !(r.id_type === 'stellar' ? hash : id).test(r.id)
    )
      throw Error()
    const value = amount(r.amount)
    if (!value) throw Error()
    total += value
    fees += amount(r.fee)
    list.push({
      id: r.id_type === 'stellar' ? r.id.toLowerCase() : r.id,
      id_type: r.id_type,
      amount: r.amount,
      fee: r.fee,
    })
  }
  const reported = amount(data.amount_refunded),
    charged = amount(data.amount_fee)
  return { list, total, fees, reported, charged }
}
export function providerReport(raw: string, ledger: Ledger) {
  const { list, total, fees, reported, charged } = read(raw)
  const paid = ledger.payouts ?? []
  const returned = amount(ledger.returned)
  if (
    !['XLM', 'USDC'].includes(ledger.asset) ||
    !hash.test(ledger.orderId) ||
    !ledger.buyer ||
    new Set(paid.map((p) => p.hash.toLowerCase())).size !== paid.length ||
    !paid.every((p) => hash.test(p.hash) && amount(p.amount) > 0n) ||
    paid.reduce((n, p) => n + amount(p.amount), 0n) !== returned
  )
    throw Error()
  const matched = new Set<string>()
  const counts = new Map<string, number>()
  for (const r of list) if (r.id_type === 'stellar') counts.set(r.id, (counts.get(r.id) ?? 0) + 1)
  let linked = 0n
  const consistent = reported === total && charged === fees
  const rows = list.map((r) => {
    const value = amount(r.amount)
    const label = (reason: string, ledgerNumber?: number) => ({
      reason,
      amount: formatAmount(value),
      ledgerNumber,
    })
    if (r.id_type === 'external') return label('External · check with provider')
    if (counts.get(r.id) !== 1) return label('Repeated hash · check both rows')
    const p = paid.find((p) => p.hash.toLowerCase() === r.id)
    if (!p) return label('Outside checked payouts')
    if (amount(p.amount) !== value) return label('Amount differs')
    if (!consistent) return label('Check report totals first')
    matched.add(r.id)
    linked += value
    return label('Reference agrees', p.ledger)
  })
  return {
    rows,
    consistent,
    complete: consistent && matched.size === list.length && matched.size === paid.length,
    claimed: formatAmount(reported),
    fees: formatAmount(charged),
    rowsTotal: formatAmount(total),
    rowsFees: formatAmount(fees),
    linked: formatAmount(linked),
    unlinked: formatAmount(total - linked),
    omitted: paid.length - matched.size,
  }
}
export function exampleReport(ledger: Ledger) {
  const payments: Row[] = (ledger.payouts ?? []).map((p) => ({
    id_type: 'stellar',
    id: p.hash,
    amount: p.amount,
    fee: '0',
  }))
  const sum = payments.reduce((n, p) => n + amount(p.amount), 0n)
  payments.push({ id_type: 'external', id: 'OFFLINE-EXAMPLE', amount: '15', fee: '0.5' })
  return JSON.stringify(
    { amount_refunded: formatAmount(sum + 150000000n), amount_fee: '0.5', payments },
    null,
    2,
  )
}
