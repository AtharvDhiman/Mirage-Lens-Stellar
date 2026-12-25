import { expect, test } from 'vitest'
import { breakdown, labels, type Outcome } from '../scripts/field-score'

test('a perfect small run has broad bounds and missing coverage', () => {
  const rows: Outcome[] = Array.from({ length: 8 }, () => ({
    expected: 'Approved',
    rules: 'Approved',
    assisted: 'Approved',
  }))
  expect(breakdown(rows, 'rules')).toMatchObject({
    classes: '1/6',
    exact95Low: 67.56,
    exact95High: 100,
    meanRecall: null,
    paidPrecision: null,
    paidRecall: null,
  })
})
test('missing scans lower class recall while extra Paid calls lower precision', () => {
  const rows: Outcome[] = labels.map((expected) => ({ expected, rules: expected, assisted: expected }))
  rows.push(
    { expected: 'Paid', rules: 'Paid', assisted: null },
    { expected: 'Failed', rules: 'Failed', assisted: 'Paid' },
  )
  expect(breakdown(rows, 'rules')).toMatchObject({
    classes: '6/6',
    meanRecall: 100,
    paidPrecision: 100,
    paidRecall: 100,
    falsePaid: 0,
  })
  expect(breakdown(rows, 'assisted')).toMatchObject({
    classes: '6/6',
    meanRecall: 83.33,
    paidPrecision: 50,
    paidRecall: 50,
    falsePaid: 1,
    nonPaid: 6,
  })
})
test('an empty run fails and an entirely incorrect run has a zero lower bound', () => {
  expect(() => breakdown([], 'assisted')).toThrow('Empty benchmark')
  expect(breakdown([{ expected: 'Reversed', rules: null, assisted: 'Paid' }], 'assisted')).toMatchObject(
    { exact95Low: 0, exact95High: 79.35, paidRecall: null, paidPrecision: 0, falsePaid: 1 },
  )
})
