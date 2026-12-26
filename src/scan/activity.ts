// Read each screenshot independently. A transaction-list crop may start below
// the order header. Require a list structure before interpreting payment roles.
const direction = /\b(?:paid|received) by\b/
const fee = /\b(?:payment processor|payment processing|host|platform) fees?\b/
const caption = /^[^a-z0-9]{0,3}refund of\b/
const blocker =
  /\b(?:not|never|will|can|may|should|policy|terms|conditions|eligible|pending|awaiting|requested|denied|declined|fee|fees|tax|failed|reversed|rejected|voided|dispute|cancelled|canceled|estimated|expected|proposed|possible|if|unless|unconfirmed|delayed|processing|initiated|scheduled|disputed)\b|\?/
const uncertainty = /\b(?:refund(?:ed|s)?|disput(?:e|ed)|reversal|chargeback)\b/

export function activityLine(raw: string) {
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  if (fee.test(text)) return 'Fee'
  if (uncertainty.test(text)) return 'Refund or dispute wording'
  if (direction.test(text)) return 'Payment direction'
  if (/^(?:cancell?ed|paid|paid with|payment method|processing|pending)\b/.test(text))
    return 'Order or method'
}

export function activityDetails(text: string, refundClue: boolean) {
  if (text.length > 100000) return
  const lines = text
    .toLowerCase()
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const body = lines.join(' ')
  const movements = lines.filter((l) => direction.test(l)).length
  if (!movements) return
  const heading = /\bcontribution\b/.test(body) && (/\bpaid with\b/.test(body) || /\bfrom\b/.test(body))
  if (!heading) {
    // A single "paid by" is common on sales receipts. Require multiple
    // distinct lines plus fee vocabulary, a refund row or repeated dated roles.
    const dated = lines.filter((l) => direction.test(l) && /\bon\b/.test(l)).length
    if (movements < 2 || (!fee.test(body) && !lines.some((l) => caption.test(l)) && dated < 2)) return
    if (/\b(?:xlm|usdc|stellar|invoice|sub ?total|cash change)\b/.test(body)) return
  }
  let paired = 0
  let unclear = false
  let trailingCaption = false
  for (const [i, line] of lines.entries()) {
    if (!caption.test(line)) continue
    if (blocker.test(line)) {
      unclear = true
      continue
    }
    // A scroll capture can end just after the next caption. Keep earlier
    // complete rows, but never assign a payment role to the truncated row.
    if (i === lines.length - 1) {
      trailingCaption = true
      continue
    }
    let linked = false
    for (const nearby of lines.slice(i + 1, i + 4)) {
      // A caption must own the nearby role. Never borrow one from the
      // next refund, a processing charge or a failed / hypothetical row.
      if (
        blocker.test(nearby) ||
        uncertainty.test(nearby) ||
        fee.test(nearby) ||
        /\b(?:financial contribution to|payment method|paid with)\b/.test(nearby)
      )
        break
      if (direction.test(nearby)) {
        linked = true
        break
      }
    }
    if (linked) paired++
    else unclear = true
  }
  const history =
    paired && refundClue && !unclear
      ? ('Refund entry' as const)
      : refundClue || uncertainty.test(body) || unclear
        ? ('Review' as const)
        : ('No refund visible' as const)
  return { history, cropped: !heading, movements, paired, trailingCaption }
}

export function contributionHistory(text: string, refundClue: boolean) {
  return activityDetails(text, refundClue)?.history
}
