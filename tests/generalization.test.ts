import { expect, it } from 'vitest'
import { parse, reviewableWording } from '../src/scan/claims'
import { classifyText, normalizeStatus, reviewText } from '../src/scan/status-model'
import training from '../src/scan/status-examples.json'
import regression from '../fixtures/status/novel96.json'
import transfer from '../fixtures/status/transfer72.json'

it.each([
  ['Customer paid 5.90 XLM to vendor', 'Purchase'],
  ['I sent 30 USDC yesterday', 'Purchase'],
  ['The store collected 5 XLM', 'Purchase'],
  ['My outgoing payment of 2 XLM returned to my account', 'Reversed'],
  ['Your 8 USDC transfer was returned to your account', 'Reversed'],
  ['Your wallet now reflects the 3 XLM credit', 'Paid'],
  ['The purchaser confirmed receipt of a 7 XLM reimbursement', 'Paid'],
  ['I see my 1.8 USDC credit in my account', 'Paid'],
  ['They deducted the reimbursement from your wallet 3 USDC', 'Reversed'],
  ['Retailer acknowledged my refund filing for 2 XLM', 'Initiated'],
  ['Reimbursement ticket lodged for 80 XLM', 'Initiated'],
  ['Vendor gave its green light for a 40 USDC credit', 'Approved'],
  ['No credit granted on a 6 XLM purchase', 'Failed'],
])('keeps origin and destination distinct in %s', (line, status) =>
  expect(parse(line).status).toBe(status),
)

it.each([
  'Merchant received the 3 XLM refund',
  'Buyer sent the 8 USDC refund request',
  'Refund credited and denied 2 USDC',
  'Refund settled but not received 2 XLM',
  'I cannot see the 4 XLM refund in my account',
  'A 5 XLM refund is expected to reach your wallet',
  'Will my balance include the 9.5 USDC refund?',
  'Payout request received by store 12 USDC',
  'Possible 17 USDC deposit to my wallet',
  'Refund pending, reportedly paid 14 XLM',
])('keeps ambiguous wording away from automatic credit claims for %s', (line) => {
  expect(parse(line).status).not.toBe('Paid')
  expect(reviewText(line)).not.toBe('Paid')
})
it('preserves raw identifiers and exact amounts in the claim', () => {
  const id = 'a'.repeat(64)
  expect(parse('Refund request logged 0.0000001 XLM hash ' + id)).toMatchObject({
    amount: '0.0000001',
    asset: 'XLM',
    hash: id,
    status: 'Initiated',
  })
  expect(classifyText('Payment sent to recipient 93 XLM')).toEqual(
    classifyText('Payment sent to recipient 0.90 USDC ' + id),
  )
})
it('keeps the reviewed challenge strings out of the training vocabulary', () => {
  const phrases = new Set(Object.values(training).flat().map(normalizeStatus))
  for (const [line] of [...regression, ...transfer])
    expect(phrases.has(normalizeStatus(line))).toBe(false)
})
it('preserves caution and reports required specialist categories on reviewed text', () => {
  let exact = 0
  for (const [line, target] of regression) {
    const status = parse(line).status
    const assisted = status === 'Unclear' && reviewableWording(line) ? reviewText(line) : status
    if (assisted === target) exact++
    else expect(assisted).not.toBe('Paid')
  }
  expect(exact).toBeGreaterThanOrEqual(95)
})
