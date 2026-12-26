import { printedStage } from './printed-stage'
import type { Badge, Box } from './badge'
import { activityDetails } from './activity'
import { features, terms, type Term } from './context-features'
import weights from './context-weights.json'

// Identify the printed call only. Similar function names can occur on unrelated contracts.
// Ignore fee descriptions and "refund policy" links in the explorer footer.
export function explorerCall(raw: string) {
  const text = raw.slice(0, 100000).toLowerCase()
  if (
    !/\bstellar[^a-z0-9\n]{0,8}expert\b/.test(text) ||
    !/\btransaction\b/.test(text) ||
    !/\b(?:summary|signatures)\b/.test(text)
  )
    return
  const calls = text.match(/\binvoked\s+contract\b/g) ?? []
  const outcomes = [...text.matchAll(/\bstatus\b[^a-z\n]{0,12}(successful|failed|pending)\b/g)]
  if (outcomes.length !== 1 || calls.length > 1) return 'Unclear'
  if (outcomes[0][1] === 'failed') return 'Failed'
  if (outcomes[0][1] === 'pending') return 'Pending'
  if (!calls.length) return 'Other'
  const functions = [
    ...text.matchAll(/\b(buy|approve[ _]+refund|pay[ _]+part|transfer|transfer_from)\s*\(/g),
  ]
  if (functions.length !== 1 || functions[0].index! < text.search(/\binvoked\s+contract\b/))
    return 'Unclear'
  const name = functions[0][1]
  if (name.startsWith('transfer')) return 'Other'
  if (name === 'buy') return 'Purchase'
  return name.startsWith('approve') ? 'Approval' : 'Installment'
}

export function receiptContext(raw: string) {
  const result = {} as Record<Term, boolean>
  for (const term of terms) {
    const x = features(raw, term)
    const logit = weights[term].reduce((v, w, i) => v + x[i] * w, 0)
    // Require a word, a near match, or two fragments. Surrounding vocabulary alone
    // (e.g. "cash" or "total") cannot imply that the word was printed.
    const lexical = x.slice(1, 7).some(Boolean) || x.slice(7, -6).filter(Boolean).length >= 2
    result[term] = lexical && logit > 0
  }
  const operation = explorerCall(raw)
  const activity = activityDetails(raw, result.refund)
  const history = activity?.history
  const stage = operation || history ? undefined : printedStage(raw, result.refund)
  return { ...result, operation, history, stage, ...(activity ? { activity } : {}) }
}
export type Context = ReturnType<typeof receiptContext> & {
  enhanced?: Term[]
  badge?: Badge
  labelCrop?: Box & { confidence: number; text: string }
}

export function withExtraClues(first: Context | undefined, alternate: string): Context | undefined {
  const next = receiptContext(alternate)
  if (first?.operation || next.operation) return first
  const enhanced = terms.filter((k) => {
    if (!next[k] || first?.[k]) return false
    if (k !== 'change') return true
    // A second pass can collect ANG and NGE from unrelated product lines.
    // Require a near match, four consecutive letters or checkout context.
    const x = features(alternate, k)
    const triples = k.length - 2
    return x.slice(1, 7).some(Boolean) || x.slice(7 + triples).some(Boolean)
  })
  if (!enhanced.length) return first
  const signals: Context = { ...(first ?? receiptContext('')), enhanced }
  for (const term of enhanced) signals[term] = true
  return signals
}
