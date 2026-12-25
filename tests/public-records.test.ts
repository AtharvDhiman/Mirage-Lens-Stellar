import { expect, it } from 'vitest'
import { findBadges, readBadge } from '../src/scan/badge'
import { parse } from '../src/scan/claims'
import { receiptContext } from '../src/scan/receipt-context'
import { cases, summarizeRecords } from '../scripts/record-score'
const pre = 'Financial contribution to the project · Paid\nContribution #12\nFrom a donor\nPaid with\n'
const movement = '\nPaid by the project\nReceived by the donor\n'

it('finds the refund movement even with a paid subscription heading', () => {
  expect(receiptContext(pre + 'Refund of contribution' + movement).history).toBe('Refund entry')
  expect(receiptContext(pre + 'Contribution' + movement).history).toBe('No refund visible')
  expect(receiptContext('Refund of 40 XLM\nPaid by the seller').history).toBeUndefined()
})
it.each([
  'Refund of fees',
  'No refund of this contribution',
  'Refund of 50 pending',
  'Refund of 10 was denied',
  'Refund of 30?',
  'Refund of contribution failed',
  'Refund of contribution canceled',
])('refers to review for %s', (text) => {
  expect(receiptContext(pre + text + movement).history).toBe('Review')
})
it('a refund phrase by itself cannot establish a refund record', () => {
  expect(receiptContext(pre + 'Paid by the buyer\nRefund of order').history).toBe('Review')
  expect(receiptContext('Payment refunded to customer').history).toBeUndefined()
})
it.each([
  'Paid with',
  'Paid using Wallet',
  'Paid by the buyer',
  'Received by an intermediary',
  'Submitted by a member',
  'Financial contribution to a project · PAID',
  'Payment method: Paid with XLM',
])('keeps metadata out of refund status: %s', (line) => {
  expect(parse(line).status).not.toBe('Paid')
  expect(parse(line).status).not.toBe('Initiated')
})
it('rejects partial, uncertain and compound labels', () => {
  expect(readBadge('PAID\n', 92)).toBe('Paid')
  for (const label of [
    'not paid',
    're-paid',
    'Approval due',
    'pa1d',
    'Failed then paid',
    'Unpaid',
    '✓ Paid',
    'PAID 25 XLM',
  ])
    expect(readBadge(label, 98)).toBeUndefined()
  for (const confidence of [NaN, Infinity, 101, 0, 74])
    expect(readBadge('Paid', confidence)).toBeUndefined()
})
it('locates text fields without assigning a meaning to the background', () => {
  const w = 400,
    h = 120,
    rgba = new Uint8ClampedArray(4 * w * h).fill(255)
  const fill = (color: number[]) => {
    for (let y = 10; y < 46; y++)
      for (let x = 244; x < 364; x++)
        if (y < 20 || y > 36 || x < 260 || x > 324) rgba.set(color, (y * w + x) * 4)
  }
  for (const c of [
    [255, 255, 130, 255],
    [210, 245, 253, 255],
    [255, 224, 237, 255],
  ]) {
    fill(c)
    expect(findBadges(rgba, w, h)).toEqual([{ x: 244, y: 10, width: 120, height: 36 }])
  }
  fill([255, 255, 255, 255])
  expect(findBadges(rgba, w, h)).toEqual([])
  expect(findBadges(rgba, w - 1, h)).toEqual([])
  expect(findBadges(rgba, 3000, 3000)).toEqual([])
})
it('keeps printed reimbursement status and contribution history distinct', () => {
  const input = { source: 'public', redacted: true, task: 'reimbursement', labels: ['Paid'] }
  expect(cases(input).labels).toEqual(['Paid'])
  for (const change of [
    { redacted: false },
    { task: 'history' },
    { task: 'toString' },
    { labels: [] },
    { labels: ['paid'] },
    { id: 'not allowed' },
    { source: 'unknown' },
  ])
    expect(() => cases({ ...input, ...change })).toThrow()
})
it('keeps missed pages, unsupported readings and duplicate captures in separate counts', () => {
  const hit = { expected: 'Refund entry', observed: 'Refund entry', image: 'picture1' }
  const rows = [
    hit,
    hit,
    { ...hit, image: null, observed: null },
    { ...hit, image: 'picture2', observed: null },
    { ...hit, expected: 'No refund visible', image: 'picture3' },
  ]
  const s = summarizeRecords('history', rows)
  expect(s.all).toMatchObject({
    selected: 5,
    scanned: 4,
    unavailable: 1,
    correct: 2,
    unresolved: 1,
    falsePositive: 1,
    percent: 50,
    allSelectedPercent: 40,
  })
  expect(s.distinctImages).toMatchObject({ scanned: 3, correct: 1, percent: 33.33 })
  expect(() => summarizeRecords('history', [hit, { ...hit, expected: 'No refund visible' }])).toThrow()
})
