const statuses = ['Paid', 'Approved', 'Initiated', 'Failed', 'Reversed', 'Unclear'] as const

// Constrain generation and separately reject incomplete or malformed runtime outputs.
export const grammar = 'root ::= ' + statuses.map((label) => JSON.stringify(label)).join(' | ')

export function readVisionStatus(response: unknown) {
  if (!response || typeof response !== 'object' || !('choices' in response)) return
  const { choices } = response
  if (!Array.isArray(choices) || choices.length !== 1) return
  const choice = choices[0]
  if (
    choice?.finish_reason !== 'stop' ||
    choice.message?.role !== 'assistant' ||
    choice.message?.tool_calls?.length
  )
    return
  const answer = choice.message?.content
  if (typeof answer !== 'string' || answer.length > 24) return
  return statuses.find((status) => status === answer.trim())
}

// A well-formed model label can still misread a denial as a payment.
// Require visual review for every positive payment suggestion.
export function visionFeedback(response: unknown) {
  const result = readVisionStatus(response)
  if (!result) return { problem: 'Model answer rejected. Inspect the crop manually.' }
  if (result === 'Paid')
    return {
      problem:
        'Manual review required. A model can mistake a denial for a payment. Check the printed status and the ledger.',
    }
  return { result }
}
