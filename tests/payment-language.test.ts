import { it, expect } from 'vitest'
import { parse } from '../src/scan/claims'
import { reviewText } from '../src/scan/status-model'
import { activityDetails, activityLine } from '../src/scan/activity'
import { receiptContext } from '../src/scan/receipt-context'

it.each([
  ['Seller sign-off received for the 60 XLM return credit.', 'Approved'],
  ['Permission obtained for a refund of USDC 40.', 'Approved'],
  ['My 2.99 XLM refund request is open with the seller.', 'Initiated'],
  ['You submitted a request for 15 USDC back.', 'Initiated'],
  ['A refund credit of 8 USDC was removed from my account.', 'Reversed'],
  ['We have credited 8.99 USDC to your wallet.', 'Paid'],
  ['The refund of 7 XLM has reached your account.', 'Paid'],
  ['The customer received their 12.75 USDC back.', 'Paid'],
  ['The refund claim for USDC 7 was ruled ineligible.', 'Failed'],
  ['The 28 XLM credit could not be delivered.', 'Failed'],
])('reads the direction of %s', (line, expected) => {
  expect(parse(line).status).toBe(expected)
  expect(reviewText(line)).not.toBe('Paid')
})
it.each([
  'No permission received to issue 6 XLM',
  'Refund sign-off received for 2 USDC',
  'Your 5 USDC refund may be in your wallet.',
  'Your balance is now 80 XLM',
  'Can the customer get their 4 XLM back?',
  'The funds have not reached your wallet. 15 USDC',
  'We may return 25 XLM to your account',
  'The store is reviewing your claim for 0.9 XLM',
  'I requested 8 USDC back',
  'Your 6 XLM balance went up after an offer',
])('does not infer a payment from %s', (line) => {
  expect(parse(line).status).not.toBe('Paid')
  expect(reviewText(line)).not.toBe('Paid')
})
const context = 'Host fee\nPaid by the collective on Tuesday\nReceived by the host on Wednesday'
it('recognizes a clipped list independently of the paid order header', () => {
  const text = 'Refund of contribution\nReceived by the buyer on Monday\n' + context
  expect(receiptContext(text)).toMatchObject({
    history: 'Refund entry',
    activity: { cropped: true, movements: 3, paired: 1 },
  })
  expect(receiptContext('Contribution #12\nPaid with card\n' + text).activity?.cropped).toBe(false)
  expect(receiptContext(context).history).toBe('No refund visible')
  expect(activityLine('Refund of a ticket')).toBe('Refund or dispute wording')
  expect(activityLine('Received by buyer')).toBe('Payment direction')
  expect(activityLine('Host fee')).toBe('Fee')
})
it('does not transfer a heading across rows, fees, currencies or screenshots', () => {
  expect(activityDetails('Refund of contribution\n' + context, true)?.history).toBe('Review')
  expect(
    activityDetails('Refund of application\nPending\nPaid by customer\n' + context, true)?.history,
  ).toBe('Review')
  expect(activityDetails('Receipt\nPaid by donor', false)).toBeUndefined()
  expect(
    activityDetails('Refund of 1 XLM\nReceived by the buyer on Monday\n' + context, true),
  ).toBeUndefined()
  expect(activityDetails('Credit card statement\nRefund of contribution', true)).toBeUndefined()
  expect(activityDetails('Refund of product\nPaid by store', true)).toBeUndefined()
  expect(activityDetails('Received by donor\nPaid by store', false)).toBeUndefined()
})

it('retains earlier matched rows when a screenshot ends at the next caption', () => {
  const first = 'Refund of the original payment\nPaid by the seller on Monday\n'
  expect(activityDetails(first + context + '\nRefund of another payment', true)).toMatchObject({
    history: 'Refund entry',
    paired: 1,
    trailingCaption: true,
  })
  expect(activityDetails(context + '\nRefund of another payment', true)).toMatchObject({
    history: 'Review',
    paired: 0,
    trailingCaption: true,
  })
})
it('keeps negative qualifiers and unpaired middle rows under review', () => {
  const first = 'Refund of the original payment\nPaid by the seller on Monday\n'
  expect(activityDetails(first + context + '\nRefund of another payment failed', true)?.history).toBe(
    'Review',
  )
  expect(activityDetails(first + 'Refund of the second payment\n' + context, true)?.history).toBe(
    'Review',
  )
})
