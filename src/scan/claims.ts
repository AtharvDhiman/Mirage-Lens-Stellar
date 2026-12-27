import { providerBlock } from './provider-status'
import { movementWording } from './movement-wording'
import { refundControls } from './refund-controls'
import { externalInstrument } from './external-stage'
import { disputedCredit, paidPurchase, refundEvent } from './refund-events'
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
  'Refund policy',
  'Cash change',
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
  receipts?: { hash: string; kind: 'purchase' | 'approval' | 'refund'; amount: string; ledger: number }[]
}

// A list of states or a contradictory update cannot establish which state is current.
// Apply the same abstention to the optional text reviewer.
export function mixedStatus(raw: string) {
  const line = raw.toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ')
  const paid =
    /\b(paid|successful|complete|completed|credited|settled|received|sent|posted|refunded)\b/.test(
      line
        .replace(/\b(?:sent|submitted) for (?:review|processing|approval)\b/g, '')
        .replace(
          /\b(?:not|never|no|hasnt|has not|isnt|wasnt)(?: yet)? (?:been )?(?:paid|credited|sent|received|complete|completed|settled|posted|refunded)\b/g,
          '',
        ),
    )
  const pending = /\b(pending|processing|in progress|queued|in transit)\b/.test(line)
  const reversal = /\b(reversed|cancelled|canceled|voided|withdrawn)\b/.test(line)
  return (
    (paid && pending) ||
    (paid &&
      /\b(?:declined|failed|rejected|denied|unsuccessful)\b/.test(line) &&
      !/\b(?:failed to|unable to|could not|cannot|did not)\b/.test(line)) ||
    (paid &&
      /\b(?:not|never|no|hasnt|has not|isnt|wasnt)(?: yet)? (?:been )?(?:paid|credited|sent|received|complete|completed|settled|posted|refunded)\b/.test(
        line,
      )) ||
    (reversal &&
      /\b(paid|settled|credited|sent|refunded)\b/.test(line) &&
      !/\b(then|later|subsequently|now|but|since|afterwards)\b/.test(line)) ||
    (/\b(history|timeline|options)\b/.test(line) && pending && reversal)
  )
}

export function reviewableWording(raw: string) {
  return /\b(?:xlm|usdc|refund|payout|payment|credit|reimbursement|sent|paid|received|credited)\b/i.test(
    raw,
  )
}

