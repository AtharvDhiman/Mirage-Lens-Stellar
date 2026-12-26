// Normalize a single printed monetary span to a marker for grammar checks.
// Keep numbers, order references and account text untouched in the claim.
export function movementWording(line: string) {
  if (line.includes('¤') || line.length > 500) return
  const sentence = line
    .replace(/\b(?:\d+(?:\.\d{1,7})? (?:xlm|usdc)|(?:xlm|usdc) \d+(?:\.\d{1,7})?)\b/g, '¤')
    .trim()
    .replace(/[.! ]+$/, '')
  if (
    sentence.split('¤').length !== 2 ||
    /\?|\b(?:if|when|once|should|must|could be|yet|not yet|will|never|might|may|supposed|expected|before|after|unless|pending|unconfirmed|estimated|or|either|wish|hope|possibly|awaiting|not sure|cannot confirm)\b/.test(
      sentence,
    )
  )
    return
  // In request clauses the amount can sit before or after the case noun.
  const request = sentence
    .replace(/(?:\b(?:for|of) )?¤/, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  const intent =
    /\b(?:refund|reimbursement|claim|payout|return credit|money back|returning|credit)\b/.test(sentence)
  if (
    intent &&
    /^(?:we|they|the (?:store|seller|merchant|vendor)) (?:tried|attempted) to (?:refund|reimburse|credit|pay|send) .*without success$/.test(
      sentence,
    )
  )
    return 'Failed' as const
  if (
    intent &&
    /\b(?:could not|couldnt|cannot|cant|unable to) be (?:completed|delivered|posted|processed|credited|settled|paid|sent|issued)$/.test(
      sentence,
    ) &&
    !/\b(?:approved|successful|confirmed|accepted|partially)\b/.test(sentence)
  )
    return 'Failed' as const
  if (
    /\b(?:not|no longer|dont|without|wasnt|isnt|hasnt|havent|wont|didnt|instead|but|failed|declined|cancelled|canceled|maybe|promise|attempted|planned|rejected|refused)\b/.test(
      sentence,
    )
  )
    return
  if (
    intent &&
    /\b(?:claim|request|application) (?:was |is |has been )?(?:deemed |ruled |found )?ineligible$/.test(
      request,
    )
  )
    return 'Failed' as const
  if (
    /^(?:the )?(?:store|seller|merchant|vendor) (?:has )?said no to (?:returning|refunding|reimbursing) ¤$/.test(
      sentence,
    )
  )
    return 'Failed' as const
  if (
    intent &&
    /\b(?:sign off|permission|authorization|authorisation|approval) (?:was |has been )?(?:received|obtained|granted|given)\b/.test(
      sentence,
    )
  ) {
    if (/\b(?:released|paid|posted|sent|credited|deposited|refunded)\b/.test(sentence))
      return 'Unclear' as const
    return 'Approved' as const
  }
  if (
    intent &&
    /\b(?:deducted|debited|reclaimed|withdrawn) to (?:undo|reverse|cancel) (?:a |the |your )?(?:prior |previous |earlier )?(?:credit|payment|refund|reimbursement)$/.test(
      sentence,
    )
  )
    return 'Reversed' as const
  if (
    /\b(?:credit|payout|reimbursement|refund) (?:of )?¤ (?:was |has been )?(?:withdrawn|removed|deducted|taken) from (?:your|my|the buyers) (?:account|balance|wallet)$/.test(
      sentence,
    )
  )
    return 'Reversed' as const
  if (
    /^(?:i|you|we|(?:the )?(?:customer|buyer)) (?:have |has |just )?(?:asked|applied) for (?:my |their |your |our )?¤ back$/.test(
      sentence,
    ) ||
    /^(?:the )?(?:merchant|store|seller|vendor) is preparing to (?:send back|return|refund|reimburse) ¤$/.test(
      sentence,
    ) ||
    /^(?:a |the |your |my )?(?:refund )?(?:claim|request|case) (?:is |remains )?open(?: with (?:our |the )?(?:merchant|store|seller|vendor))?$/.test(
      request,
    )
  )
    return 'Initiated' as const

  if (
    /^(?:(?:your|the|my) )?(?:¤ (?:refund|payment|credit|payout|transfer)|(?:refund|payment|credit|payout|transfer) (?:of |for )?¤) (?:still )?awaits (?:confirmation|processing|settlement|review|approval)$/.test(
      sentence,
    ) ||
    /^(?:your |my |the )?¤ (?:is )?due back (?:shortly|soon|today|tomorrow|within \d+ days)$/.test(
      sentence,
    ) ||
    /^(?:were|we are|the seller is|the merchant is) (?:reviewing|processing|handling) (?:your |the |a )?(?:request|application|claim) to (?:return|refund|recover) ¤$/.test(
      sentence,
    )
  )
    return 'Initiated' as const

  // Sender confirmation alone does not describe receipt by a customer.
  if (
    /^(?:(?:the |your )?(?:merchant|seller|store|vendor|retailer)|we|they) (?:has |have )?(?:sent|dispatched|forwarded) (?:(?:your|my|the|a) )?(?:refund|reimbursement|payout)$/.test(
      request,
    ) ||
    /^(?:you|i|the buyer|the customer) (?:have |has )?(?:asked|applied) for (?:a |the |your |my )?(?:refund|reimbursement)$/.test(
      request,
    )
  )
    return 'Initiated' as const
  if (
    /^(?:your |my |the )?(?:refund|reimbursement) (?:appeal|application|claim) (?:was |has been |is )?successful$/.test(
      request,
    )
  )
    return 'Approved' as const

  if (
    intent &&
    !/\b(?:sent|received|paid|posted|approved|successful|complete|reversed|cancelled|canceled|revoked|credited|settled|declined|denied)\b/.test(
      request,
    )
  ) {
    if (
      /\b(?:refund|reimbursement|payout)\b.*\b(?:got the green light|got final approval)$|\bagrees? to (?:a |the )?(?:refund|reimbursement)\b/.test(
        request,
      )
    )
      return 'Approved' as const
    if (
      /\b(?:refund|reimbursement|payout)\b.*\b(?:headed to|heading to|request (?:is |remains )?open)\b/.test(
        request,
      )
    )
      return 'Initiated' as const
  }

  // A balance in isolation or an authorization cannot stand for a deposit.
  // Require the entire line to describe a completed incoming movement.
  const compact = sentence
    .replace(
      /\b(?:my|your|the buyers|the customers) (?:available )?(?:balance|wallet|account|funds)\b/g,
      'recipient',
    )
    .replace(
      /\b(?:a |an |the |your |my )?(?:refund|reimbursement|payout|credit|refund credit)\b/g,
      'credit',
    )
  if (
    /^credit (?:deposit )?(?:of )?¤ (?:has |is |was )?(?:now )?(?:cleared|available|settled) in recipient$/.test(
      compact,
    ) ||
    /^recipient (?:went up|increased|rose) by ¤ (?:from|for|due to) credit$/.test(compact) ||
    /^(?:we|the merchant|the seller) (?:have |has )?credited recipient with (?:credit (?:of )?¤|(?:a |the )?¤ credit)$/.test(
      compact,
    )
  )
    return 'Paid' as const
  // Recognize explicit balance changes and destination clauses even if
  // the statement puts the amount before the noun or names a wallet type.
  const arrival = compact
    .replace(/\b(?:my|your) (?:travel|personal|main|original|primary) wallet\b/g, 'recipient')
    .replace(/\brecipient balance\b/g, 'recipient')
    .replace(/\b(?:just |now )(?=hit |arrived |reached |landed )/g, '')
    .replace(/\b(?:travel|flight|ticket|store|fare|hotel|order|item) credit\b/g, 'credit')
  if (
    [
      /^(?:a |the |your |my )?¤ credit (?:has |is |was )?(?:hit |reached |landed in |spendable in |available in |back in )recipient$/,
      /^recipient (?:now )?(?:shows|includes|reflects) (?:(?:a |the )?(?:new )?)?(?:¤ credit|credit (?:credit )?(?:of )?¤)$/,
      /^credit (?:deposit )?(?:of )?¤ (?:was |has been )?confirmed in recipient$/,
      /^(?:we|the merchant|the store|the seller) (?:have |has )?(?:put|returned|credited|added) (?:your |the |a )?¤ credit (?:back )?(?:in|to|into) recipient$/,
      /^(?:you|i) (?:got|received) (?:a |the )?¤ credit in recipient$/,
      /^(?:your |my )?credit(?: added ¤|[:·] ¤ added) (?:back )?to recipient$/,
      /^(?:recipient|wallet|account) (?:was |has been )?funded with (?:your |my )?¤ credit$/,
      /^(?:we |they |the (?:merchant|store|seller) )?returned ¤ to recipient as credit$/,
    ].some((pattern) => pattern.test(arrival))
  )
    return 'Paid' as const
  // Require a completed financial event and a single amount. Exclude any
  // trailing qualifier such as “for review” or an account owner's plans.
  if (
    /^(?:the |your |my )?(?:¤ (?:credit|deposit|wallet deposit|payment|transfer)|(?:credit|deposit|wallet deposit|payment|transfer) (?:of |for )?¤) (?:has |is |was )?(?:cleared|complete|successful)$/.test(
      compact,
    ) ||
    /^(?:the |your |my )?(?:credit|deposit|wallet deposit|payment|transfer) (?:is |was )?(?:complete|successful|cleared)(?:[.:,] | )¤$/.test(
      compact,
    ) ||
    /^(?:the |your |my )?¤ (?:credit|return|deposit) is (?:now )?in recipient$/.test(compact) ||
    /^(?:credit (?:of )?)?¤ (?:was |has been )?added (?:back )?to recipient$/.test(compact)
  )
    return 'Paid' as const
  if (
    [
      /^(?:we|the seller|the store|the merchant|the vendor|weve) (?:have |has )?(?:credited|returned|refunded|deposited) ¤ (?:to|into) recipient$/,
      /^(?:(?:the|all|your) |credit (?:of )?)?¤ (?:has |was |is )?(?:now |successfully )?(?:back |cleared |arrived (?:safely )?|landed |credited |deposited |posted )?(?:in|into|to) recipient$/,
      /^credit (?:has )?(?:came through|come through|arrived|settled) (?:for |of )?¤$/,
      /^credit (?:complete|completed|settled|successful)[.,] recipient (?:rose|increased|went up) by ¤$/,
    ].some((regex) => regex.test(compact)) &&
    /\b(?:credited|returned|refunded|deposited|back|cleared|arrived|landed|posted|came through|come through|settled|increased|rose|went up)\b|^credit (?:of )?¤ is now in recipient$/.test(
      compact,
    )
  )
    return 'Paid' as const
}
