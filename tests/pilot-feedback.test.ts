import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import {
  feedback,
  keys,
  parseFeedback,
  pilotSchema,
  publicFeedback,
  group,
  type Feedback,
} from '../src/settlement/feedback'
import { pilotSummary, summarizePilot } from '../scripts/pilot-summary'
const sample: Feedback = {
  schema: pilotSchema,
  role: 'merchant',
  context: 'first',
  workflow: 'manual',
  outcome: 'complete',
  friction: 'mapping',
  pilot: 'approval',
  repeat: 'yes',
}
const text = JSON.stringify(sample, null, 2)

describe('opt-in merchant feedback', () => {
  it('accepts a full coded export with no tracking data', () => {
    expect(parseFeedback(text)).toEqual(sample)
    expect(parseFeedback(text.replaceAll('\n', '\r\n'))).toEqual(sample)
    expect(feedback({ ...sample, extra: 'private' } as Feedback)).toEqual(sample)
    expect(feedback({})).toBeUndefined()
  })
  it('keeps negative and incomplete outcomes distinct', () => {
    for (const outcome of ['complete', 'stopped', 'technical', 'nofit', 'untried']) {
      const next = { ...sample, outcome, repeat: 'na', pilot: 'no' }
      expect(parseFeedback(JSON.stringify(next))).toEqual(next)
    }
  })
  it('rejects undeclared keys, unsafe values, old versions and duplicate keys', () => {
    for (const raw of [
      'null',
      '[]',
      '{',
      text.replace('merchant', '__proto__'),
      text.replace('manual', 'toString'),
      text.replace(pilotSchema, 'v0'),
      text.replace('{', '{"role":"merchant",'),
      JSON.stringify({ ...sample, extra: 'email@local' }),
      text + ' '.repeat(2048),
    ]) {
      expect(parseFeedback(raw)).toBeUndefined()
    }
    for (const field of keys) {
      expect(parseFeedback(JSON.stringify({ ...sample, [field]: undefined }))).toBeUndefined()
      expect(parseFeedback(JSON.stringify({ ...sample, [field]: ['first'] }))).toBeUndefined()
      expect(feedback({ ...sample, [field]: '' })).toBeUndefined()
    }
  })
  it('produces public wording only from the choice dictionary', () => {
    const answer = publicFeedback(sample)
    expect(answer).toContain('Merchant operations')
    expect(answer).toContain('Needs approval')
    expect(answer).not.toContain(sample.schema)
    expect(answer).not.toMatch(/https?:|@|[0-9]/)
    expect(answer.split('\n')).toHaveLength(8)
  })
  it('separates visit types and practice before counting interest', () => {
    expect(group({ ...sample, context: 'practice', role: 'other' })).toBe('practice')
    const out = summarizePilot([
      sample,
      { ...sample, context: 'practice' },
      { ...sample, role: 'other' },
      { ...sample, context: 'repeat', outcome: 'untried' },
      { ...sample, outcome: 'technical' },
    ])
    expect(out).toContain('First visit · self-reported operator files · 2')
    expect(out).toContain('Returning · self-reported operator files · 1')
    expect(out).toContain('Practice or project team files · 1')
    expect(out).toContain('Other or undisclosed role files · 1')
    expect(out).toContain('another batch · 1 of 1')
    expect(out).toContain('another batch · 0 of 0')
  })
  it('uses only explicit paths and never discloses rejected data or filenames', () => {
    const dir = mkdtempSync('pilot-check-')
    const good = join(dir, 'private-one.json'),
      bad = join(dir, 'private-two.json')
    try {
      writeFileSync(good, text)
      writeFileSync(bad, JSON.stringify({ ...sample, email: 'private@example.test' }))
      const result = pilotSummary([good, good, bad, dir, join(dir, 'missing.json')])
      expect(result.code).toBe(1)
      expect(result.text).toContain('1 valid · 3 rejected · 1 repeated paths skipped')
      expect(result.text).not.toContain('private-')
      expect(result.text).not.toContain(dir)
      expect(result.text).not.toContain('@')
      expect(result.text).toContain('independence are unverified')
      expect(pilotSummary([good]).code).toBe(0)
      expect(pilotSummary([]).code).toBe(2)
      expect(pilotSummary(Array(201).fill(good)).code).toBe(2)
    } finally {
      unlinkSync(good)
      unlinkSync(bad)
      rmdirSync(dir)
    }
  })
})
