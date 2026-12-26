export const pilotSchema = 'mirage-pilot-v1'
export const fields = {
  context: {
    question: 'Which visit is this?',
    choices: { first: 'First visit', repeat: 'Returning visit', practice: 'Practice or project team' },
  },
  role: {
    question: 'Which role fits you?',
    choices: {
      merchant: 'Merchant operations',
      wallet: 'Wallet operations',
      support: 'Payment support',
      other: 'Other or prefer not to say',
    },
  },
  workflow: {
    question: 'How do you review payouts today?',
    choices: {
      manual: 'Spreadsheet or explorer',
      dashboard: 'Provider dashboard',
      internal: 'Internal tool or API',
      none: 'No payout reviews',
      other: 'Other or unsure',
    },
  },
  outcome: {
    question: 'What happened during this visit?',
    choices: {
      complete: 'Finished a review',
      stopped: 'Stopped early',
      technical: 'Technical problem',
      nofit: 'Does not fit my workflow',
      untried: 'Did not try it',
    },
  },
  friction: {
    question: 'What was the biggest obstacle?',
    choices: {
      export: 'Preparing the files',
      mapping: 'Finding payment references',
      integration: 'Integrating existing tools',
      privacy: 'Data sharing concerns',
      evidence: 'Understanding evidence',
      network: 'Testnet access',
      none: 'None',
      other: 'Other or unsure',
    },
  },
  pilot: {
    question: 'Could your team try a small Testnet pilot?',
    choices: { yes: 'Yes', approval: 'Needs approval', unsure: 'Unsure', no: 'No' },
  },
  repeat: {
    question: 'Would you use this for another batch?',
    choices: { yes: 'Yes', unsure: 'Unsure', no: 'No', na: 'Not applicable' },
  },
} as const
export type Field = keyof typeof fields
export const keys = Object.keys(fields) as Field[]
export type Feedback = { schema: typeof pilotSchema } & {
  [K in Field]: keyof (typeof fields)[K]['choices']
}
export const responseLimit = 2048

// Restrict local files and any optional public wording to the same small vocabulary.
export function feedback(answers: Partial<Record<Field, string>>): Feedback | undefined {
  if (
    !keys.every((k) => typeof answers[k] === 'string' && Object.hasOwn(fields[k].choices, answers[k]!))
  )
    return
  const selected = Object.fromEntries(keys.map((k) => [k, answers[k]]))
  return { schema: pilotSchema, ...selected } as Feedback
}

export function parseFeedback(text: string) {
  if (text.length > responseLimit) return
  try {
    const data = JSON.parse(text)
    // These exported keys and values never require spaces, escapes or duplicate fields.
    if (
      data?.schema !== pilotSchema ||
      Object.keys(data).length !== keys.length + 1 ||
      JSON.stringify(data) !== text.replace(/[ \t\n\r]/g, '')
    )
      return
    return feedback(data)
  } catch {
    return
  }
}

export function publicFeedback(row: Feedback) {
  return [
    'Stellar Testnet pilot feedback',
    ...keys.map((k) => {
      const labels: Record<string, string> = fields[k].choices
      return fields[k].question + ' ' + labels[row[k]]
    }),
  ].join('\n')
}

export function group(row: Feedback) {
  if (row.context === 'practice') return 'practice'
  if (row.role === 'other') return 'unrelated'
  return row.context
}
