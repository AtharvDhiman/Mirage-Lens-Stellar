import { references, units, type Claim, type Ledger, type Row } from './claims'
import type { Context } from './receipt-context'

export type TrailSheet = {
  lines: Row[]
  edits: Record<number, Claim>
  signals?: Context
}

const full = /^[a-f0-9]{64}$/i
const states = {
  exact: 'Reference agrees',
  duplicate: 'Possible duplicate',
  context: 'Status only',
  review: 'Needs review',
  conflict: 'Details differ',
  ambiguous: 'Same amount, different payouts',
  amount: 'Amount only',
  edited: 'Edited image',
}
type State = keyof typeof states
type Comparison = {
  image: number
  line: number
  state: State
  hint: string
  payout?: number
}

// Pair source images with existing rows only. No new claim, payment or settlement
// is constructed here. User corrections remain in the single-line review.
export function compareReceipts(sheets: TrailSheet[], ledger: Ledger) {
  const payouts = ledger.payouts ?? []
  const hashes = new Set(payouts.map((p) => p.hash.toLowerCase()))
  const parts = new Set(payouts.map((p) => p.part.toLowerCase()))
  const consistent =
    ledger.returned !== null &&
    ['XLM', 'USDC'].includes(ledger.asset) &&
    full.test(ledger.orderId) &&
    !!ledger.buyer &&
    hashes.size === payouts.length &&
    parts.size === payouts.length &&
    payouts.every((p) => full.test(p.hash) && full.test(p.part) && !!units(p.amount)) &&
    payouts.reduce((sum, p) => sum + (units(p.amount) ?? 0n), 0n) === units(ledger.returned)
  const linked = new Map<number, number>()
  const seen = new Map<string, number>()
  const rows = sheets.map(({ lines, edits, signals }, image): Comparison => {
    const paid = lines.filter((r) => r.claim.status === 'Paid' && r.claim.amount)
    const candidate = paid[0] ?? lines.find((r) => r.claim.status !== 'Unclear')
    const line = candidate ? lines.indexOf(candidate) : 0
    const flag = (state: State, hint: string, payout?: number) => ({ image, line, state, hint, payout })
    const duplicate = (first: number) =>
      flag(
        'duplicate',
        'Compare with image ' + (first + 1) + '. Similar text alone cannot distinguish payouts.',
      )
    const key = lines
      .map((r) => r.raw)
      .join('')
      .replace(/\s+/g, '')
      .toLowerCase()
    const prior = seen.get(key)
    if (prior !== undefined) return duplicate(prior)
    if (key) seen.set(key, image)
    if (Object.keys(edits).length)
      return flag('edited', 'Review the correction below. Edits cannot establish a match.')
    if (
      signals?.history ||
      signals?.stage ||
      signals?.badge ||
      lines.some((r) => r.claim.status === 'Other rail')
    )
      return flag(
        'context',
        'A printed status or external payment record cannot identify a Stellar payout.',
      )
    if (signals?.operation && signals.operation !== 'Installment')
      return flag('review', 'This screenshot does not show a clear installment call.')
    if (!paid.length && lines.some((r) => r.claim.status === 'Approved'))
      return flag('context', 'Approval alone moves no money. Check for a separate payout.')
    if (!paid.length) return flag('review', 'No single paid amount with a supported currency was found.')
    if (
      paid.length > 1 ||
      lines.some((r) => ['Initiated', 'Failed', 'Reversed'].includes(r.claim.status))
    )
      return flag(
        'review',
        'Multiple payments or status changes appear here. Check each entry separately.',
      )
    if (!consistent) return flag('review', 'Recheck the order before comparing receipts.')
    const { result, conflicts } = references(lines)
    if (conflicts.some((k) => k !== 'date'))
      return flag('conflict', 'This image contains conflicting references.')
    const { amount, asset } = paid[0].claim
    const value = units(amount)
    if (!value || asset !== ledger.asset)
      return flag('conflict', 'Check the positive amount and currency against this order.')
    if (result.order && result.order.toLowerCase() !== ledger.orderId.toLowerCase())
      return flag('conflict', 'The order ID is incomplete or belongs to another order.')
    if (result.address && result.address !== ledger.buyer)
      return flag('conflict', 'The recipient differs from this buyer.')
    const tx = result.hash.toLowerCase()
    const part = result.refund.toLowerCase()
    if (!tx && !part) {
      const n = payouts.filter((p) => units(p.amount) === value).length
      if (n > 1)
        return flag('ambiguous', 'Use a full transaction hash or installment ID to distinguish them.')
      if (n === 1) return flag('amount', 'Even a unique amount needs a full payout reference.')
      return flag('review', 'No individual payout has this amount. Check for a combined total.')
    }
    if ((tx && !full.test(tx)) || (part && !full.test(part)))
      return flag('review', 'Check each reference against all 64 characters of its original.')
    // The line parser extracts one value per field. A second, different full
    // reference on the same line must not be hidden by the first match.
    const ids = new Set([ledger.orderId.toLowerCase(), tx, part])
    for (const { raw } of lines) {
      const unknownId = raw.match(/\b[a-f0-9]{64}\b/gi)?.some((id) => !ids.has(id.toLowerCase()))
      const otherWallet = raw.match(/\bG[A-Z2-7]{55}\b/g)?.some((a) => a !== ledger.buyer)
      if (unknownId || otherWallet)
        return flag('conflict', 'Other references appear in this image. Compare the sources separately.')
    }
    const payout = payouts.findIndex(
      (p) => (!tx || p.hash.toLowerCase() === tx) && (!part || p.part.toLowerCase() === part),
    )
    if (payout < 0 || units(payouts[payout].amount) !== value)
      return flag('conflict', 'No checked payout agrees with both the references and amount.')
    if (!result.order || !result.address)
      return flag('review', 'Reference and amount agree. Check the missing order ID or recipient.')
    const first = linked.get(payout)
    if (first !== undefined) return duplicate(first)
    linked.set(payout, image)
    return flag(
      'exact',
      (tx ? 'Transaction hash' : 'Installment ID') + ' agrees with payout ' + (payout + 1) + '.',
      payout,
    )
  })
  return {
    rows: rows.map((r) => ({ ...r, title: states[r.state] })),
    matches: payouts.map((_, i) => linked.get(i)),
    count: linked.size,
    consistent,
  }
}

export function supportNote(comparison: ReturnType<typeof compareReceipts>) {
  // Allow only fixed vocabulary and locally assigned indices into this file.
  return [
    'Mirage Lens • Stellar Testnet',
    'Please help me check the original references for these receipts.',
    'This local comparison does not verify an image or establish settlement.',
    '',
    ...comparison.rows.map(
      ({ image, state, payout }) =>
        'Image ' +
        (image + 1) +
        ' · ' +
        states[state] +
        (payout === undefined ? '' : ' · payout ' + (payout + 1)),
    ),
    '',
    'Please confirm each transfer against the original order and buyer.',
  ].join('\n')
}
