// One archived Testnet transaction, fictional tickets, deliberately chosen
// edge cases. These are decision rules, not measurements of competing products
// or the frequency of errors, adoption or time saved on customer data.
import assert from 'node:assert/strict'
import { transaction, operations } from '../evidence/settlement/batch.json'
import { parseBatch, type Batch, type Ticket } from '../src/settlement/input'
import { decodePayment, type RailPayment } from '../src/settlement/rail'
import { review } from '../src/settlement/review'

assert.equal(process.argv.length, 2, 'Run without arguments')
let calls = 0
globalThis.fetch = async () => {
  calls++
  throw Error('Expected an offline run')
}

// Check the archive against the independently specified payout schedule before
// using its references. Slots below are one-based, in envelope order.
const hash = 'ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77'
const sender = 'GD2BEN6VYG4FICPHG5T52K3UVCHLIT4ZXLNHXMYTJ2IFSPWOMNE24JTY'
const recipients = {
  A: 'GCMMZDCMC4ZQ57LUTF2K2Q5U742G4NDW2JYPREW7SYLYU5HSZCIYPL2S',
  B: 'GBHUFYKA7VULE7HYDITK6PQCJUSOIBHFJZM4MBWCGMC4XFPOWXJAJYCG',
}
const schedule = [
  ['A', 7],
  ['A', 3],
  ['B', 7],
  ['A', 7],
  ['B', 2],
  ['A', 4],
] as const
const id = (slot: number) => String(27725474184568832n + BigInt(slot))
const verified = operations.map((op) => decodePayment(op, transaction))
assert.deepEqual(
  verified,
  schedule.map(([to, value], index) => ({
    hash,
    operation: id(index + 1),
    from: sender,
    to: recipients[to],
    amount: BigInt(value) * 10000000n,
    code: 'XLM',
    issuer: '',
    ledger: 6455340,
  })),
)

// Each scenario is a separate import. Expected labels are fixed here, never
// inferred from reviewed rows. Shared claims require both tickets to be held.
const matched = 'Amount matched'
type Claim = [
  recipient: keyof typeof recipients,
  expected: number,
  slots: number[],
  label: string,
  hash?: string,
]
type Scenario = { name: string; claims: Claim[]; omit?: number; bad?: number }
const scenarios: Scenario[] = [
  {
    name: 'Equal amounts, distinct operations',
    claims: [
      ['A', 7, [1], matched],
      ['A', 7, [4], matched],
      ['B', 7, [3], matched],
    ],
  },
  {
    name: 'Two split payouts',
    claims: [
      ['A', 10, [1, 2], matched],
      ['B', 9, [3, 5], matched],
    ],
  },
  {
    name: 'Single payments',
    claims: [
      ['A', 3, [2], matched],
      ['B', 2, [5], matched],
      ['A', 4, [6], matched],
    ],
  },
  {
    name: 'Reused operation and unaffected ticket',
    claims: [
      ['B', 7, [3], 'Shared operation'],
      ['B', 7, [3], 'Shared operation'],
      ['A', 7, [4], matched],
    ],
  },
  {
    name: 'Missing first of two equal payments',
    omit: 1,
    claims: [
      ['A', 7, [1], 'Unverified'],
      ['A', 7, [4], matched],
    ],
  },
  { name: 'Different recipient, same amount', claims: [['A', 7, [3], 'Wrong recipient']] },
  { name: 'Other slot holds the requested total', claims: [['A', 7, [2], 'Below expected']] },
  { name: 'Incomplete split', claims: [['B', 9, [3], 'Below expected']] },
  { name: 'Unknown transaction', claims: [['A', 7, [1], 'Unverified', '0'.repeat(64)]] },
  { name: 'No reference', claims: [['A', 3, [], 'No reference']] },
  { name: 'Evidence inconsistent with envelope', bad: 5, claims: [['B', 2, [5], 'Unverified']] },
  { name: 'Repeated row within one ticket', claims: [['A', 14, [1, 1], 'Shared operation']] },
]

