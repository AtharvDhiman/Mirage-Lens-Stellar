import { hash } from '@stellar/stellar-sdk'
import archive from '../../evidence/varial/archive.json'
import extension from '../../evidence/varial/manifest.json'
import circle from '../../evidence/testnet/usdc.json'
import xlm from '../../evidence/testnet/bundle.json'
import {
  CONTRACT,
  MAX,
  NETWORK,
  USDC,
  XLM,
  checkInstance,
  decodeOrder,
  formatAmount as fmt,
  hex,
  isId,
  validParty,
  type Order,
} from '../chain'
import { inspect, reconcile } from '../verify'
import { status, unit } from './ledger'

// Session timestamps are assigned only after a contract read. Examples keep their own capture times.
export type Seen = { order: Order; at?: string }
const dates = new Map([...xlm.cases, ...circle.cases].map((c) => [c.id, c.at]))
dates.set(extension.orderId, archive.capturedAt)

export function observed(row: Seen) {
  if (row.at) return row.at
  const date = dates.get(row.order.id)
  return date ? new Date(date).toISOString().slice(0, 19).replace('T', ' ') + ' UTC' : ''
}

export function varialExample() {
  if (
    extension.network !== NETWORK ||
    extension.contract !== CONTRACT ||
    extension.asset !== XLM ||
    hex(hash(new TextEncoder().encode(JSON.stringify(archive)))) !== extension.archiveSha256
  )
    throw Error('Varial archive identity mismatch')
  checkInstance(archive.instance)
  const order = decodeOrder(extension.orderId, archive.state)
  const report = reconcile(order, archive.transactions.map(inspect))
  if (
    report.errors.length ||
    report.remaining !== 0n ||
    order.buyer !== extension.buyer ||
    order.merchant !== extension.merchant ||
    order.asset !== XLM ||
    !extension.transactions.every((t, i) => archive.transactions[i]?.hash === t.hash)
  )
    throw Error('Varial replay unavailable')
  return order
}

// Incomplete installment data must never turn into an apparent zero or an amount to send.
export function queueStatus(o: Order) {
  let paid = 0n
  if (
    !isId(o.id) ||
    !validParty(o.buyer) ||
    !validParty(o.merchant) ||
    o.merchant === o.buyer ||
    ![XLM, USDC].includes(o.asset) ||
    o.amount <= 0n ||
    o.amount > MAX ||
    o.count > 32 ||
    (o.count === 32 && o.paid !== o.approved) ||
    o.approved < 0n ||
    o.approved > o.amount ||
    o.paid < 0n ||
    o.paid > o.approved ||
    o.count !== o.parts.length ||
    new Set(o.parts.map((p) => p.id)).size !== o.count
  )
    return 'Needs review'
  for (const part of o.parts) {
    paid += part.amount
    if (!isId(part.id) || /^0+$/.test(part.id) || part.amount <= 0n || part.paid !== paid)
      return 'Needs review'
  }
  return paid === o.paid ? status(o) : 'Needs review'
}
const unpaid = (state: string) => state === 'Partial' || state === 'Approved'
const priority = (state: string) =>
  state === 'Needs review' ? 0 : unpaid(state) ? 1 : state === 'Purchased' ? 2 : 3
export function queue(source: Seen[], filter: string) {
  // The session map is newest-first. Keep one version of each full order reference.
  const unique = new Map<string, Seen>()
  for (const row of source) if (!unique.has(row.order.id)) unique.set(row.order.id, row)
  const rows = [...unique.values()]
    .map((r) => ({ ...r, state: queueStatus(r.order) }))
    .filter(({ state }) => filter === 'All' || (filter === 'Unpaid' ? unpaid(state) : state === filter))
    .sort((a, b) => priority(a.state) - priority(b.state))
  const review = rows.filter((r) => r.state === 'Needs review').length
  const totals = [XLM, USDC].flatMap((asset) => {
    const selected = rows.filter((r) => r.order.asset === asset && r.state !== 'Needs review')
    if (!selected.length) return []
    const approved = selected.reduce((sum, r) => sum + r.order.approved, 0n)
    const paid = selected.reduce((sum, r) => sum + r.order.paid, 0n)
    return [{ asset, approved, paid, due: approved - paid }]
  })
  return {
    rows,
    totals,
    review,
    merchants: new Set(rows.map((r) => r.order.merchant)).size,
    open: rows.filter((r) => unpaid(r.state)).length,
  }
}

export const isVarial = (id: string) => id === extension.orderId
export function maskedQueueCsv(rows: Seen[]) {
  const header = [
    'Network',
    'Source',
    'Observed UTC',
    'Order (masked)',
    'Merchant (masked)',
    'Status',
    'Asset',
    'Purchased',
    'Approved',
    'Contract paid',
    'Approved unpaid',
    'Installments',
  ]
  const body = rows.map((row) => {
    const o = row.order
    const label = queueStatus(o)
    if (label === 'Needs review')
      throw Error('Check the inconsistent entries before exporting this view.')
    const captured = observed(row)
    // Only strict identifiers, canonical decimals, generated labels and UTC dates reach the CSV.
    if (captured && !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d UTC$/.test(captured)) throw Error('Invalid date')
    return [
      'Stellar Testnet',
      row.at ? 'Contract read' : 'Archived example',
      captured,
      'Order ' + o.id.slice(0, 8) + '...' + o.id.slice(-6),
      'Merchant ' + o.merchant.slice(0, 5) + '...' + o.merchant.slice(-5),
      label,
      unit(o.asset),
      fmt(o.amount),
      fmt(o.approved),
      fmt(o.paid),
      o.approved ? fmt(o.approved - o.paid) : '',
      String(o.count),
    ]
  })
  return [header, ...body].map((fields) => fields.join(',')).join('\r\n') + '\r\n'
}
