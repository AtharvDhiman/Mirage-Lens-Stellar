import { createHash } from 'node:crypto'

export const labels = ['Paid', 'Approved', 'Initiated', 'Failed', 'Reversed', 'Unclear'] as const
export type Label = (typeof labels)[number]
export type Outcome = { expected: Label; rules: string | null; assisted: string | null }

export function manifest(value: unknown) {
  const v = value as { permission: boolean; redacted: boolean; independent: boolean; labels: Label[] }
  if (
    !v ||
    v.permission !== true ||
    v.redacted !== true ||
    v.independent !== true ||
    Object.keys(v).length !== 4 ||
    !Array.isArray(v.labels) ||
    !v.labels.length ||
    v.labels.some((x) => !labels.includes(x))
  )
    throw Error('Invalid field manifest')
  return v.labels
}
export function unique(content: Buffer, seen: Set<string>) {
  const key = createHash('sha256').update(content).digest('hex')
  if (seen.has(key)) throw Error('Repeated receipt')
  seen.add(key)
}

export function measure(data: Outcome[], key: 'rules' | 'assisted') {
  const n = data.length
  if (!n) throw Error('Empty benchmark')
  let exact = 0,
    reviewNeeded = 0,
    extraReview = 0,
    falsePaid = 0,
    failed = 0,
    wrong = 0
  for (const row of data) {
    const decision = row[key]
    if (decision === null) failed++
    else if (decision === row.expected) {
      exact++
      if (decision === 'Unclear') reviewNeeded++
    } else if (decision === 'Unclear') extraReview++
    else {
      wrong++
      if (decision === 'Paid') falsePaid++
    }
  }
  return {
    n,
    exact,
    reviewNeeded,
    extraReview,
    wrong,
    falsePaid,
    failed,
    percent: Number(((100 * exact) / n).toFixed(2)),
  }
}

// Wilson score interval for a binomial proportion, conditional on independent examples.
export function breakdown(data: Outcome[], key: 'rules' | 'assisted') {
  const { n, exact } = measure(data, key)
  const percent = (v: number) => Number((100 * v).toFixed(2))
  const z = 1.95996398454
  const p = exact / n
  const center = exact + (z * z) / 2
  const radius = z * Math.sqrt(n * p * (1 - p) + (z * z) / 4)
  const recalls: number[] = []
  for (const label of labels) {
    const subset = data.filter((r) => r.expected === label)
    if (subset.length) recalls.push(subset.filter((r) => r[key] === label).length / subset.length)
  }
  const hits = data.filter((r) => r.expected === 'Paid' && r[key] === 'Paid').length
  const paid = data.filter((r) => r.expected === 'Paid').length
  const calls = data.filter((r) => r[key] === 'Paid').length
  return {
    classes: recalls.length + '/' + labels.length,
    exact95Low: percent(Math.max(0, (center - radius) / (n + z * z))),
    exact95High: percent(Math.min(1, (center + radius) / (n + z * z))),
    meanRecall:
      recalls.length === labels.length
        ? percent(recalls.reduce((a, b) => a + b, 0) / labels.length)
        : null,
    paidPrecision: calls ? percent(hits / calls) : null,
    paidRecall: paid ? percent(hits / paid) : null,
    nonPaid: n - paid,
    falsePaid: calls - hits,
  }
}
