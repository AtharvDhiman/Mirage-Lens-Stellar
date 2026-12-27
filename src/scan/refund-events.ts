import { externalAmount, externalCurrency } from './external-credit'
import type { ExternalStage } from './external-stage'
import { providerBlock } from './provider-status'
import { refundControls } from './refund-controls'

const nativeAmount = /\b(?:\d+(?:\.\d+)? (?:xlm|usdc)|(?:xlm|usdc) \d+(?:\.\d+)?)\b/g
const subject = /\b(?:refund(?:ed)?|reimburse(?:d|ment)|payout|return credit|money back)\b/
const credit =
  /\b(?:credited|received|posted|deposited|paid|settled|landed|arrived|reached|collected|refunded|added|booked|spendable)\b/
const reversal =
  /\b(?:reversed|reversal|reversing|unwound|recovered|cancel(?:s|led|ed)? out|cancell?ing out|offsetting|recaptured|taken back|took back|clawed back|recalled|rescinded|undone|rolled back|revoked|reclaimed|recouped|withdrew|withdrawn|voided|pulled back)\b|\b(?:(?:went|sent|returned|came|routed) (?:back )?|back )to (?:the |our |original )*(?:merchant|seller|shop|store|sender|originator)(?! (?:credit|wallet|card|refund))\b/
const failure =
  /\b(?:declined|rejected|refused|denied|failed|unsuccessful|turned down|bounced|blocked)\b/
const decision =
  /\b(?:approved|accepted|authori[sz]ed|granted|sanctioned|signed off|green light|go ahead|(?:agreed|agrees) to|(?:received|got|has|given|gave|obtained|final) (?:[a-z]+ ){0,2}approval|cleared .{0,40}for (?:payment|release|payout)|refund (?:was |is )?allowed)\b/
// A destination alone identifies where money is intended to go. A progressive
// verb signals unfinished delivery, even when it says "back to your account".
const inFlight =
  /\b(?:heading|headed|travell?ing|going|coming|moving|making (?:its|the) way|on (?:its|the) way|being (?:returned|sent|credited|processed|transferred|issued|delivered|routed)|awaiting (?:posting|delivery|settlement)|pending|processing|on hold|in transit|in progress|en route|in flight|in the queue|queued|scheduled|on route|due to arrive|will arrive|yet to (?:arrive|clear|post))\b/
const debit =
  /\b(?:debit(?! (?:card|account))|debiting|debited|recharged|clawback|reclaiming|recovered|recapture|rescission|charge(?! card)|charged|negative|deduction|pulling back|undid|cancel(?:lation|ation)|vanished|disappeared|clawing back|deducted|deducting|withdrawal|subtracted|recouping|reverses?|taken (?:out|back)|cancel(?:s|led|ed)? out|revoking|unwinding|removed|charged again|returned to sender|charged back|reverted)\b/
// Past-tense handoff describes movement by a sender, not arrival.
const handoff =
  /\b(?:sent|submitted|dispatched|forwarded|broadcast|mailed|routed|released|handed\b.{0,50}\b(?:off|over)|passed\b.{0,50}\bon to)\b/
const transit =
  /\b(?:initiated|started|under ?way|routing|issued|left (?:our|the)|with (?:the |your )?(?:processor|card processor|issuer) now|awaiting confirmation)\b/
const speculative =
  /\b(?:unless|whether|if|would|may|might|could|should|can|will|wont|possibly|probably|apparently|allegedly|reportedly|supposedly|supposed|expected|estimate[d]?|unverified|unconfirmed|unsure|hypothetical|example|sample|preview|eligible|eligibility|policy|policies|typically|usually|normally|proposed|future|tomorrow|next week|once|when|until|before|promised|potential|possible|likely|scheduled|to be|yet to|to receive|to arrive|to appear)\b/
const negated =
  /\b(?:not|no|never|without|nothing|cannot|unable|cant|couldnt|wouldnt|isnt|arent|wasnt|werent|didnt|doesnt|dont|hasnt|havent|hadnt|wont)\b/
