// Train a compact six-class softmax model locally from the bundled examples.
// Receipt text never updates its weights or vocabulary.
import examples from './status-examples.json'
import { mixedStatus } from './claims'

type Label = keyof typeof examples
type Vector = [number, number][]
const labels = Object.keys(examples) as Label[]
const vocabulary = new Map<string, number>()
const frequency: number[] = []

export function normalizeStatus(line: string) {
  return line
    .slice(0, 500)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\?/g, ' questionmark ')
    .replace(/\bcan[’']?t\b/g, 'cannot')
    .replace(/\bwon[’']?t\b/g, 'will not')
    .replace(/\b(could|would|do|did|is|was|were|have|has|had|should)n[’']?t\b/g, '$1 not')
    .replace(/[’']/g, '')
    .replace(/\b(?:xlm|usdc|testnet|stellar|status)\b|\b[a-f0-9]{12,}\b|\b[a-z2-7]{48,}\b/g, ' ')
    .replace(/\b(?:[a-z]{2,}[01][a-z]+)\b/g, (s) => s.replaceAll('0', 'o').replaceAll('1', 'i'))
    .replace(
      /\b(?:the|this|a|an|you|we|your|my|have|has|had|was|is|been|our|to|in|for|of|at|by|from|on|it|with|dear|now|today|successfully)\b/g,
      ' ',
    )
    .replace(/[^a-z]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
}

function encode(line: string, train = false): Vector {
  const values = new Map<number, number>()
  function put(feature: string, weight: number) {
    if (train && !vocabulary.has(feature)) {
      vocabulary.set(feature, frequency.length)
      frequency.push(0)
    }
    const index = vocabulary.get(feature)
    if (index !== undefined) values.set(index, weight)
  }
  // Keep payer and beneficiary roles that would be lost by stop-word removal.
  // No account, amount or reference participates in the features.
  const sentence = line
    .slice(0, 500)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/\b(?:\d+(?:\.\d+)?\s+)?(?:xlm|usdc)(?:\s+\d+(?:\.\d+)?)?\b/g, ' ')
    .replace(/\s+/g, ' ')
  const person =
    /\b(?:customer|shopper|purchaser|recipient|buyer|beneficiary|cardholder|member|client)s?\b/
  const retailer = /\b(?:store|vendor|supplier|merchant|retailer|seller|shop|originator|sender)\b/
  const role = (name: string, match: boolean) => {
    if (match) put('role:' + name, 0.9)
  }
  const destination = sentence.match(/\b(?:into|to|in|with|on) (?:(?:the|original) )?(\w+)/)?.[1] ?? ''
  role('recipient', person.test(destination) || /^(?:you|your|me|my)$/.test(destination))
  role('retailer', retailer.test(destination))
  role('person', person.test(sentence))
  role('seller', retailer.test(sentence))
  role(
    'incoming',
    /\b(?:received|got|see|shows?|reflects?|includes?|back|hit|landed|arrived)\b/.test(sentence) &&
      /\b(?:my|your|buyer|client|customer|recipient|account|wallet|balance|you|i)\b/.test(sentence),
  )
  role('conditional', /\b(?:if|could|would|might|whether|should|maybe|possibly)\b/.test(sentence))
  const words = normalizeStatus(line).split(' ').filter(Boolean)
  for (const [i, word] of words.entries()) {
    put('w:' + word, 1)
    if (i) put('b:' + words[i - 1] + ' ' + word, 0.8)
    const marked = '^' + word + '$'
    for (let n = 3; n <= 5; n++)
      for (let j = 0; j + n <= marked.length; j++) put('c:' + marked.slice(j, j + n), 0.25)
  }
  if (train) for (const index of values.keys()) frequency[index]++
  return Array.from(values)
}

const rows = labels.flatMap((label, index) =>
  examples[label].map((text) => ({ vector: encode(text, true), index })),
)
const weights = labels.map(() => new Float64Array(frequency.length))

function normalize(vector: Vector) {
  let norm = 0
  for (const item of vector) {
    item[1] *= 1 + Math.log((rows.length + 1) / (1 + frequency[item[0]]))
    norm += item[1] ** 2
  }
  if (norm) for (const item of vector) item[1] /= Math.sqrt(norm)
  return vector
}

function logits(vector: Vector) {
  return weights.map((w) => vector.reduce((sum, [i, value]) => sum + w[i] * value, 0))
}

// Fixed shuffle for reproducible stochastic gradient descent across all classes.
for (const row of rows) normalize(row.vector)
let seed = 2026
for (let epoch = 0; epoch < 12; epoch++) {
  for (let i = rows.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const j = seed % (i + 1)
    ;[rows[i], rows[j]] = [rows[j], rows[i]]
  }
  for (const { vector, index } of rows) {
    const scores = logits(vector).map(Math.exp)
    const sum = scores.reduce((a, b) => a + b)
    weights.forEach((w, label) => {
      const step = Number(label === index) - scores[label] / sum
      for (const [i, value] of vector) w[i] += value * step
    })
  }
}

export function classifyText(raw: string) {
  const scores = logits(normalize(encode(raw)))
  // A false Paid suggestion is especially costly. Penalize it and require
  // separation from the next class. Scores are margins, not probabilities.
  scores[labels.indexOf('Paid')] -= 0.8
  const top = Math.max(...scores)
  const index = scores.indexOf(top)
  const margin = top - Math.max(...scores.filter((_, i) => i !== index))
  const winner = labels[index]
  const prediction = top <= 1 || (winner === 'Paid' && margin < 1.2) ? 'Unclear' : winner
  return { prediction, uncertain: top < 2 || margin < 1 }
}

// Deliberately separate the classifier's raw result from the presentation policy.
// Never show an ML payment assertion. Questions and contradictions need the source.
export function reviewText(raw: string) {
  const { prediction, uncertain } = classifyText(raw)
  if (
    !/\b(?:payments?|refunds?|payouts?|credits?|transfers?|xlm|usdc|reimbursement|returns?|debit|funds|transaction|wallet)\b/i.test(
      raw,
    )
  )
    return 'Unclear'
  if (
    /\b(?:approved|paid|successful|completed)\b/i.test(raw) &&
    /\b(?:failed|rejected|declined|denied)\b/i.test(raw)
  )
    return 'Unclear'
  if (
    mixedStatus(raw) ||
    uncertain ||
    prediction === 'Paid' ||
    prediction === 'Unclear' ||
    /[?]|\b(?:not|never|no|unless|if|either|or|whether|estimated|expected|promised|possible|possibly|supposed|would|should|promises|unable to verify|unpaid|unconfirmed|may|might|could|will|isn['’]?t|wasn['’]?t|hasn['’]?t|pending\s+or|cancel\s+request)\b/i.test(
      raw,
    )
  )
    return 'Unclear'
  return prediction
}
