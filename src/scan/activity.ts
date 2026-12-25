// Read the transaction list separately from the payment method and order header.
export function contributionHistory(text: string, refundClue: boolean) {
  const lines = text
    .toLowerCase()
    .slice(0, 100000)
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const body = lines.join(' ')
  const direction = /\b(?:paid|received) by\b/
  if (
    !/\bcontribution\b/.test(body) ||
    !direction.test(body) ||
    (!/\bpaid with\b/.test(body) && !/\bfrom\b/.test(body))
  )
    return
  let marked = false
  for (const [i, line] of lines.entries()) {
    if (!/^[^a-z0-9]{0,3}refund of\b/.test(line)) continue
    if (
      /\b(?:not|never|will|can|may|should|policy|terms|conditions|eligible|pending|awaiting|requested|denied|declined|fee|fees|tax|failed|reversed|rejected|voided|dispute|cancelled|canceled)\b|\?/.test(
        line,
      )
    )
      continue
    if (direction.test(lines.slice(i + 1, i + 4).join(' '))) marked = true
  }
  if (marked && refundClue) return 'Refund entry' as const
  if (refundClue || /\b(?:refund|dispute|reversal|chargeback)\b/.test(body)) return 'Review' as const
  return 'No refund visible' as const
}
