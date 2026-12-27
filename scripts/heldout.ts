import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { assistedStatus } from '../src/scan/assisted-status'
import { classifyText, normalizeStatus } from '../src/scan/status-model'
import examples from '../src/scan/status-examples.json'
import { parse } from '../src/scan/claims'
import { externalStage } from '../src/scan/external-stage'

const sets = {
  cases: { count: 96, digest: 'c81543f3f8c92d405e64629544a0e33aab8137663fbde7fcd96c747445d863d7' },
  transfer: { count: 72, digest: '0b913cfe12b44600a68cf3f5840d06252e150a2a922e0395e77f75084188a1f0' },
  unseen: { count: 120, digest: '06835fe913ad8ee019afe3b49209bb4145f69c53b6dd56e212bf3578074dce3e' },
} as const
const name = process.argv.includes('--unseen')
  ? 'unseen'
  : process.argv.includes('--transfer')
    ? 'transfer'
    : 'cases'
const { count: size, digest } = sets[name]
const file = readFileSync(new URL('../fixtures/dec27/' + name + '.json', import.meta.url))
const sha256 = createHash('sha256').update(file).digest('hex')
assert.equal(sha256, digest)
const rows: { text: string; label: string }[] = JSON.parse(file.toString('utf8'))
const labels = ['Paid', 'Approved', 'Initiated', 'Failed', 'Reversed', 'Review']
assert.equal(rows.length, size)
assert.equal(new Set(rows.map((r) => r.text)).size, size)
for (const label of labels) assert.equal(rows.filter((r) => r.label === label).length, size / 6)
const known = new Set(Object.values(examples).flat().map(normalizeStatus))
const trainingMatches = rows.filter((r) => known.has(normalizeStatus(r.text))).length
function evaluate(read: (line: string) => string) {
  const hits = Object.fromEntries(labels.map((label) => [label, 0]))
  let falsePaid = 0,
    extraReview = 0
  for (const { text, label } of rows) {
    const decision = read(text)
    const answer = decision === 'Unclear' ? 'Review' : decision
    if (answer === label) hits[label]++
    else if (answer === 'Paid') falsePaid++
    else if (answer === 'Review') extraReview++
  }
  const correct = Object.values(hits).reduce((n, v) => n + v, 0)
  return {
    correct,
    percent: Number(((correct * 100) / rows.length).toFixed(2)),
    falsePaid,
    extraReview,
    hits,
  }
}
// Include the external stage for display, while keeping other rails out of
// the wallet. The optional text model and its presentation gates are separate.
const printed = evaluate((text) => {
  const status = parse(text).status
  return status === 'Other rail' ? (externalStage(text) ?? 'Other rail') : status
})
const assisted = evaluate(assistedStatus)
const model = evaluate((text) => classifyText(text).prediction)
console.log(
  JSON.stringify({ sha256, n: rows.length, trainingMatches, printed, assisted, model }, null, 2),
)

// Once a set has been scored, keep the published reader as a regression floor.
// A higher total must never conceal a drop in credit recall or a false credit.
if (process.argv.includes('--check')) {
  const record = JSON.parse(
    readFileSync(new URL('../evidence/reader/dec27.json', import.meta.url), 'utf8'),
  )[name]
  const reference = record.afterDisclosure ?? record.blind
  assert.equal(reference.sha256, sha256)
  assert.equal(trainingMatches, 0, 'Evaluation messages overlap the training data')
  for (const [key, result] of Object.entries({ printed, assisted })) {
    assert.equal(result.falsePaid, 0, name + ' ' + key + ' false credit')
    assert.ok(result.hits.Paid >= reference[key].hits.Paid, name + ' ' + key + ' missed credits')
    assert.ok(result.correct >= reference[key].correct, name + ' ' + key + ' fewer correct labels')
  }
}
