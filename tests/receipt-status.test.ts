import { it, expect, describe } from 'vitest'
import { parse, type Ledger } from '../src/scan/claims'
import { matchPayout } from '../src/scan/payout-match'
import { classifyText, reviewText } from '../src/scan/status-model'
import examples from '../src/scan/status-examples.json'
import development from '../fixtures/status/holdout.json'

describe('Distinguish an untrusted receipt from its payment', () => {
  const ledger: Ledger = {
    asset: 'USDC',
    orderId: 'f'.repeat(64),
    buyer: 'G' + 'A'.repeat(55),
    returned: '2',
    payouts: [
      { hash: 'a'.repeat(64), part: 'b'.repeat(64), amount: '1', ledger: 101 },
      { hash: 'c'.repeat(64), part: 'd'.repeat(64), amount: '1', ledger: 102 },
    ],
  }
  const first = {
    ...parse('Paid 1.0000000 USDC'),
    hash: 'A'.repeat(64),
    order: ledger.orderId,
    address: ledger.buyer,
  }
  it('compares transaction and installment IDs, full precision, buyer and order', () => {
    expect(matchPayout(first, ledger)?.title).toBe('Payout reference matches')
    expect(matchPayout({ ...first, hash: '', refund: 'd'.repeat(64) }, ledger)?.text).toContain('102')
    expect(matchPayout({ ...first, amount: '1.0000001' }, ledger)?.text).toContain(
      'amount on this line differs',
    )
    expect(matchPayout({ ...first, status: 'Failed' }, ledger)).toBeUndefined()
  })
  it('never identifies equal payouts by amount alone or a cropped identifier', () => {
    expect(matchPayout(parse('Sent 1 USDC'), ledger)?.title).toContain('different payouts')
    expect(matchPayout({ ...first, hash: 'aa…' }, ledger)?.text).toContain('incomplete')
    expect(matchPayout(first, ledger, ['hash'])?.title).toContain('Check')
    expect(matchPayout({ ...first, refund: 'd'.repeat(64) }, ledger)?.title).toContain('Check')
    expect(matchPayout({ ...first, hash: '', refund: 'A4' }, ledger)?.title).toContain(
      'different payouts',
    )
  })
  it.each(['address', 'asset', 'order', 'hash'] as const)(
    'withholds agreement on a conflicting %s',
    (key) => {
      expect(matchPayout({ ...first, [key]: 'e'.repeat(64) }, ledger)?.title).toContain('Check')
    },
  )
  it('reads adjacent labelled IDs without guessing a transaction from a refund ID', () => {
    const hex = '9'.repeat(64)
    expect(parse('Transaction hash:' + hex).hash).toBe(hex)
    expect(parse('Refund ID: ' + hex)).toMatchObject({ refund: hex, hash: '' })
    expect(parse('Order ref: ' + hex)).toMatchObject({ order: hex, hash: '', refund: '' })
  })
})
describe('Wording and abstention', () => {
  it.each([
    ['Refund settled 25 XLM', 'Paid'],
    ['Refund denied 5 USDC', 'Failed'],
    ['Refund in-progress 40 XLM', 'Initiated'],
    ['Is this paid? 5 USDC', 'Unclear'],
    ['Transfer hasn’t settled 4 USDC', 'Unclear'],
    ['Pending or paid 5 XLM', 'Unclear'],
    ['Payment returned to merchant 2 XLM', 'Reversed'],
    ['Sent back to the seller 1 XLM', 'Reversed'],
    ['Approved / failed 10 XLM', 'Unclear'],
    ['Refund request 1 USDC', 'Unclear'],
    ['Credit posted then reversed 3 USDC', 'Reversed'],
    ['Refund in transit 2 XLM', 'Initiated'],
  ])('handles %s', (line, label) => {
    expect(parse(line).status).toBe(label)
  })
  it('keeps monetary amounts, identifiers and currency out of model features', () => {
    expect(classifyText('5 XLM payout failed')).toEqual(
      classifyText('100 USDC payout failed ' + 'f'.repeat(64)),
    )
    expect(reviewText('payout failed 2 USDC')).toBe('Failed')
    expect(reviewText('payment sent to recipient 1 XLM')).toBe('Unclear')
    expect(reviewText('Is the refund denied? 20 USDC')).toBe('Unclear')
    expect(reviewText('1234567 XLM')).toBe('Unclear')
  })
  it('cannot suggest a paid classification across the corpus or mixed claims', () => {
    for (const line of [...Object.values(examples).flat(), ...development.map(([text]) => text)]) {
      expect(reviewText(line)).not.toBe('Paid')
    }
  })
})
