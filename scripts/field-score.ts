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
