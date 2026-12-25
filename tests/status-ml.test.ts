import { expect, it } from 'vitest'
import { classifyText, normalizeStatus, reviewText } from '../src/scan/status-model'
import { parse, reviewableWording } from '../src/scan/claims'
import training from '../src/scan/status-examples.json'
import regression from '../fixtures/status/locked120.json'

it('preserves questions and negation when preparing model features', () => {
  expect(normalizeStatus('Was the payment processed?')).toContain('questionmark')
  expect(normalizeStatus('This hasn’t been sent')).toBe(normalizeStatus('This has not been sent'))
  expect(normalizeStatus("can't")).toBe('cannot')
  expect(normalizeStatus('won’t')).toBe('will not')
})

it('keeps user lines out of training and rejects empty feature vectors', () => {
  expect(new Set(Object.values(training).map((lines) => lines.length)).size).toBe(1)
  const before = classifyText('Refund rejected')
  for (let i = 0; i < 25; i++) classifyText('private memo ' + i)
  expect(classifyText('Refund rejected')).toEqual(before)
  expect(classifyText('123 XLM')).toMatchObject({ prediction: 'Unclear', uncertain: true })
})

it('reduces raw errors on the reviewed synthetic set and keeps Paid behind human review', () => {
  let exact = 0,
    falsePaid = 0,
    assisted = 0
  for (const [line, expected] of regression) {
    const { prediction } = classifyText(line)
    if (prediction === expected) exact++
    else if (prediction === 'Paid') falsePaid++
    const rules = parse(line).status
    const suggested = reviewText(line)
    expect(suggested).not.toBe('Paid')
    if ((rules === 'Unclear' && reviewableWording(line) ? suggested : rules) === expected) assisted++
  }
  expect(exact).toBeGreaterThanOrEqual(107)
  expect(falsePaid).toBeLessThanOrEqual(2)
  expect(assisted).toBe(regression.length)
})
