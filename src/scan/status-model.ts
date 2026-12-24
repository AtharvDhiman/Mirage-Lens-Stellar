// A small supervised nearest-neighbour text model for opt-in review.
// Learn document frequencies exclusively from the labelled English training set.
// Never index a customer's line, retain queries or let predictions change evidence.
import examples from './status-examples.json'
import { mixedStatus } from './claims'

type Label = keyof typeof examples
type Vector = Map<string, number>

export function normalizeStatus(line: string) {
  return line
    .slice(0, 500)
    .normalize('NFKC')
    .toLowerCase()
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

function features(text: string) {
  const vector: Vector = new Map()
  const words = text.split(' ').filter(Boolean)
  for (const [i, word] of words.entries()) {
    vector.set('w:' + word, 2)
    if (i) vector.set('b:' + words[i - 1] + ' ' + word, 1.5)
    const marked = '^' + word + '$'
    for (let n = 3; n <= 5; n++)
      for (let j = 0; j + n <= marked.length; j++) vector.set('c:' + marked.slice(j, j + n), 0.45)
  }
  return vector
}

const rows = (Object.keys(examples) as Label[]).flatMap((label) =>
  examples[label].map((line) => ({ label, vector: features(normalizeStatus(line)) })),
)
const df: Vector = new Map()
for (const { vector } of rows) for (const key of vector.keys()) df.set(key, 1 + (df.get(key) ?? 0))

function weight(v: Vector) {
  let norm = 0
  for (const [key, tf] of v) {
    const freq = df.get(key) ?? 0
    // Include unseen features in the norm so random text does not look familiar.
    const value = tf * (1 + Math.log((rows.length + 1) / (1 + freq)))
    v.set(key, value)
    norm += value * value
  }
  if (norm) for (const [k, val] of v) v.set(k, val / Math.sqrt(norm))
  return v
}
for (const row of rows) weight(row.vector)

function similarity(query: Vector, v: Vector) {
  let sum = 0
  for (const [key, value] of v) sum += value * (query.get(key) ?? 0)
  return sum
}

export function classifyText(raw: string) {
  const query = weight(features(normalizeStatus(raw)))
  const neighbours = rows
    .map(({ label, vector }) => ({ label, similarity: similarity(query, vector) }))
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 5)
  const votes = new Map<Label, number>()
  for (const n of neighbours) votes.set(n.label, (votes.get(n.label) ?? 0) + n.similarity ** 4)
  const ranking = [...votes].sort((a, b) => b[1] - a[1])
  const [winner, score] = ranking[0]
  const prediction = score === 0 ? 'Unclear' : winner
  const top = neighbours[0].similarity
  const uncertain = top < 0.37 || (ranking[1]?.[1] ?? 0) > score * 0.6
  return { prediction, uncertain }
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
    /[?]|\b(?:not|never|no|unless|if|either|or|unpaid|unconfirmed|may|might|could|will|isn['’]?t|wasn['’]?t|hasn['’]?t|pending\s+or|cancel\s+request)\b/i.test(
      raw,
    )
  )
    return 'Unclear'
  return prediction
}
