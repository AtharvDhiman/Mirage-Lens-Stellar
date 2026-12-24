import { it, expect, describe } from 'vitest'
import { comparison, parse } from '../src/scan/claims'
import { reviewText } from '../src/scan/status-model'
import { receiptContext, explorerCall } from '../src/scan/receipt-context'
import { manifest, measure, unique } from '../scripts/field-score'

describe('Store policies and sale context', () => {
  it.each([
    ['STRICTLY NO CASH REFUND', 'Refund policy'],
    ['Non-refundable items paid in full', 'Refund policy'],
    ['Refund policy: goods sold as is', 'Refund policy'],
    ['Change due: XLM 1', 'Cash change'],
    ['No refund received 50 USDC', 'Unclear'],
    ['Refund charged back? 50 USDC', 'Unclear'],
    ['Refund on its way 25 XLM', 'Initiated'],
    ['Unable to settle 5 USDC', 'Failed'],
    ['Refund request not approved 5 XLM', 'Failed'],
    ['Refund not approved yet 20 USDC', 'Unclear'],
    ['Your reimbursement cleared 10 XLM', 'Paid'],
    ['Balance credited for partial refund 5 XLM', 'Paid'],
    ['Payment credited to merchant 8 XLM', 'Reversed'],
    ['Refund settled then reversed 5 XLM', 'Reversed'],
    ['Refund paid 1 XLM', 'Paid'],
  ])('%s', (line, status) => expect(parse(line).status).toBe(status))
  it('keeps policy text out of payment comparisons, even with a matching amount', () => {
    expect(
      comparison(parse('Refund policy: amount paid 25 XLM'), {
        returned: '25',
        orderId: '',
        buyer: '',
        asset: 'XLM',
      }),
    ).toContain('store policy')
  })
  it.each([
    'Payout: paid / pending 12 USDC',
    'History: pending reversed settled 8 XLM',
    'Refund reversed / paid 7 XLM',
  ])('withholds suggestions on %s', (line) => {
    expect(parse(line).status).toBe('Unclear')
    expect(reviewText(line)).toBe('Unclear')
  })
  it('detects split and confused letters while preserving the actual printed claim', () => {
    expect(receiptContext('REFUN D 8 USDC\nPA1D 6\nChange: 2')).toMatchObject({
      refund: true,
      paid: true,
      change: true,
    })
    expect(parse('PA1D 2 USDC').status).toBe('Unclear')
    expect(receiptContext('UNPAID\nEXCHANGE ONLY')).toMatchObject({ paid: false, change: false })
    expect(receiptContext('EXCHANGE\nChange 2.50\nUnpaid fee\nPaid 5.20')).toMatchObject({
      paid: true,
      change: true,
    })
  })
})
describe('Printed explorer calls', () => {
  const sample = 'Stellar Expert\nTransaction x\nSummary\nStatus: Successful\n'
  it.each([
    ['buy', 'Purchase'],
    ['pay_part', 'Installment'],
    ['approve_refund', 'Approval'],
  ])('identifies %s without using the fee or footer', (method, label) => {
    expect(explorerCall(sample + 'invoked contract xyz ' + method + ' (1)\nRefund policy')).toBe(label)
  })
  it('rejects ambiguous, failed and unrelated calls as evidence of an installment', () => {
    const line = 'invoked contract xyz pay_part(1)'
    expect(explorerCall(line)).toBeUndefined()
    expect(explorerCall(sample + line + ' ' + line)).toBe('Unclear')
    expect(explorerCall(sample.replace('Successful', 'Failed') + line)).toBe('Failed')
    expect(explorerCall(sample + 'sent 4 XLM')).toBe('Other')
    expect(explorerCall(sample + 'invoked contract xyz prepay_part(1)')).toBe('Unclear')
  })
})
describe('Field measurements', () => {
  it('rejects unexpected content, unconfirmed permission and byte duplicates', () => {
    const input = { permission: true, redacted: true, independent: true, labels: ['Reversed'] }
    expect(manifest(input)).toEqual(input.labels)
    for (const change of [
      { permission: false },
      { redacted: false },
      { independent: false },
      { labels: [] },
      { name: 'X' },
      { labels: ['ok'] },
    ])
      expect(() => manifest({ ...input, ...change })).toThrow()
    const seen = new Set<string>()
    unique(Buffer.from('example'), seen)
    expect(() => unique(Buffer.from('example'), seen)).toThrow()
  })
  it('counts errors and abstentions in the denominator', () => {
    expect(
      measure(
        [
          { expected: 'Approved', rules: 'Paid', assisted: 'Paid' },
          { expected: 'Unclear', rules: 'Unclear', assisted: 'Unclear' },
          { expected: 'Reversed', rules: null, assisted: null },
          { expected: 'Initiated', rules: 'Unclear', assisted: 'Unclear' },
        ],
        'assisted',
      ),
    ).toEqual({
      n: 4,
      wrong: 1,
      failed: 1,
      falsePaid: 1,
      exact: 1,
      percent: 25,
      reviewNeeded: 1,
      extraReview: 1,
    })
  })
})
describe('Authority to pay and evidence of money arriving', () => {
  it.each([
    ['Received merchant consent for 10 XLM', 'Approved'],
    ['Merchant permission received to refund 20 USDC', 'Approved'],
    ['Customer refund cleared for disbursement 8 USDC', 'Approved'],
    ['Store approval requested for 8 XLM', 'Initiated'],
    ['Authorization failed for this 4 XLM request', 'Failed'],
    ['We have returned 10 USDC to the customer', 'Paid'],
    ['Refund status pending / complete 5 USDC', 'Unclear'],
    ['Payout sent for processing 6 USDC', 'Initiated'],
    ['Refund not sent back to you 7 XLM', 'Unclear'],
    ['Credit removed from your balance 2 XLM', 'Reversed'],
  ])('%s', (line, status) => expect(parse(line).status).toBe(status))
})
it('reads the explorer logo and wrapped calls without guessing a clipped mobile method', () => {
  const prefix =
    'Stellar® Expert\nTransaction abc\nSummary\nStatus: © Successful\ninvoked contract xyz\n'
  expect(explorerCall(prefix + 'pay_part (a, b)')).toBe('Installment')
  expect(explorerCall(prefix + 'transfer (a, b)')).toBe('Other')
  expect(explorerCall(prefix + '[address, 100]')).toBe('Unclear')
  expect(explorerCall(prefix + 'transfer (a) pay_part (b)')).toBe('Unclear')
  expect(explorerCall(prefix.replace('Stellar®', 'Stellar exchange') + 'pay_part (a)')).toBeUndefined()
})