// Classify refund workflow events before interpreting words such as
// "received" or "sent". Never feed normalized amounts back into the claim.
function wording(line: string) {
  return line
    .replace(/\b(?:\d+(?:\.\d+)? (?:xlm|usdc)|(?:xlm|usdc) \d+(?:\.\d+)?)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
function workflow(line: string): Status | undefined {
  const phrase = wording(line)
  const refund = /\b(?:refund|payout|reimbursement|repayment|credit)\b/.test(phrase)
  if (
    /\?|\b(?:whether|if|possibly|estimated|unknown|expected|would|should|might|may|or|unless|promised|eligible|before|until|supposed|guaranteed|projected|potential|estimate|expect|once|when|assuming|provided|could be)\b/.test(
      phrase,
    )
  )
    return
  const negative =
    /\b(?:not|no|without|never|isnt|wasnt|hasnt|wont|cant|cannot|havent|didnt|unable|unconfirmed|missing|yet|will|could|awaiting)\b/.test(
      phrase,
    )
  const success = /\b(?:completed|credited|paid|successful|settled|posted|deposited)\b/.test(phrase)
  const issue =
    /\b(?:failed|declined|rejected|denied|refused|cancelled|canceled|reversed|revoked|voided)\b/.test(
      phrase,
    )
  if (
    refund &&
    /\b(?:no (?:refund|credit|reimbursement) (?:granted|approved)|(?:refund|credit|request|claim|application) (?:was |is |has been )?not granted)\b/.test(
      phrase,
    )
  ) {
    if (
      success ||
      /\b(?:yet|pending|until|terms|policy|usually|will|unless|but|except|after|before|returns|days|items|goods|never|isnt|wasnt|hasnt|wont|dont|didnt)\b/.test(
        phrase,
      )
    )
      return 'Unclear'
    return 'Failed'
  }
  // A sender-side debit or a store's incoming payment is not a customer credit.
  if (
    !negative &&
    !issue &&
    !/\b(?:approval|permission|authorization|consent|acceptance|request|application|form|documents?|email|notice)\b/.test(
      phrase,
    ) &&
    (outboundWording(phrase) ||
      (/\b(?:i|you|buyer|customer|shopper|purchaser) (?:have |has |had )?(?:paid|sent|transferred)\b/.test(
        phrase,
      ) &&
        !/\b(?:sent|transferred) (?:back )?to (?:the )?(?:merchant|seller|store|originator)\b/.test(
          phrase,
        )))
  )
    return refund ? 'Unclear' : 'Purchase'
  if (negative || issue || success || mixedStatus(phrase)) return
  // An outgoing transfer that came back to its sender cannot be a refund
  // received from another party. Require matching origin and destination perspectives.
  if (
    /^(your|my) (?:outgoing )?(?:payment|transfer|transaction) (?:was |has been )?returned (?:back )?to \1 (?:account|wallet|balance)[.! ]*$/.test(
      phrase,
    )
  )
    return 'Reversed'
  if (!refund) {
    // A request for funds back describes the start of a process, without any
    // statement of payment. Require the currency on these compact claims.
    if (
      /\b(?:xlm|usdc)\b/.test(line) &&
      /^(?:(?:the )?(?:buyer|customer|shopper|purchaser) (?:has )?|(?:i|you|we) (?:have )?)(?:filed|submitted|lodged|opened) (?:a |the )?(?:claim|request) (?:for|to get) (?:(?:their|my|our|your) )?(?:(?:money|funds) )?back[.! ]*$/.test(
        phrase,
      )
    )
      return 'Initiated'
    return
  }
  if (
    /\b(?:receipts?|notice|copy|attachment|document|email|history|details|invoice|reminder|policy|update|instructions|message|statement|options|advice|request form|review form)\b/.test(
      phrase,
    )
  )
    return
  if (
    /\b(?:removed|deducted|withdrew|took|pulled|taken|withdrawn)\b.{0,38}\b(?:refund|payment|payout|reimbursement|credit)\b.{0,18}\b(?:back|from (?:your |my |the )?(?:wallet|balance|account))\b/.test(
      phrase,
    )
  )
    return 'Reversed'
  if (
    /\b(?:request|application|case|claim|ticket|filing)\b/.test(phrase) &&
    /\b(?:submitted|filed|registered|lodged|logged|opened|received|handling|reviewing|assessing|examining|evaluating|checking|processing|acknowledged)\b/.test(
      phrase,
    ) &&
    !/\b(?:consent|permission|approved|approval|authori[sz]ed|accepted|granted|rejected|refused|successful|closed|signed off|cancel|withdraw|reverse|to file)\b/.test(
      phrase,
    )
  )
    return 'Initiated'
  if (/\b(?:filed|applied|registered) for (?:a |the )?(?:refund|credit|reimbursement)\b/.test(phrase))
    return 'Initiated'
  if (
    /\b(?:okayed|okd|gave (?:the |its )?(?:go ahead|green light)|authorized release|granted permission|agreed to reimburse)\b/.test(
      phrase,
    )
  )
    return 'Approved'
}
// Match compact first-person descriptions only when the whole clause
// describes a credit and identifies the recipient or their account.
function recipientCredit(line: string) {
  if (!/\b(?:xlm|usdc|funds|money|credit|refund|payment|reimbursement|payout)\b/.test(line)) return false
  const phrase = wording(line)
    .replace(/\b(refund|reimbursement|payout|credit) of (?=(?:has )?(?:hit|reached|landed in) )/g, '$1 ')
    .replace(/[,! ]+(?:thank you|thanks|cheers)[!. ]*$/, '')
    .replace(/[.! ]+$/, '')
    .replace(/\b(?:my|your) (?:wallet|account|balance)\b/g, 'recipient account')
    .replace(/\b(?:the |a |my |your |our )?(?:refund|reimbursement|payout|credit)\b/g, 'credit')
  return [
    /^(?:i|you) (?:got|have got|received) (?:my |our |your )?(?:money |funds |payment |credit )?back$/,
    /^(?:the )?(?:customer|buyer|purchaser|shopper|recipient) (?:got|received|has received|has got) (?:their |the )?(?:money |funds |payment |credit )?back$/,
    /^recipient account (?:now )?(?:includes|reflects|shows) credit$/,
    /^credit (?:has )?(?:hit|reached|landed in) recipient account$/,
    /^(?:i|you) (?:can )?see credit in recipient account$/,
    /^(?:the )?(?:shopper|recipient|purchaser|beneficiary|client|buyer|customer) confirm(?:ed|s) receipt of credit$/,
  ].some((pattern) => pattern.test(phrase))
}

// Document delivery, review completion and email headings use the same
// verbs as financial transactions. Keep those out of payment comparisons.
export function administrativeText(line: string) {
  line = wording(line)
  return (
    refundControls(line) ||
    /\b(?:regarding|more about|summary|(?:keep|save|retain) (?:this|your|the) receipt)\b/.test(line) ||
    /\b(?:review|verification|form|paperwork|document|notice|notification|email|sms|receipt|statement|message|details|instructions) (?:has been |was |is )?(?:sent|received|completed|complete|delivered|posted)\b/.test(
      line,
    ) ||
    /\b(?:sent|received|delivered|completed) (?:the |your |a |an |my )?(?:refund |payment |transfer )?(?:review|verification|form|paperwork|document|email|sms|notification|message|statement|notice|details|instructions|receipt)\b/.test(
      line,
    ) ||
    /\bcleared (?:the |our |your )?(?:review|checks?|verification)\b/.test(line)
  )
}

// A payment received by a retailer points in the opposite direction to
// the buyer-side refund. A claim or application can also be received.
export function outboundWording(phrase: string) {
  return /\b(?:(?:seller|store|merchant|shop|retailer|vendor) (?:has |had )?(?:received|collected|was paid)|received by (?:the |your )?(?:merchant|shop|store|retailer|seller|vendor)|(?:sent|paid) by (?:the )?(?:customer|buyer|shopper|purchaser))\b/.test(
    phrase,
  )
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
  if (
    /\b(?:non ?refundable|no (?:cash |partial |product )?refunds?(?=\s*(?:$|[!.,;/]|allowed|accepted|available|permitted|and|of goods|for goods))|refunds? (?:policy|terms|within|only|are not allowed|not allowed)|not refundable|not eligible for (?:a )?refund|not returnable)\b/.test(
      line,
    ) &&
    !/\b(?:no refund (?:received|was|has|yet|paid|sent|issued)|not yet)\b/.test(line)
  )
    return 'Refund policy'
  if (/^(?:cash )?change(?: due| returned)?\s*(?::|[0-9]|rm\b|xlm\b|usdc\b)/.test(line))
    return 'Cash change'
  if (externalInstrument(line)) return 'Other rail'
  if (paidPurchase(line)) return 'Purchase'
  // Slash-separated status lists carry no reliable chronology.
  if (/[|/]/.test(line) && mixedStatus(line)) return 'Unclear'
  const update = refundEvent(raw)
  if (update) return update
  if (/\b(?:paid (?:with|using)|payment method|financial contribution to)\b/.test(line))
    return /\b(?:refund|payout|reimbursement)\b/.test(line) ? 'Unclear' : 'Purchase'
  if (/^submitted by\b/.test(line)) return 'Unclear'
  if (/^(?:paid|received) by\b/.test(line) && !/\b(?:refund|payout|reimbursement)\b/.test(line))
    return 'Unclear'
  if (
    /^(?:the )?(?:review|verification) (?:is |was )?complete[d]?(?: and |[.,] )(?:the |your |my )?(?:refund|reimbursement) (?:was |is |has been )?(?:approved|accepted|authori[sz]ed)[. !]*$/.test(
      wording(line),
    )
  )
    return 'Approved'
  if (administrativeText(line)) return 'Unclear'
  if (/\b(fee|fees|costs?)\b/.test(line))
    return /\b(?:might|may|could|would|possibly)\b/.test(line) ? 'Unclear' : 'Fee'
  if (
    /^(?:the |your |my )?(?:refund |reimbursement )?(?:claim|request|application) (?:was |has been )?(?:denied|rejected|refused|declined) (?:for|on|against) (?:the |your |my )?(?:purchase|order|sale)[.! ]*$/.test(
      wording(line),
    )
  )
    return 'Failed'
  if (
    /^(?:(?:my|the|your) )?(?:refund|reimbursement)(?: request)? (?:was |has been )?(?:declined|rejected|denied|refused) (?:for|on) (?:your |my |the )?(?:wallet )?(?:order|purchase)[.! ]*$/.test(
      wording(line),
    )
  )
    return 'Failed'
  const event = movementWording(line) ?? workflow(line)
  if (event) return event
  if (
    /\b(purchase|bought|sale)\b/.test(line) &&
    !/\b(?:unable to|could not|couldnt|cannot|failed to) refund\b/.test(line)
  )
    return 'Purchase'
  if (
    /\?|\b(if|whether|or|unless|may|might|would|possibly|estimated|unknown|expected|supposed|should|status unavailable)\b/.test(
      line,
    )
  )
    return 'Unclear'
  if (
    mixedStatus(line) ||
    /\b(?:status (?:is )?(?:unavailable|missing|unknown)|unable to confirm|not sure|check status|did (?:you|we|the)|has (?:my|your|the) (?:refund|payment))\b/.test(
      line,
    )
  )
    return 'Unclear'
  if (
    /\b(?:refund|request|return|payment|payout|transaction)\b/.test(line) &&
    /\b(?:was |is |has been )?not (?:approved|authori[sz]ed|accepted)\b/.test(line) &&
    !/\b(?:yet|still|pending|until|but|now|paid|successful)\b/.test(line)
  )
    return 'Failed'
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
  // A later clawback takes precedence over the original credit. Do not infer
  // direction from a removed document or from a proposed future reversal.
  if (
    /\b(?:refund|payment|payout|funds|credit|transfer|xlm|usdc)\b/.test(line) &&
    (/\b(?:reclaimed|clawed back|pulled back|taken back|rescinded)\b/.test(line) ||
      /\b(?:paid|settled|credited|posted|received|refunded)\b.{0,70}\b(?:then|later|subsequently|afterwards)\s+(?:was |were |got )?removed\b/.test(
        line,
      ))
  ) {
    if (
      /\b(?:not|never|wasnt|isnt|hasnt|will|could|cannot|didnt|might|should|pending|document|email|receipt|notification|message|link|item|method|card details|address|attachment|remove[d]? from (?:a |the )?(?:list|view|history))\b/.test(
        line,
      )
    )
      return 'Unclear'
    return 'Reversed'
  }
  if (
    /\b(reversal|reversed|canceled|cancelled|voided|reverted|rolled back|recalled|revoked|undone|undid|called off|cancell?ation (?:confirmed|complete|successful)|retracted|rescinded|invalidated|annulled|(?:credit|refund|payment|payout) (?:was )?removed from|chargeback|taken back|clawed back|withdrew|withdrawn)\b/.test(
      line,
    )
  )
    return 'Reversed'
  if (
    /\b(?:transfer|payment|credit|payout)\b.*\breturned\b/.test(line) &&
    !/\breturned (?:back )?to (?:you|your (?:wallet|account|balance))\b/.test(line)
  )
    return 'Reversed'
  if (
    /\b(?:approval|authori[sz]ation|consent|permission|refund request) (?:is |was )?(?:pending|required|needed|requested|awaited)\b/.test(
      line,
    )
  )
    return 'Initiated'
  if (
    /\b(?:approval|authori[sz]ation) (?:failed|denied|rejected)\b/.test(line) &&
    !/\b(?:paid|successful|completed)\b/.test(line)
  )
    return 'Failed'
  if (
    /\b(?:no|without|awaiting|missing|pending|not yet)\s+(?:merchant |seller )?(?:consent|authori[sz]ation|permission|approval)\b/.test(
      line,
    )
  )
    return 'Unclear'
  const approved =
    /\b(approved|approval|authori[sz]ed|authori[sz]ation|signed off|sign off (?:was |has been )?(?:received|given|granted|obtained)|cleared for (?:a |the )?(?:refund|payment|release|payout|disbursement|processing)|received (?:the |your )?(?:merchant |seller )?(?:consent|permission)|(?:consent|permission) (?:was |has been )?(?:given|received|granted|confirmed)|(?:ok|authori[sz]ed) to (?:send|issue|release|refund)|granted (?:your |the )?(?:refund|request|claim)|(?:request|claim|refund) (?:was |has been )?granted|agreed to refund|(?:return|refund|claim) (?:request )?accepted)\b/.test(
      line,
    )
  if (
    /\b(?:refund|payout|transaction|transfer|payment)\b/.test(line) &&
    /\bnot (?:successful|processed successfully)\b/.test(line) &&
    !approved &&
    !/\b(?:yet|still|pending|but|now|paid|completed)\b/.test(line)
  )
    return 'Failed'
  const failed =
    /\b(failed|declined|denied|rejected|refused|turned down|error (?:while )?(?:issuing|processing|sending|crediting)|unsuccessful|failure|blocked|bounced|insufficient (?:balance|funds)|(?:transaction|payment|transfer|credit|payout) error)\b/.test(
      line,
    ) ||
    /\b(?:couldnt|could not|unable to|didnt|did not|cannot|cant) (?:deliver|process|send|complete|credit|settle|pay|issue|refund|reimburse|go through|be sent|be credited|be processed|be refunded|be issued|succeed)\b/.test(
      line,
    )
  if (failed && (approved || /\b(?:paid|successful|completed)\b/.test(line))) return 'Unclear'
  if (failed) return 'Failed'
  if (/\bdebit\b/.test(line)) return 'Purchase'
  if (!approved && recipientCredit(line)) return 'Paid'
  if (
    /\b(?:confirming|waiting for confirmation|sent for processing|started returning|begun returning)\b/.test(
      line,
    ) &&
    !approved
  )
    return 'Initiated'
  const restoredBalance =
    /\bbalance (?:was |has been )?(?:restored|increased|includes (?:your |the )?completed refund)\b/.test(
      line,
    ) && /\brefund\b/.test(line)
  if (
    /\bbalance\b/.test(line) &&
    !restoredBalance &&
    !/\b(?:(?:credited|posted|added|returned) to (?:your |the )?(?:available |wallet |buyers |customers )?balance|balance (?:was |has been )?credited|balance increased\b.*\brefund)\b/.test(
      line,
    )
  )
    return 'Balance'
  if (
    /\b(?:refund|payout|transfer|payment)\b.*\b(?:ended in|stopped with|returned an) (?:an )?error\b/.test(
      line,
    )
  )
    return approved || /\b(?:yet|never|not|successful|credited|completed|paid)\b/.test(line)
      ? 'Unclear'
      : 'Failed'
  if (approved) return 'Approved'
  if (
    /\b(not|wasnt|never|isnt|hasnt|havent|didnt)\s+(?:yet\s+)?(?:been )?(?:started|initiated|submitted|processing|requested|queued|scheduled|sent)\b/.test(
      line,
    )
  )
    return 'Unclear'
  if (
    /\b(pending|processing|initiated|started|requested|scheduled|submitted|queued|working on|in the works|(?:began|begun|started) (?:returning|sending|processing)|being (?:returned|credited|transferred)|under review|awaiting|being (?:sent|reviewed|issued)|en route|on (?:its|the) way|in (?:the )?queue|in progress|in transit|in process|on hold|being processed|request received|in flight|waiting for|under ?way|sending|transferring)\b/.test(
      line,
    )
  )
    return 'Initiated'
  if (
    /\b(no|never|not|isnt|wasnt|werent|wont|cant|couldnt|could|didnt|hasnt|havent|unpaid|unconfirmed|due|will|yet to|to be|without|missing|request|claim|quote|target|proposed|wanted|promised|please|planned|potential|unsettled|has yet|yet|can|expect|allowed|cannot|has not|no longer|awaited|inquire|unsure|confirm whether|possible|to receive|to make|to return|promotional|future|eligible|once|when|notified|before|until|await|provisional|temporarily|temporary|projection|tentative|tomorrow|next week|how|promise|guaranteed|supposedly|alleged|assumed|anticipate|confirmation needed)\b/.test(
      line,
    )
  )
    return 'Unclear'
  // Distinguish movement toward the buyer from consent or a request received by a store.
  if (
    /\b(?:consent|acceptance|instructions?|paperwork|notice|message|details?|confirmation|documents?|case|application|form|email|acknowledg(?:e)?ment)\b.{0,20}\breceived\b|\breceived (?:a |the |your |my )?(?:message|email|notice|approval|confirmation|acceptance|consent|permission)\b|\bcleared for\b/.test(
      line,
    )
  )
    return 'Unclear'
  // Sender-only notices can precede a deposit. Do not turn dispatch into
  // receipt merely because the line also names a token and an amount.
  if (
    /\bsent\b/.test(line) &&
    /\b(?:refund|payout|reimbursement)\b/.test(line) &&
    !/\b(?:received|credited|posted|deposited|settled|delivered|reached|to (?:the |your |my |original )?(?:wallet|account|buyer|customer|you|recipient|payer)|sent (?:the )?(?:customer|buyer|you))\b/.test(
      line,
    )
  )
    return 'Initiated'
  if (
    restoredBalance ||
    /^(?:(?:refund|payment|payout|funds) (?:of )?)?(?:\d+(?:\.\d+)? (?:xlm|usdc)|(?:xlm|usdc) \d+(?:\.\d+)?) (?:is back in|landed in|reached|has reached|returned to) (?:your|the buyers|the customers) (?:account|wallet|balance)[.! ]*$/.test(
      line,
    ) ||
    /\b(?:returned(?: (?:xlm|usdc|\d+(?:\.\d+)?)){0,2} to (?:the )?(?:buyer|customer|you)|(?:refund|funds|payout|reimbursement)\b.{0,32}\b(?:has arrived|have arrived|reached (?:the |your )?(?:wallet|buyer|customer|customers wallet|buyers wallet))|(?:buyer|customer) confirm(?:s|ed) receipt|funds back with (?:the )?(?:customer|buyer))\b/.test(
      line,
    )
  )
    return 'Paid'
  if (
    /\b(paid|sent|completed|credited|received|refunded|posted|settled|deposited|delivered|reimbursed|(?:transfer|payment|payout|refund|credit) (?:successful|succeeded|complete)|(?:refund|funds|payment|deposit|payout) (?:has |have )?(?:arrived|landed)|successfully transferred|(?:refund|reimbursement|credit|payout|transfer|payment|deposit) (?:has )?(?:went through|gone through|cleared|was successful|was a success)|funds (?:were )?returned successfully|returned (?:back )?to (?:you|your (?:wallet|account|balance))|(?:added|posted) to your (?:wallet|balance)|balance increased\b.*\brefund|you (?:got|have got) .{1,32} back|successfully (?:refunded|returned to (?:you|your wallet)))\b/.test(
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
  const status = classify(line)
  const truncated = raw.trim().length > 500 || /[\r\n]/.test(line)
  return {
    status:
      status === 'Paid' && (truncated || providerBlock(line) || disputedCredit(line))
        ? 'Unclear'
        : status,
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
      'Refund policy': 'This describes a store policy. Check the refund timeline for an actual payment.',
      'Cash change': 'Cash change at checkout is separate from a refund.',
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