const administrative =
  /\b(?:receipt|tracking|email|sms|notice|notification|paperwork|form|appeal|case|claim|request|application|instructions|letter|message|documents?|voucher|coupon|reference|code|proof|copy|reminder|offer|announcement|enquiry|inquiry|summary|options|advice|estimate|example|information|details|update|screenshot|confirmation|link|status page)\b/
// Only an identified beneficiary or a first/second-person account can
// supply direction. A processor accepting funds does not establish arrival.
const sellerDirection =
  /\b(?:(?:merchant|seller|store|retailer|shop|vendor|supplier|sender|issuer|bank|processor|we) (?:has |have |just )?(?:got|received|collected)|(?:to|into|in|by|for) (?:(?:a|the|our|your|my|original|local) )*(?:merchant|seller|store|shop|vendor|supplier|sender|retailer)(?! (?:credit|wallet|card|refund))|(?:credited|paid) (?:the )?(?:merchant|seller|store|shop|vendor|sender|retailer)|(?:merchants?|sellers?|vendors?|suppliers?|retailers?|senders?|issuers?|our|its|their|someone elses) (?:bank )?(?:balance|account|wallet|card)|(?:you|i|buyer|customer) (?:have |has )?paid)\b/
const owner =
  /\b(?:your|my|(?:the )?(?:buyers|shoppers|customers|purchasers|beneficiarys|recipients|cardholders)) (?:(?!merchant |seller |vendor |sender |refund |reimbursement |payout |request |charge |payment to |to |in |from |on |not |no |was |is |has |had |for |and |or |with )[a-z]+ ){0,2}(?:account|balance|wallet|card|statement|visa|mastercard)(?: balance)?(?! (?:issuer|processor|provider|company|network|bank|merchant|statement copy|application|request|service|holder))\b/g
const inquiry =
  /\?|(?:^|[.!;] )(?:(?:do|did|has|have|was|is|are|were|does) (?:it|a|an|there|i|you|this|the|that|my|your|our|any|refund)|where|how|why|what|confirm|verify|check whether)\b/
const unreliable =
  /\b(?:temporar(?:y|ily)|provisional(?:ly)?|simulated|placeholder|sample|unposted|unsettled|incorrect(?:ly)?|strangers?|someone else|wrong|former|disputed|upcoming|unavailable|missing|unpaid|incomplete|hold|held|under investigation|by mistake|mistaken|test|offered|proposed|pledged|estimated|projected|uncleared|unprocessed|blank|undecided|status only|status alert|authori[sz]ation|approval|reminder|expected|refund (?:record|adjustment|entry|reference|status|notice|terms|tracker|preview|alert|advice|link|instructions|form|summary|estimate|quote|details)|unsuccessfully|awaiting|conditional|subject to|depending on|question|query|fraud|attempt(?:ed)?|trying|applied for|filed for|asked for|requesting|dispute|removed|chargeback|on hold|under review|for review|for approval|for processing|please|verify|wonder|asking|either|or|yet|due(?! to)|in error|mistakenly|quote|vouchers?|coupons?|acknowledg(?:e)?ment|for demonstration|on file|unknown|uncertain|pending|processing|in transit|frozen|except|waiting|promises?|purported|retracted)\b/
const purchaseAction =
  /\b(?:order|sale|invoice|purchase|original payment|charge|bill|booking)\b.{0,24}\b(?:paid|posted|settled|credited|completed|received|charged|refunded|processed)\b|\b(?:paid|posted|received|settled|completed)\b.{0,24}\b(?:order|sale|invoice|purchase|original payment|charge|bill)\b/
const paperwork =
  /\b(?:request|claim|application|receipt|email|notice|documents?|confirmation|instructions|message|reference|letter|paperwork|notification|authorization|approval|decision|code)\b.{0,24}\b(?:paid|posted|sent|completed|received|delivered)\b|\b(?:received|delivered|posted|sent|completed)\b.{0,26}\b(?:request|claim|application|receipt|email|notice|documents?|confirmation|instructions|message|letter|paperwork|notification|authorization|approval|decision|code)\b/

