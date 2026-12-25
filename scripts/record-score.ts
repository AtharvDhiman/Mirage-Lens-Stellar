import { createHash } from 'node:crypto'

const groups = {
  history: ['Refund entry', 'No refund visible'],
  reimbursement: ['Paid', 'Approved', 'Pending', 'Rejected'],
} as const
export type Group = keyof typeof groups
export type RecordOutcome = { expected: string; observed: string | null; image: string | null }
export function cases(value: unknown) {
  const m = value as { source: string; redacted: boolean; task: Group; labels: string[] }
  if (
    !m ||
    m.source !== 'public' ||
    m.redacted !== true ||
    Object.keys(m).length !== 4 ||
    !Object.hasOwn(groups, m.task) ||
    !Array.isArray(m.labels) ||
    m.labels.length < 1 ||
    m.labels.length > 2000 ||
    m.labels.some((label) => !(groups[m.task] as readonly string[]).includes(label))
  )
    throw Error('Invalid record manifest')
  return { task: m.task, labels: m.labels }
}
export function imageId(image: Buffer) {
  return createHash('sha256').update(image).digest('hex')
}
export function summarizeRecords(task: Group, rows: RecordOutcome[]) {
  const positive = groups[task][0]
  const score = (all: RecordOutcome[]) => {
    const available = all.filter((r) => r.image !== null)
    const matches = available.filter((r) => r.expected === r.observed).length
    const positives = available.filter((r) => r.expected === positive)
    const hits = positives.filter((r) => r.observed === positive).length
    const falsePositive = available.filter(
      (r) => r.expected !== positive && r.observed === positive,
    ).length
    const rate = (a: number, b: number) => (b ? Number(((a * 100) / b).toFixed(2)) : null)
    return {
      selected: all.length,
      unavailable: all.length - available.length,
      scanned: available.length,
      correct: matches,
      unresolved: available.filter((r) => r.observed === null || r.observed === 'Review').length,
      percent: rate(matches, available.length),
      allSelectedPercent: rate(matches, all.length),
      positive,
      hits,
      falsePositive,
      precision: rate(hits, hits + falsePositive),
      recall: rate(hits, positives.length),
    }
  }
  const seen = new Map<string, RecordOutcome>()
  for (const r of rows)
    if (r.image) {
      const existing = seen.get(r.image)
      // An identical picture with different labels cannot establish either outcome.
      if (existing && existing.expected !== r.expected) throw Error('Ambiguous reference')
      if (!existing) seen.set(r.image, r)
    }
  return {
    all: score(rows),
    distinctImages: score([...seen.values()]),
    byClass: Object.fromEntries(
      groups[task].map((s) => [s, score(rows.filter((r) => r.expected === s))]),
    ),
  }
}
