// Only explicit, non-credit provider codes. Fusing arbitrary OCR words can
// turn unrelated rows into a payment, so retain the original line boundaries.
import type { Stage } from './printed-stage'

const codes = new Map<string, Stage>([
  ['refundedreversed', 'Reversed'],
  ['refundfailed', 'Declined'],
  ['acquirerrefundfailed', 'Declined'],
  ['unconfirmedrefundfailed', 'Declined'],
  ['refundauthorised', 'Approved'],
  ['refundpending', 'Processing'],
  ['sentforrefund', 'Processing'],
  ['refundscheduledunconfirmed', 'Processing'],
  // The processor can still be reconciling a payment the shopper received.
  ['refundnotcleared', 'Review'],
  ['refundnotprocessed', 'Review'],
])

// Whole words are enough to veto a credit, never to assert a new outcome.
// Also catch snake_case labels and OCR that inserts separators between words.
const outstanding =
  /\b(?:(?:on|temporary)[\s_-]+hold|requires?[\s_-]+action|action[\s_-]+required|refund(?:ed)?[\s_-]+(?:reversed|failed)|refund[\s_-]+not[\s_-]+(?:cleared|processed))\b/i
export function providerBlock(raw: string) {
  const text = raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\bno action (?:needed|required)\b/g, '')
  return outstanding.test(text) || (text.match(/[a-z]+/g) ?? []).some((word) => codes.has(word))
}

export function providerCode(text: string) {
  return codes.get(text.replace(/^(?:payment |refund )?status /, '').replace(/[.!]$/, ''))
}

// A status belongs to the refund only when the field explicitly identifies
// it or an adjacent "Refund" heading provides that context.
export function fieldStage(text: string, prev: string): Stage | undefined {
  const field = text.replace(/[.!]$/, '')
  const context = /^(?:(?:your )?refund(?: request)?(?: status)?|status of refund)$/.test(prev)
  const ownLabel = field.replace(
    /^(?:(?:your )?refund(?: request)? status|status of refund|(?:your )?refund(?: is| was)?) /,
    '',
  )
  if (!context && ownLabel === field) return
  const value = ownLabel === field ? field.replace(/^status /, '') : ownLabel
  if (/^(?:temporary|on)[ -]hold$/.test(value)) return 'On hold'
  if (/^(?:requires? action|action required)$/.test(value)) return 'Action required'
  if (/^cancell?ed$/.test(value) && (/\bstatus\b/.test(field) || context)) return 'Canceled'
  if (context && field.startsWith('status ')) {
    if (value === 'pending' || value === 'processing') return 'Processing'
    if (value === 'failed' || value === 'declined') return 'Declined'
    if (value === 'reversed') return 'Reversed'
    if (value === 'approved') return 'Approved'
  }
}
