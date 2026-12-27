import assert from 'node:assert/strict'
import { compareVersions } from '../src/scan/provider'
import { reviewRetries } from '../src/settlement/retry'
import { retryExample } from '../src/settlement/retryExample'

// Derived from public accounting cases RR03, RR04, RR06, RR08 and RR13.
// See docs/OPERATOR-EVIDENCE.md for the upstream revision and translation.
const ledger = { orderId: 'd'.repeat(64), buyer: 'demo', asset: 'XLM', returned: '0', payouts: [] }
const row = (id: string, amount: string, fee = '0') => ({ id_type: 'external', id, amount, fee })
const report = (amount: string, fee = '0', payments = [row('A', amount, fee)]) =>
  JSON.stringify({ amount_refunded: amount, amount_fee: fee, payments })
const pairs: string[][] = [
  [report('50'), report('50'), 'Repeat', '50', '0'],
  [report('40', '10'), report('40', '10'), 'Repeat', '40', '10'],
  [report('60'), report('70'), 'Amount changed', '70', '0'],
  [report('60'), report('100', '0', [row('A', '60'), row('B', '40')]), 'Reference added', '100', '0'],
  [report('12.3456788'), report('12.3456789'), 'Amount changed', '12.3456789', '0'],
]
for (const [before, after, kind, claimed, fees] of pairs) {
  const result = compareVersions(before, after, ledger)
  assert(result.ok)
  assert.equal(result.repeated ? 'Repeat' : result.changes[0].kind, kind)
  assert.equal(result.changes.length, kind === 'Repeat' ? 0 : 1)
  assert.deepEqual(result.later, { claimed, fees, linked: '0', unlinked: claimed })
}
const duplicate = report('120', '0', [row('A', '60'), row('A', '60')])
assert.equal(compareVersions(duplicate, report('70'), ledger).ok, false)
const { entries, sender, data } = retryExample()
const findings = reviewRetries(entries, sender, data)
assert.deepEqual(
  findings.map((f) => [f.entry.row, f.reason]),
  [
    [3, 'Status conflict'],
    [4, 'Related payment'],
    [5, 'Route changed'],
    [6, 'Same payment details'],
    [7, 'No match in scope'],
  ],
)
console.log('Five version pairs, one ambiguity check and five payout decisions passed.')
