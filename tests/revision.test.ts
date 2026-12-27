import { expect, it } from 'vitest'
import { formatAmount } from '../src/chain'
import type { Ledger } from '../src/scan/claims'
import { compareVersions, reportLimit } from '../src/scan/provider'
import { replay, validateBundle } from '../src/verify'
import xlm from '../evidence/testnet/bundle.json'

const archive = replay(validateBundle(JSON.stringify(xlm)), 0)
const payouts = archive.rows.flatMap(({ status, proof }) =>
  status === 'Included' && proof
    ? [{ hash: proof.hash, amount: formatAmount(proof.amount), ledger: proof.ledger, part: proof.part }]
    : [],
)
const ledger: Ledger = {
  orderId: archive.order.id,
  buyer: archive.order.buyer,
  returned: archive.returned === null ? null : formatAmount(archive.returned),
  asset: 'XLM',
  payouts,
}
const paid = { id_type: 'stellar', id: payouts[0].hash, amount: '25', fee: '0.5' }
const other = { id_type: 'external', id: 'Code-A', amount: '60', fee: '1' }
const report = (payments: unknown[], amount_refunded: string, amount_fee: string) =>
  JSON.stringify({ amount_refunded, amount_fee, payments })
const one = (row: typeof paid) => report([row], row.amount, row.fee)
const current = one(paid)

it('changes the reported support for one archived transfer without changing the ledger', () => {
  const before = structuredClone(ledger)
  const result = compareVersions(one({ ...paid, amount: '20' }), current, ledger)
  expect(result).toMatchObject({
    ok: true,
    repeated: false,
    unchanged: 0,
    earlier: { claimed: '20', fees: '0.5', linked: '0', unlinked: '20' },
    later: { claimed: '25', fees: '0.5', linked: '25', unlinked: '0' },
    changes: [
      {
        kind: 'Amount changed',
        from: { support: 'Amount differs' },
        to: { support: 'Reference agrees' },
      },
    ],
  })
  expect(JSON.stringify(result)).not.toContain(paid.id)
  expect(ledger.returned).toBe('25')
  expect(ledger).toEqual(before)
})

it('keeps a correction from 60 to 70 and subsequent repeats separate, even with fees', () => {
  const later = one({ ...other, amount: '70' })
  const result = compareVersions(one(other), later, ledger)
  expect(result).toMatchObject({
    earlier: { claimed: '60', fees: '1', linked: '0' },
    later: { claimed: '70', fees: '1', linked: '0' },
    changes: [{ kind: 'Amount changed', from: { amount: '60' }, to: { amount: '70' } }],
  })
  expect(JSON.stringify(result)).not.toContain(other.id)
  expect(compareVersions(later, later, ledger)).toMatchObject({
    repeated: true,
    unchanged: 1,
    changes: [],
    later: { claimed: '70', fees: '1' },
  })
})

it('ignores ordering, hash casing and decimal padding while keeping the two rails distinct', () => {
  const a = report([paid, other], '85', '1.5')
  const b = report(
    [other, { ...paid, id: paid.id.toUpperCase(), amount: '25.0', fee: '0.5000000' }],
    '85.0',
    '1.5',
  )
  expect(compareVersions(a, b, ledger)).toMatchObject({
    repeated: true,
    unchanged: 2,
    changes: [],
    later: { linked: '25', unlinked: '60' },
  })
  const changed = one({ ...paid, id_type: 'external' })
  expect(compareVersions(current, changed, ledger)).toMatchObject({
    repeated: false,
    earlier: { linked: '25' },
    later: { linked: '0' },
    changes: [
      { kind: 'Reference removed', from: { rail: 'stellar' } },
      { kind: 'Reference added', to: { rail: 'external' } },
    ],
  })
  const separate = report([paid, { ...paid, id_type: 'external' }], '50', '1')
  expect(compareVersions(separate, separate, ledger)).toMatchObject({
    unchanged: 2,
    later: { linked: '25' },
  })
})

it('maps reordered rows by reference, respecting case for external codes and tracking both row numbers', () => {
  const a = report([paid, other], '85', '1.5')
  const b = report(
    [
      { ...other, id: 'code-a' },
      { ...paid, fee: '1' },
    ],
    '85',
    '2',
  )
  expect(compareVersions(a, b, ledger)).toMatchObject({
    unchanged: 0,
    changes: [
      { kind: 'Fee changed', from: { row: 1 }, to: { row: 2 } },
      { kind: 'Reference removed', from: { row: 2 } },
      { kind: 'Reference added', to: { row: 1 } },
    ],
  })
})

it.each([
  ['25', '0.5000001', 'Fee changed', '25'],
  ['25.0000001', '0.5', 'Amount changed', '0'],
  ['24.9999999', '0.4999999', 'Amount and fee changed', '0'],
])('distinguishes one stroop at %s with fee %s', (amount, fee, kind, linked) => {
  expect(compareVersions(current, one({ ...paid, amount, fee }), ledger)).toMatchObject({
    repeated: false,
    later: { claimed: amount, fees: fee, linked },
    changes: [{ kind }],
  })
})

it('withholds the entire comparison for duplicates on either rail or conflicting totals in either version', () => {
  for (const [input, reason] of [
    [report([paid, { ...paid, id: paid.id.toUpperCase() }], '50', '1'), 'Duplicate reference'],
    [report([other, other], '120', '2'), 'Duplicate reference'],
    [report([paid], '25.0000001', '0.5'), 'Totals disagree'],
    [report([paid], '25', '0.4999999'), 'Totals disagree'],
    [report([{ ...other, amount: '40', fee: '10' }], '50', '10'), 'Totals disagree'],
    [current.padEnd(reportLimit + 1), 'Check the refunds'],
    [current.replace('{', '{"amount_refunded":"25",'), 'Check the refunds'],
    [one({ ...paid, id: paid.id.slice(1) }), 'Check the refunds'],
  ]) {
    for (const [first, last, side] of [
      [input, current, 'Earlier'],
      [current, input, 'Later'],
    ]) {
      expect(compareVersions(first, last, ledger)).toEqual({
        ok: false,
        error: expect.stringContaining(side + ' version · ' + reason),
      })
    }
  }
})

it('withholds results if the selected order lacks reliable payout evidence', () => {
  for (const invalid of [{ returned: null }, { payouts: [] }, { payouts: [...payouts, ...payouts] }]) {
    expect(compareVersions(current, current, { ...ledger, ...invalid })).toEqual({
      ok: false,
      error: expect.stringContaining('Recheck this order'),
    })
  }
})
