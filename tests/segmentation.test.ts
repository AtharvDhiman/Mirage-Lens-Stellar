import { expect, it } from 'vitest'
import { recoveredActivity, tryActivityRead } from '../src/scan/reader'
import { receiptContext } from '../src/scan/receipt-context'

const weak = { text: '...\nHost fee\n?', confidence: 40 }
const clear = { text: 'Received by the project\nPlatform fee\nPaid by the sponsor', confidence: 93 }

it('recovers one coherent list with two directions and a fee', () => {
  expect(tryActivityRead(weak)).toBe(true)
  expect(recoveredActivity(clear)).toMatchObject({
    history: 'No refund visible',
    activity: { cropped: true, movements: 2 },
  })
})

it('keeps existing signals and limits the retry to weak multiline readings', () => {
  expect(tryActivityRead({ ...weak, confidence: 55 })).toBe(false)
  expect(tryActivityRead({ ...weak, text: 'Only one line' })).toBe(false)
  expect(tryActivityRead(weak, receiptContext(clear.text))).toBe(false)
  expect(tryActivityRead(weak, receiptContext('Refund of'))).toBe(false)
  expect(tryActivityRead(weak, { ...receiptContext(''), badge: 'Paid' })).toBe(false)
})

it.each([
  '10 XLM',
  '10 USDC',
  'Stellar wallet',
  'invoice',
  'refund of',
  'Chargeback',
  'reversal',
  'Pending',
  'Disputed',
])('keeps %s out of a replacement on either reading', (line) => {
  expect(tryActivityRead({ ...weak, text: weak.text + '\n' + line })).toBe(false)
  expect(recoveredActivity({ ...clear, text: clear.text + '\n' + line })).toBeUndefined()
})

it('does not combine fragments across passes or accept a weak second reading', () => {
  expect(recoveredActivity({ ...clear, confidence: 84 })).toBeUndefined()
  for (const text of [
    'Received by another\nPaid by the sponsor',
    'Platform fee\nPaid by the sponsor\nPaid by another',
    'Paid by one and received by another\nHost fees',
  ])
    expect(recoveredActivity({ ...clear, text })).toBeUndefined()
})