// The markers exist only inside this grammar. They cannot supply any part
// of an amount, asset, address, reference or payment match.
function redact(line: string) {
  return line.replace(externalAmount, '¤').replace(nativeAmount, '¤')
}

// A provider may describe returning money to the original payment method
// without using the word refund. Only a progress reading is allowed here.
export function returningMoney(line: string) {
  if (
    subject.test(line) ||
    inquiry.test(line) ||
    negated.test(line) ||
    speculative.test(line) ||
    administrative.test(line) ||
    failure.test(line) ||
    reversal.test(line) ||
    credit.test(line) ||
    refundControls(line) ||
    providerBlock(line) ||
    /[¤§@]/.test(line)
  )
    return false
  return /\b(?:returning|sending back|transferring back|routing back) (?:the |your )?(?:money|funds|payment|¤)(?: of ¤)? (?:back )?to (?:the |your |my )?(?:original|initial|same|source) (?:payment method|(?:credit |debit )?card|bank account|wallet|account)\b/.test(
    redact(line),
  )
}

// Require both an incoming event and its direction. Recognize the destination
// in subject and object positions, including statements and balance changes.
function arrived(clause: string) {
  const s = clause.replace(owner, '@').replace(/\b(?:reimbursement|payout)\b/g, 'refund')
  if (!/\brefund\b/.test(s)) return false
  const incoming =
    /\b(?:put|placed|made it|paid|brought|got|added|restored|returned|moved)\b.{0,60}\bback (?:to|into|in|on) @/.test(
      s,
    ) ||
    /\b(?:applied|added|credited|deposited|posted|returned|paid|booked) (?:[a-z]+ |¤ ){0,4}refund (?:[a-z]+ |¤ ){0,6}(?:to|into|on) @/.test(
      s,
    ) ||
    /\b(?:refund|credit) (?:of ¤ )?(?:for (?:[a-z]+ ){1,5})?(?:is |was |has been )(?:now |back )?(?:in|on) @/.test(
      s,
    ) ||
    /\b(?:appears|shown|listed|recorded|booked|posted|shows up) as (?:a |an )?(?:settled |posted |completed )?credit (?:in|on) @/.test(
      s,
    ) ||
    /\b(?:cleared|settled|posted|credited|deposited)\b.{0,50}\b(?:available to spend|spendable)\b/.test(
      s,
    ) ||
    /\b(?:wallet|account) deposit (?:is |was )?confirmed\b/.test(s) ||
    /\brefund for (?:[a-z]+ ){0,3}(?:purchase|order|invoice|sale) (?:is )?(?:now |back )?in @/.test(s) ||
    /\b(?:posted|credited|booked|deposited|added|paid|returned|landed|arrived|reflected|cleared|settled|appeared|received|available|visible|spendable) (?:back |now )?(?:to|in|into|on|at) @/.test(
      s,
    ) ||
    /\b(?:reached|hit|credited|funded) @/.test(s) ||
    /\brefund (?:is |was |has been )?(?:now |back )?(?:in|on) @/.test(s) ||
    /@ (?:has |was |is |has been )?(?:now |just |already )?(?:credited|received|shows|reflects|includes|holds|lists|contains|displays|funded|rose|increased|went up)\b/.test(
      s,
    ) ||
    /\b(?:i|you|buyer|shopper|beneficiary|customer|recipient|purchaser) (?:have |has )?(?:just |now |already )?(?:received|got|collected) (?:[a-z]+ |¤ ){0,4}(?:refund|back)\b/.test(
      s,
    ) ||
    /\b(?:received|collected) by (?:the )?(?:buyer|customer|recipient|shopper|beneficiary|purchaser)\b/.test(
      s,
    ) ||
    /\brefund (?:is |was )?(?:now )?(?:available to spend|spendable)\b/.test(s) ||
    /\b(?:your|my) (?:bank|issuer|card issuer) (?:has |just )?(?:posted|credited|deposited) (?:[a-z]+ |¤ ){0,3}refund\b/.test(
      s,
    )
  return (
    incoming &&
    !/\b(?:charged|debited|chargeback|deducted|promotional|outgoing|purchase|order|invoice|sale)\b/.test(
      s.replace(
        /\b(?:invoice refund|refund for (?:the |your |my )?(?:[a-z]+ ){0,2}(?:purchase|order|invoice|sale))\b/g,
        'refund',
      ),
    )
  )
}

