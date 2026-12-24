import { formatAmount as fmt, XLM } from './chain'
import type { Report } from './verify'
export const short = (s: string) => s.slice(0, 6) + '…' + s.slice(-5)
export function pack(r: Report, when: string, source: string) {
  const { order: o } = r,
    unit = o.asset === XLM ? 'XLM' : 'USDC'
  const money = (v: bigint | null) => (v === null ? 'Needs review' : fmt(v) + ' ' + unit)
  const installments = r.rows
    .filter((x) => x.status === 'Included')
    .map((x) => ({ amount: money(x.proof!.amount), reference: short(x.proof!.hash) }))
  const next =
    r.remaining === null
      ? 'Please provide the original purchase and payout references for review.'
      : r.remaining > 0n
        ? 'Please send the remaining amount or share the missing Stellar transaction reference.'
        : 'Please confirm the case can be closed.'
  const message = [
    'Stellar Testnet order ' + short(o.id) + ' (' + source + ', ' + when + ').',
    'Approved ' + money(o.approved) + '.',
    'Checked installments: ' + (installments.map((i) => i.amount).join(' + ') || 'none confirmed') + '.',
    'Remaining: ' + money(r.remaining) + '.',
    next,
  ].join(' ')
  return {
    version: 1,
    network: 'Stellar Testnet',
    source,
    when,
    order: short(o.id),
    approved: money(o.approved),
    returned: money(r.returned),
    remaining: money(r.remaining),
    installments,
    message,
  }
}
export function download(data: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  const a = document.createElement('a')
  a.download = name
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
