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
export type Payout = { hash: string; part: string; amount: string; ledger: number }
export type Ledger = {
  returned: string | null
  asset: string
  orderId: string
  buyer: string
  payouts?: Payout[]
}

function classify(raw: string): Status {
  // Normalize wording only. Never substitute characters in amounts or references.
  const line = raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[-–—_]+/g, ' ')
    .replace(/\b[a-z]{2,}[01][a-z]+\b/g, (word) => {
      const fixed = word.replaceAll('0', 'o').replaceAll('1', 'i')
      // Repair only non-payment terms. A dubious "pa1d" still requires review.
      return /^(?:approved|declined|pending|denied|error|processing|voided|rejected|initiated|failed)$/.test(
        fixed,
      )
        ? fixed
        : word
    })
    .replace(/\bno action (?:needed|required)\b/g, '')
    .replace(/\s+/g, ' ')
  if (/\b(upi|inr|usd|bank|card|ach|wire|eur|usdt|btc|eth)\b|[₹$€£]/.test(line)) return 'Other rail'
  if (/\b(fee|fees|costs?)\b/.test(line)) return 'Fee'
  if (/\b(purchase|bought|sale)\b/.test(line)) return 'Purchase'
  if (
    /\?|\b(if|whether|or|unless|may|might|would|possibly|estimated|unknown|expected|supposed|should|status unavailable)\b/.test(
      line,
    )
  )
    return 'Unclear'
  if (
    /\b(?:not|never|no|isnt|wasnt|didnt)\s+(?:yet\s+)?(?:reversed|cancelled|canceled|approved|failed|denied|pending|authorized|rejected|declined)\b/.test(
      line,
    )
  )
    return 'Unclear'
  if (
    /\b(?:returned|sent|paid|credited|transferred|back)(?:\s+back)?\s+to\s+(?:(?:the|original|your)\s+)*(?:sender|seller|store|merchant|originator)\b/.test(
      line,
    )
  )
    return 'Reversed'
  if (
    /\b(reversal|reversed|canceled|cancelled|voided|reverted|rolled back|recalled|revoked|undone|retracted|chargeback|taken back|clawed back|withdrew|withdrawn)\b/.test(
      line,
    )
  )
    return 'Reversed'
  if (/\b(?:transfer|payment|credit|payout)\b.*\breturned\b/.test(line)) return 'Reversed'
  const approved =
    /\b(approved|approval|authori[sz]ed|authori[sz]ation|signed off|agreed to refund|(?:return|refund|claim) (?:request )?accepted)\b/.test(
      line,
    )
  const failed =
    /\b(failed|declined|denied|rejected|refused|unsuccessful|failure|blocked|insufficient (?:balance|funds)|(?:transaction|payment|transfer|credit|payout) error)\b/.test(
      line,
    ) ||
    /\b(?:couldnt|could not|unable to|didnt|did not|cannot|cant) (?:deliver|process|send|complete|go through|be sent|be processed|succeed)\b/.test(
      line,
    )
  if (failed && (approved || /\b(?:paid|successful|completed)\b/.test(line))) return 'Unclear'
  if (failed) return 'Failed'
  if (/\bdebit\b/.test(line)) return 'Purchase'
  if (/\bbalance\b/.test(line) && !/\bcredited to (?:your |the )?balance\b/.test(line)) return 'Balance'
  if (approved) return 'Approved'
  if (
    /\b(not|wasnt|never|isnt)\s+(?:yet\s+)?(?:started|initiated|submitted|processing|requested|queued|scheduled|sent)\b/.test(
      line,
    )
  )
    return 'Unclear'
  if (
    /\b(pending|processing|initiated|started|requested|scheduled|submitted|queued|under review|awaiting|in progress|in transit|in process|on hold|being processed|on the way|request received|in flight|waiting for|under ?way|sending|transferring)\b/.test(
      line,
    )
  )
    return 'Initiated'
  if (
    /\b(no|never|not|isnt|wasnt|werent|wont|cant|couldnt|could|didnt|hasnt|havent|unpaid|unconfirmed|due|will|yet to|to be|without|missing|request|claim|quote|target|proposed|wanted|promised|please|planned|potential|unsettled|has yet)\b/.test(
      line,
    )
  )
    return 'Unclear'
  if (
    /\b(paid|sent|completed|credited|received|refunded|posted|settled|deposited|delivered|reimbursed|(?:transfer|payment|payout|refund|credit) (?:successful|succeeded|complete)|(?:refund|funds|payment|deposit|payout) (?:has |have )?(?:arrived|landed)|successfully transferred)\b/.test(
      line,
    )
  )
    return 'Paid'
  return 'Unclear'
}

export function parse(raw: string): Claim {
  const line = raw.trim().slice(0, 500)
  const amounts = Array.from(
    line.matchAll(
      /(?:^|\s|:)(?:(XLM|USDC)\s+(\d+(?:\.\d{1,7})?)|(\d+(?:\.\d{1,7})?)\s+(XLM|USDC))(?=\s|[;:)]|[.,](?:\s|$)|$)/gi,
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
    order: line.match(/\border(?:\s+(?:id|ref))?(?:\s*[:#]\s*|\s+)(\S+)/i)?.[1] ?? '',
    refund:
      line.match(
        /\b(?:refund (?:ref(?:erence)?|id)|installment id|(?<!order )ref(?:erence)?)(?:\s*[:#]\s*|\s+)(\S+)/i,
      )?.[1] ?? '',
    address:
      line.match(/\bG[A-Z2-7]{55}\b/)?.[0] ??
      line.match(/\b(?:to|wallet|buyer|destination|recipient|address)\s*[:#]?\s+(G\S+|\S{12,})/i)?.[1] ??
      '',
    hash:
      line.match(/\b(?:hash|(?:transaction|tx)(?: (?:id|hash))?)(?:\s*[:#]\s*|\s+)(\S+)/i)?.[1] ??
      (!/\b(?:order|installment|refund (?:ref|id)|ref(?:erence)?)\b/i.test(line)
        ? line.match(/\b[a-f0-9]{64}\b/i)?.[0]
        : '') ??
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

export function units(value: string) {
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
