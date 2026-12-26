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
    /(?:\bdeducted|\breclaimed|\bwithdrawn) to (?:undo|reverse|cancel) (?:a |the |your )?(?:credit|payment|refund|reimbursement)$/.test(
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

  // A balance in isolation or an authorization cannot stand for a deposit.
  // Require the entire line to describe a completed incoming movement.
  const compact = sentence
    .replace(
      /\b(?:my|your|the buyers|the customers) (?:available )?(?:balance|wallet|account)\b/g,
      'recipient',
    )
    .replace(
      /\b(?:a |an |the |your |my )?(?:refund|reimbursement|payout|credit|refund credit)\b/g,
      'credit',
    )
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
