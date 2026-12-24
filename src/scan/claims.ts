import type { Bbox, Page } from 'tesseract.js'

export const statuses = [
  'Unclear',
  'Paid',
  'Approved',
  'Initiated',
  'Failed',
  'Reversed',
  'Purchase',
  'Balance',
  'Fee',
  'Other rail',
] as const
export type Status = (typeof statuses)[number]
export type Claim = {
  status: Status
  amount: string
  asset: string
  date: string
  order: string
  refund: string
  address: string
  hash: string
}
export type Row = { raw: string; bbox: Bbox | null; confidence: number; claim: Claim }
export type Ledger = { returned: string | null; asset: string; orderId: string; buyer: string }

function classify(line: string): Status {
  if (/\b(upi|inr|usd|bank|card|ach|wire)\b|[₹$]/i.test(line)) return 'Other rail'
  if (/\b(fee|fees|costs?)\b/i.test(line)) return 'Fee'
  if (/\bbalance\b/i.test(line)) return 'Balance'
  if (/\b(purchase|bought|sale|debit)\b/i.test(line)) return 'Purchase'
  if (/\b(reversal|reversed|returned to sender|canceled|cancelled|voided)\b/i.test(line))
    return 'Reversed'
  if (/\b(failed|declined|rejected|unsuccessful)\b/i.test(line)) return 'Failed'
  if (/\b(pending|processing|initiated|started|requested|scheduled)\b/i.test(line)) return 'Initiated'
  if (/\b(no|never|not|unpaid|unconfirmed|due|will|unless)\b/i.test(line)) return 'Unclear'
  if (/\b(approved|approval|authorized)\b/i.test(line)) return 'Approved'
  if (/\b(paid|sent|completed|credited|received|refunded|posted)\b/i.test(line)) return 'Paid'
  return 'Unclear'
}

export function parse(raw: string): Claim {
  const line = raw.trim().slice(0, 500)
  const amounts = Array.from(
    line.matchAll(
      /(?:^|\s|:)(?:(XLM|USDC)\s+(\d+(?:\.\d{1,7})?)|(\d+(?:\.\d{1,7})?)\s+(XLM|USDC))(?=\s|$)/gi,
    ),
  )
  const match =
    amounts.length === 1 && !/[-\d,.−]\s+\d|[-−]\s+(?:XLM|USDC)/i.test(line) ? amounts[0] : null
  return {
    status: classify(line),
    amount: match?.[2] ?? match?.[3] ?? '',
    asset: (match?.[1] ?? match?.[4] ?? '').toUpperCase(),
    date:
      line.match(/\b\d{4}[-/]\d\d[-/]\d\d\b|\b\d{1,2}[-/ ](?:[a-z]{3,9}|\d\d)[-/ ]\d{4}\b/i)?.[0] ?? '',
    order: line.match(/\border(?:\s+(?:id|ref))?\s*[:#]?\s+(\S+)/i)?.[1] ?? '',
    refund:
      line.match(
        /\b(?:refund (?:ref(?:erence)?|id)|ref(?:erence)?|installment id)\s*[:#]?\s+(\S+)/i,
      )?.[1] ?? '',
    address:
      line.match(/\bG[A-Z2-7]{55}\b/)?.[0] ??
      line.match(/\b(?:to|wallet|buyer|destination|recipient|address)\s*[:#]?\s+(G\S+|\S{12,})/i)?.[1] ??
      '',
    hash:
      line.match(/\b(?:hash|transaction(?: id)?|tx)\s*[:#]?\s+(\S+)/i)?.[1] ??
      (!/\border\b/i.test(line) ? line.match(/\b[a-f0-9]{64}\b/i)?.[0] : '') ??
      '',
  }
}

export function rows(data: Page): Row[] {
  const all = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((p) => p.lines))
  if (!all.length)
    return [{ raw: data.text.trim().slice(0, 500), bbox: null, confidence: 0, claim: parse('') }]
  return all.slice(0, 80).map(({ text, confidence, bbox }) => ({
    raw: text.trim().slice(0, 500),
    bbox,
    confidence: Math.max(0, Math.round(confidence)),
    claim: parse(text),
  }))
}

export function references(lines: Row[]) {
  const result = parse('')
  const conflicts: string[] = []
  for (const k of ['order', 'address', 'refund', 'date', 'hash'] as const) {
    const values = new Set(lines.map((l) => l.claim[k]).filter(Boolean))
    if (values.size === 1) result[k] = Array.from(values)[0]
    if (values.size > 1) conflicts.push(k)
  }
  return { result, conflicts }
}

function units(value: string) {
  if (!/^(?:0|[1-9]\d{0,11})(?:\.\d{1,7})?$/.test(value)) return null
  const [int, frac = ''] = value.split('.')
  const amount = BigInt(int + frac.padEnd(7, '0'))
  return amount <= 9223372036854775807n ? amount : null
}

function format(n: bigint) {
  const fraction = (n % 10000000n).toString().padStart(7, '0').replace(/0+$/, '')
  return String(n / 10000000n) + (fraction ? '.' + fraction : '')
}

export function comparison(claim: Claim, ledger: Ledger) {
  if (claim.status !== 'Paid')
    return {
      Unclear: 'Check the original status. This line cannot confirm a transfer.',
      Initiated: 'Initiated means pending. The transfer may never settle.',
      Failed: 'A failed transfer cannot show money received.',
      Reversed: 'A reversal is not a retained payment.',
      Purchase: 'Purchase amount is separate from the refund.',
      Balance: 'A balance is not a payment.',
      Fee: 'Fees never count toward the refund.',
      Approved: 'Approval alone moves no money.',
      'Other rail': 'This line describes a different currency or payment system.',
    }[claim.status]
  if (claim.order && !/^[a-f0-9]{64}$/i.test(claim.order))
    return 'Check the full order ID. The printed reference is incomplete or unreadable.'
  if (claim.order && claim.order.toLowerCase() !== ledger.orderId.toLowerCase())
    return 'Different order ID. Check the original purchase.'
  if (claim.address && claim.address !== ledger.buyer)
    return 'Recipient differs from the buyer. Check all characters in the original.'
  if (claim.asset && claim.asset !== ledger.asset)
    return 'Different currency. A label alone cannot identify the issuer.'
  const reported = units(claim.amount)
  if (!reported || !claim.asset)
    return 'Check the complete positive amount and its printed XLM or USDC label.'
  const current = ledger.returned === null ? null : units(ledger.returned)
  if (current === null) return 'Returned total unavailable. Recheck the order on Testnet.'
  const delta = reported - current
  if (delta === 0n)
    return 'Same amount as the returned total. A matching number cannot identify a payment.'
  return (
    'This line is ' +
    format(delta < 0n ? -delta : delta) +
    ' ' +
    ledger.asset +
    (delta > 0n ? ' above' : ' below') +
    ' the returned total. Check whether it describes one installment or the entire refund.'
  )
}
