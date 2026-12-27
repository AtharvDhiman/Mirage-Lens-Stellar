import { refundControls } from './refund-controls'
import { providerBlock, providerCode } from './provider-status'
import { externalCredit, externalCurrency } from './external-credit'
import { disputedCredit, refundEvent, returningMoney } from './refund-events'

const namedRail = /\b(?:bank|card|upi|ach|wire)\b/

// Both callers supply normalized, lowercase text. Keep all such claims out
// of Stellar comparisons even if a separate wording note can be shown.
export function externalInstrument(line: string) {
  return namedRail.test(line) || externalCurrency.test(line)
}

// A separate reading of the printed line. No value, currency or reference
// from this classifier is eligible for a Stellar match.
export const externalNames = {
  Paid: 'Credit reported',
  Approved: 'Approval reported',
  Initiated: 'In progress',
  Reversed: 'Reversal reported',
  Failed: 'Failure reported',
  Unclear: 'Check the original',
}
export type ExternalStage = keyof typeof externalNames

export function externalStage(raw: string): ExternalStage | undefined {
  const stage = readExternal(raw)
  if (stage === 'Paid' && disputedCredit(raw)) return 'Unclear'
  return stage === 'Review wording' ? 'Unclear' : stage
}

// Confidence in OCR characters says nothing about the meaning of an event.
// Permit one local non-credit suggestion only for an unresolved external line.
export function canReviewExternal(raw: string) {
  return readExternal(raw) === 'Review wording'
}

