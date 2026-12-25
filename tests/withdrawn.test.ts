import { expect, it } from 'vitest'
import { parse } from '../src/scan/claims'
import { matchPayout } from '../src/scan/payout-match'
it.each([
  'Credit received and then removed 1 USDC',
  'Refund paid and later removed 12 XLM',
  'Seller reclaimed 30 XLM',
  'The merchant pulled back a credit of 22 USDC',
  'Refund paid by mistake, 15 XLM reclaimed',
])('a subsequent withdrawal prevents a positive match on %s', (raw) => {
  const claim = parse(raw)
  expect(claim.status).toBe('Reversed')
  expect(
    matchPayout(claim, {
      asset: 'XLM',
      returned: '15',
      buyer: '',
      orderId: '',
      payouts: [{ part: '', hash: '', ledger: 1, amount: '15' }],
    }),
  ).toBeUndefined()
})
it.each([
  'Refund never reclaimed 4 XLM',
  'The payment notification was later removed 4 XLM',
  'Posted 4 XLM then removed from history',
  'Payout will be reclaimed 4 XLM',
  'Has the seller pulled back my refund of 4 XLM?',
  'Refund of 4 USDC may have landed in your wallet',
  'Refund of 4 USDC landed in your wallet or failed',
  'Refund of 4 USDC landed in your wallet tomorrow',
])('avoids a payment assertion on %s', (raw) => expect(parse(raw).status).toBe('Unclear'))
it.each([
  ['Payout of 15 USDC reached the customer’s wallet', 'Paid'],
  ['4.5 XLM returned to the buyer’s balance', 'Paid'],
  ['Refund payment of 2 USDC ended in error', 'Failed'],
  ['Claim cleared for payout 1 XLM', 'Approved'],
])('classifies %s', (raw, expected) => expect(parse(raw).status).toBe(expected))
