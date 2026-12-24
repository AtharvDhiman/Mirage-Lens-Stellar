import { units, type Claim, type Ledger } from './claims'

// Compare one printed reference only against already verified payouts.
// A matching amount (even a unique amount) never identifies a transfer.
export function matchPayout(claim: Claim, ledger: Ledger, conflicts: string[] = []) {
  const review = (text: string) => ({ title: 'Check the reference', text })
  const payouts = ledger.payouts ?? []
  if (!payouts.length || claim.status !== 'Paid') return
  if (conflicts.some((k) => ['order', 'address', 'hash', 'refund'].includes(k)))
    return review('The page contains conflicting references. Compare the original rows separately.')
  if (claim.order && claim.order.toLowerCase() !== ledger.orderId.toLowerCase())
    return review('The printed order does not match this investigation.')
  if (claim.address && claim.address !== ledger.buyer)
    return review('The printed recipient does not match the buyer.')
  const value = units(claim.amount)
  if (claim.asset !== ledger.asset || !value)
    return review('Check the amount and currency before comparing payouts.')
  const tx = claim.hash.toLowerCase()
  const part = claim.refund.toLowerCase()
  const id = /^[a-f0-9]{64}$/
  if (tx && !id.test(tx)) return review('The transaction hash is incomplete. Check all 64 characters.')
  if (!tx && !id.test(part)) {
    const count = payouts.filter((p) => units(p.amount) === value).length
    if (count > 1)
      return {
        title: 'Same amount, different payouts',
        text:
          count +
          ' installments have this value. Use a full transaction hash or installment ID to identify one.',
      }
    if (count === 1)
      return {
        title: 'Amount only',
        text: 'One installment has this value. Check the full transaction hash or installment ID to link it.',
      }
    const returned = ledger.returned === null ? null : units(ledger.returned)
    if (returned !== null && value > returned)
      return {
        title: 'The receipt exceeds the checked total',
        text: 'Ask the merchant for the missing transaction hash. Compare its destination with your original wallet before closing the case.',
      }
    return {
      title: 'No individual payout matches',
      text: 'This may be the total of multiple installments. Check the timeline before relying on the receipt.',
    }
  }
  const candidates = payouts.filter((p) => (!tx || p.hash === tx) && (!id.test(part) || p.part === part))
  if (candidates.length !== 1)
    return review(
      'No single checked payout matches these references. Review the payment history and ask for the original transaction.',
    )
  const p = candidates[0]
  if (units(p.amount) !== value)
    return review(
      'The referenced payout was ' +
        p.amount +
        ' ' +
        ledger.asset +
        '. The amount on this line differs.',
    )
  if (!claim.address || !claim.order)
    return review(
      'The reference and amount correspond to a checked payout. Confirm the recipient and order independently.',
    )
  return {
    title: 'Payout reference matches',
    text:
      'Ledger ' +
      p.ledger +
      ' · ' +
      p.amount +
      ' ' +
      ledger.asset +
      '. The reference, amount, recipient and order match an existing payout. This adds no money and cannot authenticate the image.',
  }
}
