import { describe, expect, it } from 'vitest'
import { formatSummary, summarize } from '../scripts/study-summary'

const buyer = {
  schema: 'mirage-study-v1',
  task: 'buyer',
  device: 'phone',
  outcome: 'independent',
  barrier: 'none',
  answers: { ticket: 'open', amount: 'xlm25', transfer: 'recipient' },
  elapsedSeconds: 52,
}
const file = (patch: Record<string, unknown> = {}) => JSON.stringify({ ...buyer, ...patch }, null, 2)
const current = (patch: Record<string, unknown> = {}) =>
  file({ schema: 'mirage-study-v2', ease: null, ...patch })

describe('offline study summary with synthetic inputs', () => {
  it('does not invent results for empty or unreadable inputs', () => {
    expect(summarize([])).toMatchObject({ valid: 0, rejected: 0 })
    const report = summarize(['', 'bad JSON', '[]', 'null'])
    expect(report).toMatchObject({ valid: 0, rejected: 4 })
    expect(formatSummary(report)).toContain('No valid responses')
    expect(formatSummary(report)).not.toContain('Incorrect buyer closures')
  })

  it('counts repeated files, independent and assisted correctness, unsafe closures and uncertainty', () => {
    const report = summarize([
      file(),
      file(),
      file({ outcome: 'assisted', device: 'computer', elapsedSeconds: 0 }),
      file({
        outcome: 'assisted',
        barrier: 'amounts',
        answers: { ...buyer.answers, ticket: 'close', amount: 'unsure' },
      }),
      file({ answers: { ...buyer.answers, ticket: 'unsure' } }),
      file({ answers: { ...buyer.answers, transfer: 'repeat' } }),
    ])
    expect(report).toMatchObject({
      valid: 6,
      rejected: 0,
      unsafeClosures: 1,
      devices: { phone: 5, computer: 1 },
      barriers: { none: 5, amounts: 1 },
    })
    expect(report.rows.find((r) => r.task === 'buyer')).toMatchObject({
      files: 6,
      independent: 4,
      assisted: 2,
      correctIndependent: 2,
      correctAssisted: 1,
      wrong: 2,
      unsure: 2,
    })
    expect(formatSummary(report)).toContain('Incorrect buyer closures · 1')
  })

  it('keeps technical blocks and early stops separate from submitted answers', () => {
    const report = summarize([
      file({
        task: 'queue',
        answers: {},
        outcome: 'technical',
        elapsedSeconds: null,
        barrier: 'navigation',
      }),
      file({ task: 'queue', answers: {}, outcome: 'abandoned', barrier: 'download' }),
      file({ task: 'queue', answers: { due: 'partial', rows: 'one' } }),
      file({ task: 'support', answers: { report: 'masked', request: 'missing' } }),
      file({ task: 'usdc', answers: { payouts: 'separate', net: 'one' } }),
    ])
    expect(report.valid).toBe(5)
    expect(report.rows.find((r) => r.task === 'queue')).toMatchObject({
      files: 3,
      abandoned: 1,
      technical: 1,
      independent: 1,
      correctIndependent: 1,
      wrong: 0,
      unsure: 0,
    })
    expect(report.rows.map((r) => r.correctIndependent)).toEqual([0, 1, 1, 1, 0, 0, 0, 0])
    expect(formatSummary(report)).toContain('Switching tabs 1')
    expect(formatSummary(report)).not.toContain('Incorrect buyer closures')
  })

  it('requires the exact exporter schema, task vocabulary and compatible timing', () => {
    const invalid = [
      { schema: 'v2' },
      { task: 'other' },
      { device: 'constructor' },
      { device: ['phone'] },
      { barrier: '__proto__' },
      { outcome: 'toString' },
      { outcome: 'technical' },
      { elapsedSeconds: null },
      { elapsedSeconds: -1 },
      { elapsedSeconds: 1.5 },
      { elapsedSeconds: '52' },
      { elapsedSeconds: 2 ** 53 },
      { answers: [] },
      { answers: null },
      { answers: { ...buyer.answers, amount: 'not-an-amount' } },
      { answers: { ticket: 'close' } },
      { answers: { ...buyer.answers, note: 'PRIVATE' } },
      { task: 'queue' },
      { answers: { ...buyer.answers, transfer: 'constructor' } },
      { extra: 'PRIVATE' },
      { device: undefined },
    ].map(file)
    invalid.push(file().replace('{', '{"device":"phone", '), ' '.repeat(4096) + file())
    const report = summarize(invalid)
    expect(report).toMatchObject({ valid: 0, rejected: invalid.length, unsafeClosures: 0 })
    expect(report.rows.every((row) => row.files === 0)).toBe(true)
  })

  it('never copies rejected input or individual answers and times into output', () => {
    const report = summarize([
      file({ elapsedSeconds: 75422 }),
      file({ notes: 'PRIVATE' }),
      'PRIVATE.json',
    ])
    const output = formatSummary(report)
    expect(output).toContain('1 valid · 2 rejected')
    expect(output).not.toMatch(/PRIVATE|\.json|75422|xlm25|recipient|elapsedSeconds/)
    expect(JSON.stringify(report)).not.toMatch(/PRIVATE|75422|xlm25|recipient/)
  })

  it('accepts legacy and current exports without imputing a rating', () => {
    const report = summarize([
      file(),
      current(),
      current({ ease: 1 }),
      current({ ease: 7, answers: {}, outcome: 'abandoned' }),
      current({ answers: {}, outcome: 'technical', elapsedSeconds: null }),
    ])
    expect(report).toMatchObject({ valid: 5, rejected: 0 })
    expect(report.rows[0]).toMatchObject({
      eligible: 3,
      rated: 2,
      medianEase: null,
      medianCorrectSoloSeconds: null,
    })
    expect(formatSummary(report)).toContain('buyer | 2/3 | — | —')
  })

  it('rejects schema drift, practice flags, duplicate keys and invalid ratings', () => {
    const invalid = [
      file({ ease: 3 }),
      current({ ease: undefined }),
      current({ practice: true }),
      current({ ease: 2, answers: {}, outcome: 'technical', elapsedSeconds: null }),
      ...[0, 8, 1.5, '2', false, {}, [], 'PRIVATE'].map((ease) => current({ ease })),
      current().replace('{', '{"ease":1,'),
      current({ ease: 3 }).replace('"ease": 3', '"ease": 3.0'),
    ]
    expect(summarize(invalid)).toMatchObject({ valid: 0, rejected: invalid.length })
  })

  it('isolates aggregate timing and rating groups by task and eligible cohort', () => {
    const report = summarize([
      ...[32, 41, 54, 21, 83].map((elapsedSeconds, i) => current({ ease: i + 1, elapsedSeconds })),
      current({ ease: 7, elapsedSeconds: 300, outcome: 'assisted' }),
      current({ elapsedSeconds: 400, answers: { ...buyer.answers, ticket: 'close' } }),
      current({ elapsedSeconds: 500, answers: { ...buyer.answers, amount: 'unsure' } }),
      current({ elapsedSeconds: 600, answers: {}, outcome: 'technical' }),
      current({ task: 'queue', elapsedSeconds: 900, answers: { due: 'partial', rows: 'one' }, ease: 6 }),
    ])
    expect(report.rows[0]).toMatchObject({
      rated: 6,
      eligible: 9,
      medianEase: 3.5,
      medianCorrectSoloSeconds: 40,
    })
    expect(report.rows[2]).toMatchObject({
      rated: 1,
      eligible: 1,
      medianEase: null,
      medianCorrectSoloSeconds: null,
    })
    expect(formatSummary(report)).toContain('buyer | 6/9 | 3.5 | 40')
    expect(JSON.stringify(report)).not.toMatch(/300|400|500|600|900|correctSoloTimes|ratings/)
  })

  it('requires distinct response patterns even if repeated files reorder their answers', () => {
    const response = current({ ease: 7, elapsedSeconds: 425 })
    const reordered = current({
      elapsedSeconds: 425,
      ease: 7,
      answers: { transfer: 'recipient', amount: 'xlm25', ticket: 'open' },
    })
    const report = summarize([response, reordered, response, response, response])
    expect(report.rows[0]).toMatchObject({
      files: 5,
      independent: 5,
      correctIndependent: 5,
      rated: 5,
      possibleRepeats: 4,
      timePatterns: 1,
      ratingPatterns: 1,
      medianEase: null,
      medianCorrectSoloSeconds: null,
    })
    expect(formatSummary(report)).toContain('Check repeated responses')
    expect(JSON.stringify(report)).not.toMatch(/425|xlm25|recipient|ticket/)
    expect(formatSummary(report)).not.toContain('425')
  })

  it('prevents repetitions from shifting medians while preserving the attempt denominator', () => {
    const group = [1, 2, 3, 4, 5].map((ease) => current({ ease, elapsedSeconds: 10 * ease }))
    const report = summarize([
      ...group,
      ...Array(10).fill(group[4]),
      current({ outcome: 'technical', answers: {}, elapsedSeconds: null }),
      current({ outcome: 'abandoned', answers: {} }),
      current({ outcome: 'assisted' }),
    ])
    expect(report.rows[0]).toMatchObject({
      files: 18,
      independent: 15,
      assisted: 1,
      technical: 1,
      abandoned: 1,
      possibleRepeats: 10,
      timePatterns: 5,
      ratingPatterns: 5,
      medianEase: 3,
      medianCorrectSoloSeconds: 30,
    })
    expect(formatSummary(report)).toContain('buyer | 16/18 | 15/18 | 10')
  })

  it('separates mistaken reliance on an image or an edit from other scanner errors', () => {
    const example = {
      task: 'scan',
      answers: { claim: 'xlm40', returned: 'xlm25', proof: 'payout' },
      barrier: 'scan',
    }
    const report = summarize([
      current(example),
      ...['image', 'edit', 'unsure'].map((proof) =>
        current({ ...example, answers: { ...example.answers, proof } }),
      ),
      current({ ...example, answers: { ...example.answers, returned: 'xlm40' } }),
      current({ ...example, outcome: 'technical', answers: {}, elapsedSeconds: null }),
      file(example),
      file({ barrier: 'scan' }),
      current({ ...example, answers: { ...example.answers, proof: 'unknown' } }),
    ])
    expect(report).toMatchObject({ valid: 6, rejected: 3, trustsText: 2, barriers: { scan: 6 } })
    expect(report.rows.find((r) => r.task === 'scan')).toMatchObject({
      files: 6,
      independent: 5,
      correctIndependent: 1,
      technical: 1,
      wrong: 3,
      unsure: 1,
    })
    expect(formatSummary(report)).toContain('Accepted receipt text as payment evidence · 2 of 5')
    expect(formatSummary(report)).not.toContain('Incorrect buyer closures')
  })

  it('accepts the provider exercise in v2 only and excludes device checks from volunteer counts', () => {
    const data = { task: 'anchor', answers: { matched: 'xlm25', action: 'check', fees: 'none' } }
    const report = summarize([current(data), file(data), JSON.stringify({ schema: 'mirage-device-v1' })])
    expect(report).toMatchObject({ valid: 1, rejected: 2 })
    expect(report.rows.find((r) => r.task === 'anchor')).toMatchObject({ correctIndependent: 1 })
  })

  it('counts guesses separately from an explicit request for the reference', () => {
    const data = (selection: string) => ({
      task: 'trace',
      answers: { possibilities: 'two', selection, total: 'two' },
    })
    const report = summarize([
      current(data('wait')),
      current(data('last')),
      current(data('unsure')),
      file(data('wait')),
    ])
    expect(report).toMatchObject({ valid: 3, rejected: 1, assumesLink: 1 })
    expect(formatSummary(report)).toContain('Linked by amount alone · 1 of 3')
  })

  it('keeps unrated correct sessions in time statistics while suppressing tiny rating groups', () => {
    const report = summarize([
      file({ elapsedSeconds: 3 }),
      file({ elapsedSeconds: 2 }),
      current({ elapsedSeconds: 4, ease: 7 }),
      current({ elapsedSeconds: 1, ease: 6 }),
      current({ elapsedSeconds: 5, ease: 7 }),
      current({ elapsedSeconds: 6, ease: 6 }),
    ])
    expect(report.rows[0]).toMatchObject({ medianEase: null, medianCorrectSoloSeconds: 5, rated: 4 })
  })

  it('distinguishes correct batch reviews from premature closure and unresolved allocations', () => {
    const answers = { allocation: 'hold', gap: 'two', closure: 'confirm' }
    const report = summarize([
      current({ task: 'batch', answers }),
      current({ task: 'batch', answers: { ...answers, allocation: 'unsure' } }),
      current({ task: 'batch', answers: { ...answers, closure: 'close' } }),
      current({ task: 'batch', answers: { ...answers, gap: 'other' } }),
    ])
    expect(report).toMatchObject({ valid: 3, rejected: 1 })
    expect(report.rows.find((r) => r.task === 'batch')).toMatchObject({
      correctIndependent: 1,
      wrong: 1,
      unsure: 1,
    })
  })
})