// Dates and statements of an observed change are different from forecasts.
function observed(line: string) {
  return line
    .replace(/\b(?:i|you) can see\b/g, 'see')
    .replace(/\b(?:we|i|bank|issuer) can confirm (?:that )?/g, '')
    .replace(/\byou can (?:spend|use|withdraw) (?:it|the funds|the money|this credit)\b/g, 'spendable')
    .replace(
      /\bfor (?:an? |the |your |my )?cancell?ed (?!refund|payout|reimbursement|credit|transfer|payment)[a-z]+\b/g,
      'for services',
    )
    .replace(
      /\b(?:that |which )?(?:was |had been |formerly |previously |initially )pending\b(?=.{0,60}\bnow (?:posted|settled|received|credited|available|arrived|landed|reached)\b)/g,
      'previously delayed',
    )
    .replace(
      /\bafter (?:a |the |our |their )?(?:second|third|last|final|another|subsequent) attempt, /g,
      '',
    )
    .replace(
      /\bafter (?:the |an? )?(?:prior|first|earlier|previous|original) (?:attempt|transfer|payment) failed\b/g,
      'after a retry',
    )
    .replace(
      /\b(?:when|after) (?:the |my |your )?(?:[a-z]+ ){0,2}refund (?:came in|arrived|posted|landed)\b/g,
      'refund arrived',
    )
    .replace(/\b(?:on \d{1,2} may|on may \d{1,2})\b/g, '')
}

function normalize(raw: string) {
  return raw.normalize('NFKC').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim()
}

// This only validates textual context. Nothing here changes how a claim's
// amount is extracted or how an asset is matched to a Stellar payment.
function ambiguousAmount(line: string) {
  const masked = redact(line)
  if (/[-−]\s*¤|\(¤\)|¤[.,]\d|\d[.,]¤|¤.*¤/.test(masked)) return true
  if (line.match(nativeAmount)?.some((amount) => !/[1-9]/.test(amount))) return true
  if (!externalCurrency.test(line)) return false
  const amounts = line.match(externalAmount) ?? []
  return (
    amounts.length !== 1 ||
    !/[1-9]/.test(amounts[0]) ||
    /\b(?:xlm|usdc|stellar|testnet)\b/.test(line) ||
    (/\b(?:my|i)\b/.test(line) && /\b(?:your|you)\b/.test(line))
  )
}

// A printed purchase state can be true even when no refund exists.
export function paidPurchase(line: string) {
  return (
    !subject.test(line) &&
    /\b(?:order|invoice|purchase|sale|original payment|charge|bill|booking) (?:#\w+ )?(?:status )?(?:was |is |has been )?(?:paid|posted|settled|charged|completed)\b|\bpaid (?:the |your |my |an )?(?:order|invoice|bill|purchase)\b/.test(
      line,
    )
  )
}

