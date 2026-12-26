import { parse, reviewableWording } from '../src/scan/claims'
import { classifyText, normalizeStatus, reviewText } from '../src/scan/status-model'
import { externalStage } from '../src/scan/external-stage'
import { assistedStatus } from '../src/scan/assisted-status'
import training from '../src/scan/status-examples.json'
import { readFileSync } from 'node:fs'
const suites = {
  mixed: 'mixed144',
  channels: 'channels180',
  statements: 'statements120',
  notices: 'notices120',
  varied: 'varied120',
  december: 'frozen-dec26',
  fresh: 'novel96',
  transfer: 'transfer72',
  development: 'holdout',
  validation: 'blind',
  previous: 'final',
  challenge: 'unseen',
  locked: 'locked120',
} as const
const args = process.argv.slice(2).filter((v) => v !== '--')
const suite = args[0]?.replace(/^--/, '') ?? 'locked'
if (args.length > 1 || !Object.hasOwn(suites, suite)) throw Error('Choose one known status benchmark.')
const file = suites[suite as keyof typeof suites]
export const holdout: [string, string][] = JSON.parse(
  readFileSync('fixtures/status/' + file + '.json', 'utf8'),
)
console.log(
  file === 'mixed144'
    ? '144 synthetic refund messages across three payment methods'
    : file === 'channels180'
      ? '180 synthetic bank, card and wallet messages'
      : file === 'statements120'
        ? '120 synthetic refund statements · reviewed regression set'
        : file === 'notices120'
          ? '120 synthetic payment notifications · reviewed regression set'
          : file === 'varied120'
            ? '120 varied synthetic messages · reviewed after first run'
            : file === 'frozen-dec26'
              ? '120 synthetic messages from the first reader freeze · regression set'
              : file === 'novel96'
                ? '96 synthetic examples written after the parser update'
                : file === 'transfer72'
                  ? '72 synthetic examples written after the model was frozen'
                  : file === 'locked120'
                    ? '120 synthetic regression examples'
                    : 'Reviewed development set · ' + file,
)

export function score(lines: string[]) {
  const examples = new Set(Object.values(training).flat().map(normalizeStatus))
  const overlaps = holdout.map(([input]) => examples.has(normalizeStatus(input)))
  if (lines.length !== holdout.length) throw Error('Incomplete holdout')
  const labels = Object.keys(training)
  if (
    labels.some(
      (label) =>
        holdout.filter(([, expected]) => expected === label).length !== holdout.length / labels.length,
    )
  )
    throw Error('Wrong label counts')
  const summary = (method: (line: string) => string, subset = false) => {
    let correct = 0,
      wrong = 0,
      extraReview = 0,
      neededReview = 0,
      falsePaid = 0,
      n = 0
    for (const [i, line] of lines.entries()) {
      if (subset && overlaps[i]) continue
      const expected = holdout[i][1]
      const answer = method(line)
      n++
      if (answer === 'Unclear') {
        if (expected === 'Unclear') neededReview++
        else extraReview++
      } else if (answer === expected) correct++
      else {
        wrong++
        if (answer === 'Paid') falsePaid++
      }
    }
    return { n, correct, neededReview, extraReview, wrong, falsePaid, exact: correct + neededReview }
  }
  const raw = (line: string) => classifyText(line).prediction
  const rules = (line: string) => parse(line).status
  const hybrid = (line: string) =>
    rules(line) === 'Unclear' && reviewableWording(line) ? reviewText(line) : rules(line)
  // Keep the original strict metric intact. A separate printed-language
  // comparison includes the external-only note shown next to the OCR line.
  const wording = (line: string) =>
    rules(line) === 'Other rail' ? (externalStage(line) ?? 'Other rail') : hybrid(line)
  console.table({
    rules: summary(rules),
    'text ML (raw)': summary(raw),
    'opt-in after uncertain rules': summary(hybrid),
    'raw ML, unseen wording': summary(raw, true),
    'assisted, unseen wording': summary(hybrid, true),
    'incl. external wording': summary(wording),
    'incl. external, unseen': summary(wording, true),
    'all eligible suggestions': summary(assistedStatus),
    'eligible, unseen wording': summary(assistedStatus, true),
  })
}
