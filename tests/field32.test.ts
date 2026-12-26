import { describe, expect, it } from 'vitest'
import { parse } from '../src/scan/claims'
import { externalStage } from '../src/scan/external-stage'
import { receiptContext } from '../src/scan/receipt-context'
import { reviewText } from '../src/scan/status-model'

// Constructed OCR text based on documented provider fields. No customer data.
describe('provider status fields', () => {
  it.each([
    ['Refund status\nTemporary hold', 'On hold'],
    ['Refund status: On hold', 'On hold'],
    ['Refund issued\nStatus: On hold', 'Review'],
    ['Refund\nStatus: Pending', 'Processing'],
    ['Refund status: requires_action', 'Action required'],
    ['Refund status\nRequires action', 'Action required'],
    ['Refund processed\nStatus: requires_action', 'Review'],
    ['Refund status\nsucceeded', 'Issued'],
    ['RefundedReversed', 'Reversed'],
    ['RefundFailed', 'Declined'],
    ['RefundAuthorised', 'Approved'],
    ['RefundPending', 'Processing'],
    ['SentForRefund', 'Processing'],
    ['RefundNotCleared', 'Review'],
    ['RefundScheduledUnconfirmed', 'Processing'],
    ['Refunded\nRefundedReversed', 'Review'],
    ['Refunded\nRefundFailed', 'Review'],
    ['Refund request status: Cancelled', 'Canceled'],
    ['Refund status\nCanceled', 'Canceled'],
    ['Refund request status\nRefunded', 'Issued'],
  ])('interprets %s as %s', (line, stage) => {
    expect(receiptContext(line).stage).toBe(stage)
  })
  it.each([
    'Payment status: Pending',
    'Action required',
    'On hold',
    'Refund policy\nOn hold',
    'Your refund requires action?',
    'If refund status is requires_action',
    'Return started\nPayment status: Canceled',
    'RefundFailedExamples',
    'Refund status: requires_action 2 XLM',
  ])('does not invent a field match for %s', (text) => {
    expect(receiptContext(text).stage).toBeUndefined()
  })
  it.each([
    'Refund issued\nStatus pending',
    'Refunded\nPayment status: RefundFailed',
    'Not\nRefundedReversed',
    'Refund status: On hold\nRefund completed',
    'Refunded\nStatus: requires_action',
    'Refunded — on hold',
    'Refund successful\nRefundNotCleared',
  ])('withholds conflicts in %s', (text) => expect(receiptContext(text).stage).toBe('Review'))
  it.each([
    'Your bank refund posted to your account — on hold',
    'Your bank refund credited to your card • requires_action',
    'Your bank refund credited to your card. RefundFailed',
    'Refund credited to your card — RefundedReversed',
  ])('never reports a bank credit for %s', (text) => {
    expect(externalStage(text)).toBe('Unclear')
    expect(parse(text).status).toBe('Other rail')
  })
  it.each(['requires_action', 'RefundFailed', 'RefundedReversed', 'temporary hold', 'action required'])(
    'keeps conflicted amounts for manual review on %s',
    (label) => {
      const tx = 'd'.repeat(64)
      const line = 'Refund received 10 XLM - ' + label + ' hash ' + tx
      expect(parse(line)).toMatchObject({ hash: tx, asset: 'XLM', amount: '10' })
      expect(parse(line).status).not.toBe('Paid')
      expect(reviewText(line)).not.toBe('Paid')
    },
  )
  it('retains explicit negative stages even when they also block a credit', () => {
    expect(externalStage('Card refund failed')).toBe('Failed')
    expect(externalStage('Bank refund reversed')).toBe('Reversed')
  })
  it('distinguishes no action required from an unresolved action', () => {
    expect(externalStage('Your bank refund posted to your account — no action required')).toBe('Unclear')
    expect(receiptContext('Refund issued\nNo action required').stage).toBe('Issued')
  })
})