function inputs({ claims, omit, bad }: Scenario) {
  const tickets = ['ticket,sender,recipient,asset,issuer,expected']
  const links = ['ticket,transaction,operation']
  const labels = new Map<string, string>()
  for (const [i, [to, total, slots, label, ref = hash]] of claims.entries()) {
    const name = 'T' + (i + 1)
    tickets.push([name, sender, recipients[to], 'XLM', '', total].join(','))
    labels.set(name, label)
    for (const slot of slots) links.push([name, ref, 'op_' + id(slot)].join(','))
  }
  if (bad) {
    const altered = { ...operations[bad - 1], amount: '99.0000000' }
    assert.throws(() => decodePayment(altered, transaction))
  }
  const available = verified.filter((_, i) => i + 1 !== omit && i + 1 !== bad)
  return { batch: parseBatch(tickets.join('\n'), links.join('\n')), labels, available }
}
// Every method receives the same accepted evidence. A hash is present only
// when at least one supported successful payment survives for that transaction.
function baselines(ticket: Ticket, batch: Batch, available: RailPayment[]) {
  const links = batch.links.filter((l) => l.ticket === ticket.ticket)
  const candidates = available.filter((p) => links.some((l) => l.hash === p.hash))
  const parties = candidates.filter(
    (p) =>
      p.from === ticket.from &&
      p.to === ticket.to &&
      p.code === ticket.code &&
      p.issuer === ticket.issuer,
  )
  const exact = parties.filter((p) =>
    links.some((l) => l.hash === p.hash && l.operation === p.operation),
  )
  return {
    hashOnly: links.length > 0 && links.every((l) => candidates.some((p) => p.hash === l.hash)),
    singlePayment: parties.some((p) => p.amount === ticket.expected),
    isolatedTicket:
      exact.length === links.length && exact.reduce((sum, p) => sum + p.amount, 0n) === ticket.expected,
  }
}

function evaluate(batch: Batch, available: RailPayment[], labels: Map<string, string>) {
  const decisions = review(batch, available)
  assert.equal(decisions.length, labels.size)
  const output = new Map<string, ReturnType<typeof baselines> & { batchReview: boolean }>()
  for (const ticket of batch.tickets) {
    const found = decisions.filter((r) => r.ticket.ticket === ticket.ticket)
    assert.equal(found.length, 1)
    assert.equal(found[0].state, labels.get(ticket.ticket), 'Unexpected outcome for ' + ticket.ticket)
    output.set(ticket.ticket, {
      ...baselines(ticket, batch, available),
      batchReview: found[0].state === matched,
    })
  }
  assert.equal(output.size, labels.size)
  return output
}

const blank = () => ({ correct: 0, falseMatches: 0, unnecessaryReviews: 0 })
const scores = {
  hashOnly: blank(),
  singlePayment: blank(),
  isolatedTicket: blank(),
  batchReview: blank(),
}
let positives = 0,
  negatives = 0,
  orderChecks = 0
for (const scenario of scenarios) {
  const { batch, available, labels } = inputs(scenario)
  const result = evaluate(batch, available, labels)
  // Each input order varies independently. Do not add these repeats to totals.
  for (let mask = 1; mask < 8; mask++) {
    const reordered = {
      tickets: mask & 1 ? [...batch.tickets].reverse() : batch.tickets,
      links: mask & 2 ? [...batch.links].reverse() : batch.links,
    }
    assert.deepEqual(
      evaluate(reordered, mask & 4 ? [...available].reverse() : available, labels),
      result,
      scenario.name,
    )
    orderChecks++
  }
  for (const [name, row] of result) {
    const positive = labels.get(name) === matched
    if (positive) positives++
    else negatives++
    for (const key of Object.keys(scores) as (keyof typeof scores)[]) {
      if (row[key] === positive) scores[key].correct++
      else if (row[key]) scores[key].falseMatches++
      else scores[key].unnecessaryReviews++
    }
  }
}

assert.deepEqual([scenarios.length, positives, negatives, orderChecks, calls], [12, 10, 10, 84, 0])
for (const result of Object.values(scores))
  assert.equal(result.correct + result.falseMatches + result.unnecessaryReviews, positives + negatives)
console.log(
  JSON.stringify(
    {
      scope:
        'Controlled offline comparison on one Testnet transaction. No customer or competitor outcomes.',
      batches: scenarios.length,
      positives,
      negatives,
      orderChecks,
      scores,
    },
    null,
    2,
  ),
)
