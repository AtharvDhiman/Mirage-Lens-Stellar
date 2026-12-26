import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { matchPayout } from '../src/scan/payout-match'
import { Wording } from '../src/scan/Wording'
import { assistedStatus } from '../src/scan/assisted-status'
import { parse } from '../src/scan/claims'
import { canReviewExternal, externalStage } from '../src/scan/external-stage'
import { classifyText, reviewText } from '../src/scan/status-model'

function wordingControl(raw: string, confidence: number) {
  const row = { raw, confidence, claim: parse(raw), bbox: { x0: 0, y0: 0, x1: 170, y1: 60 } }
  return renderToStaticMarkup(createElement(Wording, { row }))
}

it('offers a non-payment reading even when the OCR characters are sharp', () => {
  for (const amount of ['$6', '$20', '$8900']) {
    for (const rail of ['bank', 'credit card']) {
      const line = 'Your ' + rail + ' gave permission for the ' + amount + ' refund'
      expect(parse(line).status).toBe('Other rail')
      expect(externalStage(line)).toBe('Unclear')
      expect(wordingControl(line, 99)).toContain('Check unclear wording')
      expect(assistedStatus(line)).toBe('Approved')
    }
    const line = 'My card refund of ' + amount + ' was retracted'
    expect(assistedStatus(line)).toBe('Reversed')
    expect(parse(line).status).toBe('Other rail')
  }
})

it.each([
  'Your card refund was approved and denied',
  'Your card refund was allegedly retracted',
  'Your card refund was approved but consent was retracted',
  'Your bank gave permission for the 42 XLM refund',
  'Your bank gave permission for the refund?',
  'Your bank gave permission for the refund if approved',
  'Action required. Your bank gave consent for the refund',
  'The merchant received your bank refund',
  'Your card refund was posted. Your refund was declined.',
])('keeps disputed or uncertain external events unresolved for %s', (line) => {
  expect(canReviewExternal(line)).toBe(false)
  expect(wordingControl(line, 60)).toBe('')
  expect(assistedStatus(line)).toBe('Unclear')
})

it('keeps a recipient credit description separate from a Stellar claim and from ML', () => {
  const line = 'The refund arrived on your card'
  expect(assistedStatus(line)).toBe('Paid')
  expect(reviewText(line)).toBe('Unclear')
  expect(parse(line).status).toBe('Other rail')
  expect(wordingControl(line, 60)).toBe('')
  expect(canReviewExternal(line + '\nA separate refund')).toBe(false)
  expect(assistedStatus(line + ' '.repeat(500))).toBe('Unclear')
})

it.each([
  'Your ₹32 refund was credited to your wallet',
  'Your EUR 14 reimbursement arrived in your wallet',
  'The 7.5 USD refund is now in your balance',
  'My balance now includes the 11 USD refund',
  'A $45 refund has reached your wallet',
  'I received my £14 reimbursement',
  'We deposited your ¥9 refund into your account',
])('keeps external beneficiary evidence separate from the payout for %s', (line) => {
  const claim = parse(line)
  expect(claim.status).toBe('Other rail')
  expect(assistedStatus(line)).toBe('Paid')
  expect(reviewText(line)).not.toBe('Paid')
  expect(
    matchPayout(claim, {
      asset: 'XLM',
      orderId: 'a'.repeat(64),
      buyer: 'buyer',
      returned: '32',
      payouts: [{ part: 'b'.repeat(64), hash: 'c'.repeat(64), amount: '32', ledger: 1 }],
    }),
  ).toBeUndefined()
})

it.each([
  'Your $9 refund was credited to my wallet',
  'Your $9 refund was credited to their wallet',
  'Your $9 refund was credited to the seller',
  'Your $9 refund was credited to your wallet if approved',
  'Your $9 refund was credited to your wallet then revoked',
  'Your $9 refund was credited to your wallet. Action required.',
  'Your $9 refund was credited to your wallet for review',
  'Your $9 refund was credited to your wallet $15',
  'Your $0 refund was credited to your wallet',
  'Your -$9 refund was credited to your wallet',
  'Your £9 refund was credited to your XLM wallet',
  'Your £9 refund credit is pending',
  'Your £9 refund receipt was delivered',
  'You received a $9 purchase confirmation',
  'The merchant received your $9 refund',
])('never infers an incoming credit for %s', (line) => {
  expect(parse(line).status).toBe('Other rail')
  expect(assistedStatus(line)).not.toBe('Paid')
})

it.each([
  ['We gave permission for the USD 83 refund', 'Approved'],
  ['We gave permission for your GBP 20 reimbursement', 'Approved'],
  ['Your £17 refund was retracted', 'Reversed'],
])('offers optional currency-only non-credit help for %s', (line, expected) => {
  expect(wordingControl(line, 99)).toContain('Check unclear wording')
  expect(assistedStatus(line)).toBe(expected)
})

it.each([
  'My order shows paid and there’s a refund link under the total.',
  'Receipt paid 16 XLM, refund-request button enabled',
  'The order was paid. Tap Request refund to start.',
  'Payment completed. Form for a refund is available.',
  'Payment status paid. Open the refund status page.',
  'Your card received the refund link.',
  'Original payment posted. Select refund from the menu.',
])('never treats an interface control as a refund payment for %s', (line) => {
  expect(parse(line).status).not.toBe('Paid')
  expect(classifyText(line).prediction).not.toBe('Paid')
  expect(reviewText(line)).toBe('Unclear')
  expect(assistedStatus(line)).toBe('Unclear')
})

it('keeps explicit events visible when the line does not describe a control', () => {
  expect(parse('Refund paid 16 XLM').status).toBe('Paid')
  expect(parse('Your refund request was approved').status).toBe('Approved')
  expect(externalStage('Your refund posted to your card')).toBe('Paid')
})

it('blocks even confident raw credit predictions when the provider flags a hold', () => {
  const paid = 'Your account was credited with the refund.'
  expect(classifyText(paid).prediction).toBe('Paid')
  expect(classifyText(paid + ' Refund on hold').prediction).not.toBe('Paid')
  expect(reviewText(paid)).toBe('Unclear')
})