function readExternal(raw: string): ExternalStage | 'Review wording' | undefined {
  if (raw.length > 500 || /[\r\n]/.test(raw)) return
  const line = raw.normalize('NFKC').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim()
  if (!externalInstrument(line)) return
  // Only accept a stand-alone status field. A provider code alongside a
  // credit claim still blocks that claim and cannot resolve the conflict.
  const field = line.match(
    /^(?:refund )?status(?: (?:changed|updated|set) to| is)?[ :]+([a-z]+)(?: for .+)?[.!]?$/,
  )
  if (
    field &&
    !/\?|\b(?:if|will|or|not|never|credited|received|posted|paid|pending|failed|approved|reversed|xlm|usdc|stellar)\b/.test(
      line,
    )
  ) {
    const status = providerCode(field[1])
    if (status === 'Declined') return 'Failed'
    if (status === 'Processing') return 'Initiated'
    if (status === 'Approved' || status === 'Reversed') return status
    if (status === 'Review') return 'Unclear'
  }
  if (
    !/\b(?:refund(?:ed|s)?|reimbursement|reimbursed|money back|return credit)\b/.test(line) &&
    !returningMoney(line)
  )
    return
  const requireArrival = !namedRail.test(line) || !/\brefund(?:ed|s)?\b/.test(line)
  const mixedRail = /\b(?:xlm|usdc|stellar|testnet)\b/.test(line)
  if (requireArrival && mixedRail) return 'Unclear'
  const update = refundEvent(raw)
  if (update) return update === 'Paid' && mixedRail && externalCurrency.test(line) ? 'Unclear' : update
  if (refundControls(line)) return 'Unclear'
  if (
    /\?|\b(?:if|can|may|might|could|should|expected|scheduled|or|whether|not|no|never|unable|cannot|cant|wasnt|isnt|didnt|hasnt|havent|would|will|yet|unconfirmed|apparently|unsure|reportedly|alleged|estimate|delay|due(?! to)|eligible|policy|want|supposed|tomorrow|next week|before|until|provisional|temporary|dispute|claim form|message|notice|letter|confirmation|email|statement|instructions|receipt|chargeback|fee|fees|verify|please|check|example|hypothetical|possible|unless|when|how|why|without|but|except)\b/.test(
      line,
    )
  )
    return 'Unclear'
  if (requireArrival) {
    if (
      providerBlock(line) ||
      /\b(?:purchase|sale|invoice|form|documents?|charges?|debited|allegedly|unverified|supposedly|werent|wont|dont|doesnt|hadnt|hypothetically|once|possibly|promised|unsuccessfully)\b/.test(
        line,
      )
    )
      return 'Unclear'
    if (externalCredit(line)) return 'Paid'
  }
  const failed =
    /\b(?:failed|declined|rejected|denied|blocked|refused|unsuccessful|bounced|turned down|couldnt (?:process|refund|issue)|wouldnt accept)\b/.test(
      line,
    )
  const reversed =
    /\b(?:reversed|taken back|took back|clawed back|cancelled|canceled|withdrawn|voided|rescinded|recalled|revoked|undone|called off|cancellation confirmed)\b/.test(
      line,
    )
  const approved =
    /\b(?:approved|authori[sz]ed|accepted|granted|signed off|(?:got|received) (?:final )?approval|agreed to (?:issue|refund)|cleared for (?:payment|release))\b/.test(
      line,
    )
  const moving =
    /\b(?:processing|pending|initiated|submitted|started|requested|in transit|under review|on (?:its|the) way|en route|in progress|queued|sent|forwarded|reviewing|asked|waiting for|request (?:was )?received)\b/.test(
      line,
    )
  const cleaned = line.replace(/\b(?:request (?:was )?received|received (?:final )?approval)\b/g, '')
  const credit =
    /\b(?:posted|credited|deposited|landed|received|reached|appeared|arrived|added|reflected|available to spend|(?:now |back )?in (?:your|my) (?:bank |card )?balance)\b|\bbalance (?:now )?(?:includes|reflects|shows)\b/.test(
      cleaned,
    )
  const events = [failed, reversed, approved, moving, credit].filter(Boolean).length
  // Lack of vocabulary can warrant a second reading. Conflicting events,
  // mixed rails, provider holds and ambiguous directions must stay unresolved.
  if (
    events === 0 &&
    !mixedRail &&
    !providerBlock(line) &&
    !/\b(?:although|allegedly|unverified|supposedly|wouldnt|couldnt|werent|wont|dont|doesnt|hadnt|paid|settled|completed|reversal|cancellation)\b/.test(
      line,
    )
  )
    return 'Review wording'
  if (events !== 1) return 'Unclear'
  if (failed) return 'Failed'
  if (reversed) return 'Reversed'
  if (approved) return 'Approved'
  if (moving) return 'Initiated'
  // An explicit failure or reversal above must stay visible. Only veto a credit.
  if (requireArrival || providerBlock(line)) return 'Unclear'
  // For an incoming credit insist on both a posting and its direction.
  if (
    /\b(?:merchant|seller|store|retailer|recipient bank|receiving bank|their|request|case|appeal|application|debited|debit(?! card)|purchase|spent|waiting|awaiting|pending|reversal|cancellation|being|to be)\b/.test(
      line,
    )
  )
    return 'Unclear'
  // An alert can mention a posted purchase followed by a refund question.
  if (
    /\b(?:charge|bill|order|sale|withdrawal|disputed|unverified|supposedly|reminder|support|regarding|query|ref(?:erence)?|asking|attempt|to receive)\b/.test(
      line,
    )
  )
    return 'Unclear'
  const recipient =
    /\b(?:to|on|into|in|at|reached) (?:your|my|the buyers|the customers) (?:original |payment |bank |credit |debit |transit |travel )*(?:card|account|bank|balance)\b/.test(
      line,
    )
  if (
    /\b(?:your|my) (?:refund |bank |card )?(?:balance|account) (?:was )?(?:updated|credited)\b.*\brefund credited\b|\brefund (?:is )?(?:(?:back|now) in (?:your|my) (?:bank |card )?balance|available to spend)\b|\bcard ending (?:in )?\d{4} (?:has )?received (?:your|my) .{0,22}refund\b/.test(
      line,
    ) ||
    (recipient &&
      /\b(?:posted|credited|reached|landed|appeared|deposited|arrived|added|reflected|received)\b/.test(
        line,
      )) ||
    /\b(?:you|i) (?:have |just )?received\b|\b(?:your|my) (?:bank |card |account |bank account |credit card |debit card )?balance (?:now )?(?:includes|reflects|shows)\b|\b(?:your|my) (?:bank|card issuer) (?:has )?credited (?:the |a |your |my )?(?:refund|(?:[$₹£€]?\d+(?:\.\d+)? )(?:[a-z]{3,4} )?refund)[. !]*$|\b(?:your|my) (?:bank account|card|account) (?:was |has been )?credited\b/.test(
      line,
    )
  )
    return 'Paid'
  return 'Unclear'
}
