import { it, expect, describe } from 'vitest'
import { receiptContext, withExtraClues } from '../src/scan/receipt-context'
import { printedStage } from '../src/scan/printed-stage'
import { compareReceipts } from '../src/scan/reconcile'
import { parse } from '../src/scan/claims'
describe('Merchant messages describe the provider, never the ledger', () => {
  it.each([
    ['Return started\nRefund will be processed when the parcel arrives', 'Return started'],
    ['Refund request submitted successfully', 'Requested'],
    ['Refund request is now pending', 'Requested'],
    ['Refund status\nPending', 'Processing'],
    ['Your refund is on its way', 'Processing'],
    ['Refund request was approved', 'Approved'],
    ['Refund Status: Successful', 'Issued'],
    ['Refund\nIssued', 'Issued'],
    ['Your refund has been issued', 'Issued'],
    ['Refunded\nReturn package in transit', 'Issued'],
    ['Fare refunded', 'Issued'],
    ['Refund request denied', 'Declined'],
    ['Refund status\nReversed', 'Reversed'],
    ['Refund cancelled', 'Reversed'],
    ['Refund statement', 'Refund document'],
    ['Refund confirmation\nOriginal charge paid by card', 'Refund document'],
    ['Refund confirmed\nRefund request was submitted', 'Requested'],
    ['Your refund is confirmed', 'Refund document'],
    ['Refund issued\nRefund reversed', 'Review'],
    ['Refund issued\nTransfer failed', 'Review'],
    ['Order refunded\nStatus pending\nStill pending', 'Review'],
    ['Refund pending\nRefunded', 'Review'],
    ['Not\nRefunded', 'Review'],
    ['Refund sent for processing', 'Review'],
    ['Refund issued?', 'Review'],
    ['Refund request is how pending', 'Review'],
    ['Refund status: not yet successful', 'Review'],
  ])('reads %s', (text, expected) => expect(receiptContext(text).stage).toBe(expected))
  it.each([
    'Cash change',
    'Payment successful',
    'Refunds within 30 days',
    'No cash refunds',
    'Item returned',
    'Refund / exchange',
    'Refund ref AB345\nOrder status paid',
    'Paid using a card',
    'Refund paid 3 XLM',
    'USDC refund reversed',
    'Refund policy\nPaid by customer',
    'Return completed',
  ])('leaves %s without a merchant status', (text) => expect(receiptContext(text).stage).toBeUndefined())
  it('does not promote extra contrast into a status', () => {
    const first = receiptContext('Card purchase')
    expect(withExtraClues(first, 'Refunded')?.stage).toBeUndefined()
    expect(printedStage('Refund successful\n' + 'x'.repeat(100001), true)).toBeUndefined()
    expect(printedStage('refund\n'.repeat(161) + 'issued', true)).toBeUndefined()
    expect(receiptContext('Refunded\nRefund status\nReversed').stage).toBe('Review')
  })
  it('does not confuse ordinary product names with cash change', () => {
    for (const v of ['Orange Peppers', 'Range hood', 'Exchange and return', 'Flower arrangement'])
      expect(receiptContext(v).change).toBe(false)
    expect(withExtraClues(receiptContext('Orange juice'), 'Orang juice')?.change).toBe(false)
    expect(withExtraClues(receiptContext('Fruit'), 'Mango\nNg E')?.change).toBe(false)
    expect(withExtraClues(receiptContext('Fruit'), 'Change 5.30')?.change).toBe(true)
    expect(receiptContext('Orange juice\nChange 5.30').change).toBe(true)
  })
  it('keeps merchant statuses out of multi-image matching', () => {
    const signals = receiptContext('Refund issued')
    const raw = 'Paid 25 XLM'
    const ledger = { buyer: 'buyer', asset: 'XLM', returned: '0', orderId: 'f'.repeat(64) }
    const sheet = { signals, edits: {}, lines: [{ raw, claim: parse(raw), confidence: 99, bbox: null }] }
    expect(compareReceipts([sheet], ledger).rows[0].state).toBe('context')
  })
})
