import { fieldStage, providerBlock, providerCode } from './provider-status'

// Match explicit merchant language in the primary OCR only. Never join amounts,
// identities or statuses across documents. Preserve the source for review.
export const stages = {
  'Return started':
    'Check whether the store has received the item. A return can start before a refund is approved.',
  Requested: 'Keep the request reference. The merchant may still need to review eligibility.',
  Approved: 'Look for a separate transfer reference. Approval alone moves no money.',
  Processing: 'Ask when the transfer was initiated and which payment method the merchant used.',
  'On hold':
    'Check the original payment and clearing status with the provider. A hold does not establish a credit.',
  'Action required':
    'Check the next step inside the provider’s own app. A refund may still need action.',
  Canceled:
    'Confirm whether the original payment went through. A canceled refund may never have been sent.',
  Issued:
    'Check the original payment method for a credit. The provider can mark a refund as issued before it arrives.',
  Declined: 'Check the rejection reason and ask whether a new request is required.',
  Reversed: 'Check for a later debit or cancellation before counting any credit.',
  'Refund document':
    'The heading identifies a refund document. Look for the transaction status and final destination inside it.',
  Review:
    'The wording is conditional, incomplete or conflicting. Check the latest dated update and its reference.',
} as const
export type Stage = keyof typeof stages

const blocked =
  /\?|\b(?:not|no|never|hasnt|havent|isnt|wasnt|dont|didnt|wont|cannot|cant|couldnt|if|when|once|until|unless|whether|or|may|might|will|would be|should|expected|estimate[d]?|eligible|policy|policies|example|sample|possible|unconfirmed|awaiting|without|missing|yet|how|why|before|after|to be|can be|must be|could be|would have)\b/
const uncertain =
  /\b(?:refunded|issued|completed|successful|succeeded|approved|sent|processing|pending|processed|rejected|failed|reverse[d]?|denied|confirmed|cancelled|canceled)\b/
const issued =
  /\brefund(?: status)?(?: was| is| has been)? (?:issued|paid|processed|completed|sent|successful|succeeded|settled|credited)\b|\b(?:we have |weve |we )?(?:issued|processed|sent|completed) (?:your |a |the )?(?:partial |full )?refund\b|\b(?:fare|charges|order|payment|partially|fully|status|amount|has been|was) refunded\b/
const document =
  /\b(?:refund (?:notice|statement|receipt|confirmation)|receipt of (?:a |your )?refund|details of (?:[a-z]+ )?refund|refund (?:is |was |has been )?confirmed)\b/

export function printedStage(raw: string, refundClue: boolean): Stage | undefined {
  if (raw.length > 100000 || /\b(?:xlm|usdc|stellar|reimbursement)\b/i.test(raw)) return
  const lines = raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[:|_=·–—]+/g, ' ')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  if (lines.length > 160 || lines.some((l) => l.length > 500)) return
  if (!refundClue && !lines.some((l) => /\brefund(?:ed)?\b/.test(l) || providerCode(l))) return
  const hits = new Set<Stage>()
  let heading = false,
    caution = false
  for (const [i, text] of lines.entries()) {
    const next = lines[i + 1] ?? ''
    const prev = lines[i - 1] ?? ''
    const denied = /\b(?:not|never|no|wasnt|cant|isnt|hasnt|if|will be|to be|would be)$/.test(prev)
    const exact = providerCode(text) ?? fieldStage(text, prev)
    if (exact) {
      if (denied) caution = true
      else hits.add(exact)
      continue
    }
    if (/^return (?:started|initiated|requested)[.!]?$/.test(text)) hits.add('Return started')
    const join =
      /^(?:(?:your )?refund(?: request)?(?: status| has been| was| is)?|status of refund)$/.test(text)
    const l =
      join &&
      /^(?:approved|pending|failed|reversed|processing|declined|successful|succeeded|completed|issued|submitted|denied|sent|cancelled|canceled)[.!]?$/.test(
        next,
      )
        ? text + ' ' + next
        : text
    // Do not also interpret a labeled cancellation as a reversal.
    if (l !== text && fieldStage(next, text)) {
      if (denied) caution = true
      continue
    }
    if (!/\brefund(?:ed)?\b/.test(l)) {
      if (
        /\b(?:reversed|declined|failed|denied|cancelled|canceled|voided|not (?:yet )?(?:received|credited|sent|issued|paid|completed)|still pending)\b|^(?:pending|issued|paid|completed)[.!]?$/.test(
          l,
        ) &&
        !/\brefund(?: request)?(?: status| has been| was| is)?$/.test(prev)
      )
        caution = true
      continue
    }
    if (
      /\b(?:refunded|credited|settled|issued|completed|sent|successful|succeeded)\b/.test(l) &&
      providerBlock(l)
    )
      caution = true
    if (blocked.test(l) || denied) {
      if (uncertain.test(l) && !(hits.has('Return started') && /\bwill be processed when\b/.test(l)))
        caution = true
      continue
    }
    if (document.test(l)) heading = true
    if (
      /\brefund(?: request)?(?: status)?(?: has been| was| is)? (?:failed|denied|declined|rejected|unsuccessful)\b/.test(
        l,
      )
    )
      hits.add('Declined')
    if (
      /\brefund(?: request)?(?: status)?(?: has been| was| is)? (?:reversed|cancelled|canceled|voided)\b/.test(
        l,
      )
    )
      hits.add('Reversed')
    if (
      /\brefund(?: request)?(?: status)?(?: has been| was| is)? (?:approved|accepted|authorized)\b/.test(
        l,
      )
    )
      hits.add('Approved')
    if (
      /\brefund (?:request|application)(?: has been| was| is)? (?:now )?(?:submitted|received|pending|under review)\b|\brefund requested\b/.test(
        l,
      )
    )
      hits.add('Requested')
    if (
      /\brefund(?: status)?(?: has been| was| is)? (?:started|initiated|processing|pending|being processed|in progress|on its way)\b|\brefund request\b.{0,30}\binitiated (?:the |your )?payment\b/.test(
        l,
      )
    )
      hits.add('Processing')
    if (issued.test(l) || /^(?:[a-z]{3,9}\s*[\d., /-]+ )?refunded[.! -]*$/.test(l)) {
      if (
        /\b(?:request|pending|scheduled|processing|unsure|unverified|unpaid|reversed|cancelled|canceled|failed|rejected|declined|denied|unsuccessful|for review|for approval|for processing|to (?:the )?(?:seller|merchant))\b/.test(
          l,
        )
      )
        caution = true
      else hits.add('Issued')
    }
  }
  if (
    hits.has('Issued') &&
    lines.some(
      (line) =>
        providerBlock(line) ||
        /^(?:status )?(?:pending|in progress|processing|not yet processed)[.!]?$/.test(line) ||
        /\b(?:refund|refunded)\b.*\b(?:unsuccessful|revers(?:ed|al)|cancel(?:led|ed)|denied|failed|rejected|voided|pending)\b/.test(
          line,
        ),
    )
  )
    caution = true
  if (caution || hits.size > 1) return 'Review'
  return [...hits][0] ?? (heading ? 'Refund document' : undefined)
}
