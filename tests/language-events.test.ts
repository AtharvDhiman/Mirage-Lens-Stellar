import { describe, expect, it } from 'vitest'
import { parse, reviewableWording } from '../src/scan/claims'
import { classifyText, reviewText } from '../src/scan/status-model'
import notices from '../fixtures/status/notices120.json'

describe('Directional and administrative payment wording', () => {
  it.each([
    ['My deposit of USDC 0.04 has cleared.', 'Paid'],
    ['Wallet deposit successful. 1 XLM', 'Paid'],
    ['The 12 XLM refund is now in your wallet', 'Paid'],
    ['USDC 24.05 has been added back to my available balance', 'Paid'],
    ['The 8 XLM transfer still awaits settlement.', 'Initiated'],
    ['We are handling your claim to recover 12 USDC', 'Initiated'],
    ['Payout in progress, not yet complete. 8 XLM', 'Initiated'],
    ['Your request was refused on the 6 XLM order.', 'Failed'],
    ['70 USDC debited to cancel the prior credit', 'Reversed'],
    ['Payment of 12.50 XLM received by the retailer', 'Purchase'],
    ['Order paid by customer 0.5 USDC', 'Purchase'],
  ])('interprets a complete clause in %s', (raw, expected) => {
    expect(parse(raw).status).toBe(expected)
    expect(reviewText(raw)).not.toBe('Paid')
  })
  it.each([
    'A 7 XLM reimbursement would be added to your account',
    'Your 3.50 XLM refund has cleared the review',
    'Your 2 USDC deposit is not complete',
    'Can 19 XLM be added back to my wallet?',
    'Refund confirmation email delivered to buyer 2 XLM',
    'Your 3 USDC refund is posted next week',
    'Completed your refund paperwork for 7 XLM',
    'The merchant received your acceptance for 7 XLM',
    'Reimbursement review completed 15 USDC',
    'Receipt sent to the customer for 12.75 USDC',
    'Regarding the approved 5 USDC payout',
    'Refund paid and not yet complete 2 XLM',
    'USDC 5 added to your wallet if approved',
    'Credit of 7 USDC cleared for processing',
    'The 6 XLM refund is in the seller’s account',
    'Your 9 USDC refund is complete or pending',
    'Your 18 XLM transfer was returned to your wallet',
  ])('withholds a payment match in %s', (raw) => {
    expect(parse(raw).status).not.toBe('Paid')
    expect(reviewText(raw)).not.toBe('Paid')
  })

  it('retains the exact asset and quantity when interpreting direction', () => {
    expect(parse('Wallet deposit complete: USDC 0.0000001')).toMatchObject({
      amount: '0.0000001',
      asset: 'USDC',
      status: 'Paid',
    })
    expect(parse('Deposit complete: 7 XLM or 2 USDC').amount).toBe('')
    expect(parse('Wallet deposit complete: 7 USD').status).toBe('Other rail')
  })

  it('tracks both the raw classifier and the assisted result on reviewed notices', () => {
    let model = 0,
      assisted = 0
    for (const [raw, expected] of notices) {
      const prediction = classifyText(raw).prediction
      const status = parse(raw).status
      const answer = status === 'Unclear' && reviewableWording(raw) ? reviewText(raw) : status
      if (prediction === expected) model++
      else expect(prediction).not.toBe('Paid')
      if (answer === expected) assisted++
      else expect(answer).not.toBe('Paid')
    }
    expect(model).toBeGreaterThanOrEqual(114)
    expect(assisted).toBeGreaterThanOrEqual(114)
  })
})