// An unrelated transfer can appear alongside a purchase history. Avoid
// assigning a refund status from the counterparty and a token quantity.
function unrelatedTransfer(line: string) {
  if (
    /\b(?:payroll|salary|wages|tip|gift|donation|allowance|commission|cash ?back|reward|bonus|dividend|interest payment|rent|loan|remittance|peer to peer|between friends|from (?:a |your |my )?(?:friend|relative|coworker|colleague|parent|roommate))\b/.test(
      line,
    )
  )
    return true
  if (/\b(?:you|me|us) back for (?!a refund|the return|the purchase|the order)/.test(line)) return true
  if (
    /\b(?:back|returned|returns?|request|claim|review|approval|permission|consent|authori[sz]ation|deposit|repaid|repayment|reimburse|repay|repaying)\b/.test(
      line,
    )
  )
    return false
  return /\b(?:sent|transferred|paid|gave|wired) (?:you|me|us)\b|\b(?:friend|colleague|roommate|relative|parent|partner|sister|brother|neighbor|neighbour) (?:has |just )?(?:sent|paid|transferred|gave)\b|\b(?:sent|paid|received|transferred)\b.{0,60}\bfor (?!refund|return|payout|reimbursement)/.test(
    line,
  )
}

// A debit or an outbound spend is not evidence of an incoming refund.
// "Back to us" also lacks a buyer identity, even on an earlier paid event.
function outgoing(line: string) {
  return /\b(?:spent|spending|purchase made|outgoing (?:payment|transfer)|you (?:were |have been )?charged|paid by you|back (?:to|into) (?:us|our (?:bank|company|business|merchant|settlement|store|account|wallet)))\b/.test(
    line,
  )
}

