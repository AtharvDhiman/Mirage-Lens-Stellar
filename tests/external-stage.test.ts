import { it, expect } from 'vitest'
import { parse } from '../src/scan/claims'
import { externalStage } from '../src/scan/external-stage'
import { matchPayout } from '../src/scan/payout-match'
import { reviewText } from '../src/scan/status-model'

it.each([
  ['Your $76 refund was credited to your debit card', 'Paid'],
  ['Refund posted to my bank account', 'Paid'],
  ['Your bank accepted the refund of $5', 'Approved'],
  ['Your card refund request was received', 'Initiated'],
  ['Bank refund declined due to incorrect details', 'Failed'],
  ['Your original card refund was voided', 'Reversed'],
  ['Card refund sent but failed', 'Unclear'],
  ['A refund should appear in your bank balance', 'Unclear'],
  ['Card refund posted to your account then reversed', 'Unclear'],
  ['Your bank received the refund request', 'Unclear'],
  ['Your bank credited the merchant for a refund', 'Unclear'],
  ['Refund receipt posted to your bank', 'Unclear'],
  ['Your bank refund has not been posted', 'Unclear'],
  ['Card posting delayed. Is my refund credited?', 'Unclear'],
  ['Can the refund be credited to your bank', 'Unclear'],
  ['Your bank transfer refund is expected tomorrow', 'Unclear'],
  ['A provisional refund was credited to your card', 'Unclear'],
  ['Purchase on your card posted before refund', 'Unclear'],
])('keeps the provider indication separate for %s', (text, expected) => {
  const claim = parse(text)
  expect(claim.status).toBe('Other rail')
  expect(externalStage(text)).toBe(expected)
  expect(
    matchPayout(claim, {
      asset: 'XLM',
      orderId: 'a'.repeat(64),
      buyer: 'buyer',
      returned: '25',
      payouts: [{ part: 'b'.repeat(64), hash: 'c'.repeat(64), amount: '25', ledger: 1 }],
    }),
  ).toBeUndefined()
  expect(reviewText(text)).not.toBe('Paid')
})

it.each([
  'Paid 25 XLM',
  'Refunded 25 USDC',
  'Card was credited',
  'Bank refund\nDeposit posted to your account',
  'Transfer refund approved',
  'x'.repeat(500) + 'Bank refund failed',
])('skips unsupported or multi-line input %s', (text) => expect(externalStage(text)).toBeUndefined())

it.each([
  ['The merchant sent your refund of 8 USDC', 'Initiated'],
  ['Refund sent 8 XLM', 'Initiated'],
  ['Your refund of 20 USDC has cleared in my wallet', 'Paid'],
  ['My wallet balance now reflects the 10 XLM refund', 'Paid'],
  ['The store has sent the 4 XLM refund notice', 'Unclear'],
  ['A 16 USDC refund is not available in my wallet', 'Unclear'],
  ['The 6 USDC refund is spendable in your wallet if approved', 'Unclear'],
])('distinguishes dispatch, receipt and uncertainty in %s', (text, status) =>
  expect(parse(text).status).toBe(status),
)
