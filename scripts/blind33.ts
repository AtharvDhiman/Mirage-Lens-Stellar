import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { parse, reviewableWording } from '../src/scan/claims'
import { classifyText, normalizeStatus, reviewText } from '../src/scan/status-model'
import { externalStage } from '../src/scan/external-stage'
import training from '../src/scan/status-examples.json'

// Both revisions must read these exact bytes. No trial removes misses,
// changes the class vocabulary or passes the expected answer into a reader.
const transfer = process.argv.includes('--transfer')
const size = transfer ? 72 : 96
const count = transfer ? 72 : 14
const frozen = transfer
  ? 'cf582c293b0f4f4629d77c8e4029884b0acd354e6fafc98a33b8b14e852c6894'
  : 'fda747ee3a28e6cf8b7d7c18b26f01efa8a6d33f9f893012d4e739cee0d822de'
const labels = ['Paid', 'Approved', 'Initiated', 'Failed', 'Reversed', 'Unclear'] as const
type Label = (typeof labels)[number]
type Row = { id: string; source: string; text: string; expected: Label }
type Reader = (line: string) => string
const bytes = readFileSync(
  new URL(
    transfer ? '../fixtures/blind33/transfer.json' : '../fixtures/blind33/cases.json',
    import.meta.url,
  ),
)
const lock = transfer
  ? { sha256: frozen, rows: size }
  : JSON.parse(readFileSync(new URL('../fixtures/blind33/lock.json', import.meta.url), 'utf8'))
assert.equal(createHash('sha256').update(bytes).digest('hex'), frozen, 'Holdout bytes changed')
assert.equal(lock.sha256, frozen)
const rows: Row[] = JSON.parse(bytes.toString('utf8'))
assert.equal(rows.length, size)
assert.equal(lock.rows, rows.length)
assert.equal(new Set(rows.map((row) => row.id)).size, size)
assert.equal(new Set(rows.map((row) => row.text)).size, size)
assert.equal(new Set(rows.map((row) => row.source)).size, count)
for (const label of labels) assert.equal(rows.filter((row) => row.expected === label).length, size / 6)

// Mirrors the "incl. external wording" column in scripts/status-score.ts.
// The experimental reader is scored separately and never substituted here.
const primary: Reader = (line) => {
  const status = parse(line).status
  if (status === 'Other rail') return externalStage(line) ?? 'Other rail'
  return status === 'Unclear' && reviewableWording(line) ? reviewText(line) : status
}
const raw: Reader = (line) => classifyText(line).prediction
const examples = new Set(Object.values(training).flat().map(normalizeStatus))
const unseen = rows.map(({ text }) => !examples.has(normalizeStatus(text)))
const candidatePath = new URL('../src/scan/assisted-status.ts', import.meta.url)
const candidate: Reader | undefined = existsSync(candidatePath)
  ? (await import(candidatePath.href)).assistedStatus
  : undefined
if (existsSync(candidatePath)) assert.equal(typeof candidate, 'function', 'Expected assistedStatus')

function evaluate(reader: Reader) {
  const answers = rows.map(({ text }) => reader(text))
  assert(
    answers.every((a) => typeof a === 'string' && a.length > 0),
    'Incomplete prediction',
  )
  function subset(dropTrainingMatches: boolean) {
    let n = 0,
      correct = 0,
      neededReview = 0,
      extraReview = 0,
      wrong = 0,
      falsePaid = 0,
      paidExpected = 0,
      paidFound = 0
    for (const [i, { expected }] of rows.entries()) {
      if (dropTrainingMatches && !unseen[i]) continue
      n++
      const answer = answers[i]
      if (expected === 'Paid') paidExpected++
      if (answer === 'Unclear') {
        if (expected === 'Unclear') neededReview++
        else extraReview++
      } else if (answer === expected) {
        correct++
        if (expected === 'Paid') paidFound++
      } else {
        wrong++
        if (answer === 'Paid') falsePaid++
      }
    }
    const exact = correct + neededReview
    assert.equal(exact + wrong + extraReview, n)
    return {
      n,
      exact,
      percent: n ? Number(((100 * exact) / n).toFixed(2)) : null,
      correct,
      neededReview,
      extraReview,
      wrong,
      paidExpected,
      paidFound,
      nonPaid: n - paidExpected,
      falsePaid,
    }
  }
  return { ...subset(false), excludingTrainingMatches: subset(true) }
}
console.log(
  JSON.stringify(
    {
      sha256: frozen,
      sourceThemes: transfer ? undefined : 14,
      trainingMatches: unseen.filter((x) => !x).length,
      primary: evaluate(primary),
      raw: evaluate(raw),
      candidate: candidate ? evaluate(candidate) : undefined,
    },
    null,
    2,
  ),
)