// Apply the same veto to the compact-claim fallback and the raw classifier.
// One administrative or unrelated purchase event cannot supply a credit.
export function disputedCredit(raw: string) {
  const line = observed(normalize(raw))
  if (outgoing(line)) return true
  if (!subject.test(line))
    return (
      paidPurchase(line) || unrelatedTransfer(line) || sellerDirection.test(line) || returningMoney(line)
    )
  return (
    inquiry.test(line) ||
    unreliable.test(line) ||
    debit.test(line) ||
    inFlight.test(line) ||
    negated.test(line) ||
    speculative.test(line) ||
    sellerDirection.test(line) ||
    failure.test(line) ||
    reversal.test(line) ||
    purchaseAction.test(line) ||
    paperwork.test(line) ||
    /\b(?:your|my) [a-z]+[’']s (?:bank |credit |debit )?(?:card|wallet|balance|account)\b/i.test(raw) ||
    ambiguousAmount(line)
  )
}

function readClause(clause: string): ExternalStage | undefined {
  if (!subject.test(clause) || refundControls(clause)) return
  // Denial of capability ("couldn't issue") is different from denial of
  // arrival ("hasn't arrived"). Only the first establishes a failure.
  const fact = clause.replace(
    /\b(?:couldnt|could not|unable to|cannot|cant|did not|didnt) (?:be )?(?:accept|complete|process|deliver|send|sent|issue|credit|settle|refund|pay|post|go through|reach|succeed)\w*\b/g,
    'failed',
  )
  if (
    /\b(?:wont|will not|refuse[sd]? to) (?:be )?(?:issue|issuing|grant|approve|authori[sz]e|provide|make|give)\b/.test(
      fact,
    ) &&
    !/\b(?:until|yet|unless|before|still|processing|pending|later|tomorrow|today|approved|may|might)\b/.test(
      fact,
    )
  )
    return 'Failed'
  if (
    /\b(?:processing|payment|refund|transaction|transfer) (?:stopped|ended|terminated) (?:in|with) (?:an )?error\b/.test(
      fact,
    ) &&
    /\b(?:never|not) (?:issued|sent|completed)\b/.test(fact)
  )
    return 'Failed'
  if (
    /\b(?:no longer|removed from|taken out of)\b/.test(fact) &&
    /\b(?:reversed|clawed back|revoked)\b/.test(fact) &&
    !/\b(?:not|never|if|might|may|no longer reversed)\b/.test(fact)
  )
    return 'Reversed'
  if (negated.test(fact) || speculative.test(fact)) return
  if (
    /\b(?:purchase|order|sale|original payment|charge|delivery|invoice) (?:has been |was |is )?(?:paid|posted|approved|declined|failed|reversed|cancell?ed)\b/.test(
      fact,
    )
  )
    return
  const declined =
    failure.test(fact) ||
    /\b(?:upheld|confirmed|maintained) (?:the )?(?:denial|rejection|refusal|decline)\b/.test(fact)
  const approved = decision.test(fact)
  if (
    reversal.test(fact) ||
    /\b(?:took|pulled|removed|deducted)\b.{0,40}\b(?:from|out of) (?:your|my|the buyers)\b/.test(fact)
  ) {
    if (
      /\b(?:reversal (?:requested|pending|failed)|(?:posted|credited) .{0,40}then reversed|reversal request|request(?:ed)? (?:a |the )?reversal)\b/.test(
        fact,
      )
    )
      return 'Unclear'
    return !declined || /\bbounced back\b/.test(fact) ? 'Reversed' : 'Unclear'
  }
  if (declined) {
    if (
      (approved &&
        !/\b(?:earlier|previous|prior|originally|initially|even though|despite)\b/.test(fact)) ||
      /\b(?:sent|paid|credited|posted|settled|completed|received|deposited)\b/.test(fact)
    )
      return 'Unclear'
    return 'Failed'
  }
  if (approved) {
    if (
      handoff.test(fact) &&
      !administrative.test(fact) &&
      !credit.test(fact) &&
      /\b(?:now|today|just|then|subsequently|later|yesterday)\b/.test(fact)
    )
      return 'Initiated'
    if (
      /\b(?:sent|posted|credited|received|paid|deposited|issued|dispatched|completed|cancell?ed)\b/.test(
        fact,
      ) &&
      !/\b(?:approval|consent|permission|sign off|review)\b/.test(fact)
    )
      return
    return 'Approved'
  }
  if (
    (transit.test(fact) || inFlight.test(fact) || handoff.test(fact)) &&
    !/\b(?:request|appeal|case|application|claim|for approval|awaiting approval|approval pending|consent|permission|to process)\b/.test(
      fact,
    )
  ) {
    if (
      /\b(?:received|paid|posted|credited|settled|complete|completed|deposited|reached|arrived|delivered|refunded)\b/.test(
        fact,
      )
    )
      return
    if (/\bsent\b/.test(fact) && /\bpending\b/.test(fact)) return 'Unclear'
    if (
      /\b(?:receipt|notice|message|instructions|email|reference|details|statement|reminder|confirmation|paperwork|form|copy|link|letter|documents?)\b/.test(
        fact,
      ) &&
      !/\b(?:awaiting confirmation|reference available|pending (?:credit|deposit|refund))\b/.test(fact)
    )
      return
    if (/\b(?:buyer|customer|shopper|purchaser|i|you) (?:have |has )?sent\b/.test(fact)) return
    return 'Initiated'
  }
  if (!/\b(?:applied for|filed for|asked for|requested)\b/.test(fact) && arrived(fact)) return 'Paid'
}

// Resolve a refund update locally. A dated forecast or instruction in a
// different sentence need not invalidate an already reported non-credit stage.
// Undefined leaves other wording (including model-only suggestions) untouched.
export function refundEvent(raw: string): ExternalStage | undefined {
  if (raw.length > 500 || /[\r\n¤§@]/.test(raw)) return
  const normalized = normalize(raw)
  if (returningMoney(normalized) && !/\b(?:xlm|usdc|stellar)\b/.test(normalized)) return 'Initiated'
  if (!subject.test(normalized)) return unrelatedTransfer(normalized) ? 'Unclear' : undefined
  if (
    inquiry.test(normalized) ||
    /\b(?:whether|if|unless|either|or|hypothetical|example|preview|allegedly|unverified|supposedly|apparently|unconfirmed|reportedly|unsure)\b/.test(
      normalized,
    )
  )
    return 'Unclear'
  const line = redact(observed(normalized)).replace(/[-–—_]+/g, ' ')
  if (
    /\b(?:claim|application|request|case)\b/.test(line) &&
    /\b(?:under review|awaiting (?:a )?decision|still pending)\b/.test(line) &&
    /\b(?:disputes?|appeal|undecided|investigation|eligibility)\b/.test(line)
  )
    return 'Unclear'
  if (
    /\b(?:refund|reimbursement) (?:fee|fees|cost|charge|estimate|calculator|eligibility|terms|policy|options|limit|reference|tracker)\b/.test(
      line,
    )
  )
    return
  if (
    /\b(?:case|claim|request) (?:was |is )?(?:opened|logged|filed|submitted|received|pending|awaiting)\b/.test(
      line,
    ) &&
    /\b(?:decision|awaiting approval|undecided|no decision|refund requested)\b/.test(line) &&
    !decision.test(line)
  )
    return 'Unclear'
  const events = new Set<ExternalStage>()
  const clauses = line.split(
    /(?:[.!;]\s+|,? (?:but|however|although) |,? and (?=(?:(?:it|we|they|your bank|the payment|the funds|the transfer) )?(?:will|should|may|might|hasnt|havent|has not|have not|isnt|wont) )| (?=until )|, (?=(?:please |check |contact |allow |once |awaiting |with (?:payment|release|disbursement) scheduled))| (?=(?:tomorrow|next week)[.! ]*$))/,
  )
  // Retain the legacy compact Stellar parser for a directly named customer
  // with a token amount. A wallet address or dispatch alone is insufficient.
  const direct = /\bsent (?:the )?(?:buyer|customer|purchaser|shopper|recipient)\b/.test(line)
  if (
    direct &&
    clauses.length === 1 &&
    normalized.match(nativeAmount)?.length === 1 &&
    !/\b(?:tracking|arrival|posting|confirmation|delivery|network|settlement|awaiting|processing|pending|delay)\b/.test(
      line,
    )
  )
    return
  for (const clause of clauses) {
    const stage = readClause(clause)
    if (stage) events.add(stage)
  }
  // A second sentence may corroborate a refund posting. Require a statement
  // of receipt in both sentences, with an owned destination in one of them.
  if (!events.size && clauses.length === 2 && !failure.test(line) && !reversal.test(line)) {
    const [first, second] = clauses.map((s) => s.replace(owner, '@'))
    if (
      /\brefund (?:was |has been )?(?:received|credited|posted|deposited)\b/.test(first) &&
      /^@ (?:has been |was |is |has )?(?:now |just )?(?:credited|received|funded)\b/.test(second)
    )
      events.add('Paid')
  }
  if (!events.size) return
  if (
    events.has('Failed') &&
    events.has('Approved') &&
    /\b(?:earlier|previously|initially|originally|later|subsequently)\b/.test(line)
  )
    events.delete('Approved')
  if (/\bsent\b/.test(line) && /\bpending\b/.test(line) && /\b(?:both|but|also|either|or)\b/.test(line))
    return 'Unclear'
  if (
    events.size > 1 ||
    (/\b(?:approved|accepted|authorized)\b.*\b(?:denied|failed|declined|refused|rejected)\b/.test(
      line,
    ) &&
      !events.has('Failed'))
  )
    return 'Unclear'
  const [stage] = events
  if (stage === 'Paid') {
    if (
      disputedCredit(raw) ||
      refundControls(line) ||
      providerBlock(raw) ||
      administrative.test(line) ||
      /\b(?:approved|accepted|granted|cancell?ed|review|fees?|but|to check|in progress)\b/.test(line)
    )
      return 'Unclear'
  } else if (clauses.some(refundControls)) return 'Unclear'
  if (stage !== 'Reversed' && /\bretracted\b/.test(line)) return 'Unclear'
  if (stage !== 'Reversed' && reversal.test(line)) return 'Unclear'
  if (stage !== 'Failed' && /\b(?:denied|failed|declined|refused|rejected)\b/.test(line))
    return 'Unclear'
  if (
    stage !== 'Paid' &&
    stage !== 'Reversed' &&
    credit.test(line) &&
    !/\b(?:no|not|yet|unable|cant|couldnt|hasnt|havent|without|never|nothing|cannot)\b/.test(line)
  )
    return
  return stage
}
