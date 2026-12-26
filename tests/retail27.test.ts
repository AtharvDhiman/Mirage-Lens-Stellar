import { describe, expect, it } from 'vitest'
import { receiptContext, withExtraClues } from '../src/scan/receipt-context'

describe('thermal print keyword recovery', () => {
  it('uses policy language for one damaged letter without inferring payment', () => {
    const result = receiptContext('No cash RETUND issued')
    expect(result).toMatchObject({ refund: true, paid: false, stage: undefined })
    expect(receiptContext('RETUND')).toMatchObject({ refund: false })
    expect(receiptContext('Goods are non re7undable').refund).toBe(true)
    expect(receiptContext('Policy\n' + 'x'.repeat(80) + ' RETUND').refund).toBe(false)
  })
  it('requires a local decimal amount for a new cash-change match', () => {
    expect(receiptContext('CHXNGE $2.00').change).toBe(true)
    expect(receiptContext('CHXNGE').change).toBe(false)
    expect(receiptContext('CHXNGE\n2.00').change).toBe(false)
    expect(receiptContext('CHXMGE 2.00').change).toBe(false)
    expect(withExtraClues(receiptContext('Cash'), 'CHXNGE RM2.00')?.enhanced).toEqual(['change'])
  })
  it.each([
    'Service charge 1.00',
    'Chance 5.00',
    'Exchange 3.10',
    'Changes 2.00',
    'No cash defund',
    'No refind policy',
  ])('keeps ambiguous words out of the keyword flags under %s', (raw) => {
    expect(receiptContext(raw)).toMatchObject({ refund: false, change: false, paid: false })
  })
})
