import { describe, expect, it } from 'vitest'
import { type Ledger } from '../src/scan/claims'
import { exampleReport, providerReport, reportLimit } from '../src/scan/provider'
import { replay } from '../src/verify'
import { formatAmount } from '../src/chain'
import circle from '../evidence/testnet/usdc.json'

// The two archived 1 USDC payouts must be linked by distinct references.
const archive = replay(circle, 2)
const payouts = archive.rows.flatMap(({ status, proof }) =>
  status === 'Included' && proof
    ? [
        {
          hash: proof.hash,
          amount: formatAmount(proof.amount),
          part: proof.part,
          ledger: proof.ledger,
        },
      ]
    : [],
)
const ledger: Ledger = {
  buyer: archive.order.buyer,
  orderId: archive.order.id,
  asset: 'USDC',
  returned: '2',
  payouts,
}
const [a, b] = payouts.map((p) => ({ id_type: 'stellar', id: p.hash, amount: p.amount, fee: '0' }))
const report = (payments: unknown[], amount_refunded = '2', amount_fee = '0') =>
  JSON.stringify({ amount_refunded, amount_fee, payments })

describe('Provider refund report', () => {
  it('pairs equal installments in either order, case-insensitively, without reusing either one', () => {
    const before = structuredClone(ledger)
    const data = providerReport(report([{ ...b, id: b.id.toUpperCase() }, a]), ledger)
    expect(data).toMatchObject({
      complete: true,
      consistent: true,
      claimed: '2',
      linked: '2',
      unlinked: '0',
      omitted: 0,
      rows: [
        { reason: 'Reference agrees', ledgerNumber: payouts[1].ledger },
        { reason: 'Reference agrees', ledgerNumber: payouts[0].ledger },
      ],
    })
    expect(ledger).toEqual(before)
  })
  it('links only the checked portion of the partial XLM example and separates provider fees', () => {
    const partial = {
      ...ledger,
      asset: 'XLM',
      returned: '25',
      payouts: [{ ...payouts[0], amount: '25' }],
    }
    const data = providerReport(exampleReport(partial), partial)
    expect(data).toMatchObject({
      consistent: true,
      complete: false,
      claimed: '40',
      linked: '25',
      unlinked: '15',
      omitted: 0,
      fees: '0.5',
      rowsFees: '0.5',
      rows: [{ amount: '25' }, { reason: 'External · check with provider', amount: '15' }],
    })
    expect(data.rows[1].ledgerNumber).toBeUndefined()
    expect(JSON.stringify(data)).not.toContain('OFFLINE-EXAMPLE')
  })
  it('does not infer a missing payout from an equal amount', () => {
    expect(providerReport(report([b], '1'), ledger)).toMatchObject({
      consistent: true,
      complete: false,
      linked: '1',
      omitted: 1,
      unlinked: '0',
    })
  })
  it('withholds every copy of a repeated hash, retaining a separate good row', () => {
    const data = providerReport(report([a, b, { ...a, id: a.id.toUpperCase() }], '3'), ledger)
    expect(data).toMatchObject({ complete: false, linked: '1', unlinked: '2', omitted: 1 })
    expect(data.rows.map((r) => r.reason)).toEqual([
      'Repeated hash · check both rows',
      'Reference agrees',
      'Repeated hash · check both rows',
    ])
  })
  it('never substitutes an external ID, unknown hash or mismatched amount for a payout', () => {
    const data = providerReport(
      report(
        [
          { ...a, id_type: 'external' },
          { ...a, id: 'd'.repeat(64) },
          { ...b, amount: '1.0000001' },
        ],
        '3.0000001',
      ),
      ledger,
    )
    expect(data).toMatchObject({
      complete: false,
      consistent: true,
      linked: '0',
      unlinked: '3.0000001',
      omitted: 2,
    })
    expect(data.rows.map((r) => r.reason)).toEqual([
      'External · check with provider',
      'Outside checked payouts',
      'Amount differs',
    ])
    expect(data.rows.every((r) => r.ledgerNumber === undefined)).toBe(true)
  })
  it('preserves one atomic unit up to the signed classic amount ceiling', () => {
    const total = '922337203685.4775807'
    const payments = [
      { ...a, amount: '922337203685.4775806', fee: '0.1000000' },
      { ...b, amount: '0.0000001', fee: '0.0000001' },
    ]
    const large = {
      ...ledger,
      returned: total,
      payouts: payouts.map((p, i) => ({ ...p, amount: payments[i].amount })),
    }
    const data = providerReport(report(payments, total, '0.1000001'), large)
    expect(data).toMatchObject({
      complete: true,
      linked: total,
      rowsTotal: total,
      rowsFees: '0.1000001',
      unlinked: '0',
    })
  })
  it('requires both aggregate amounts and fees to agree before crediting any link', () => {
    const rows = [
      { ...a, fee: '0.1' },
      { ...b, fee: '0.2' },
    ]
    for (const raw of [report(rows, '1.9999999', '0.3'), report(rows, '2', '0.3000001')]) {
      const data = providerReport(raw, ledger)
      expect(data).toMatchObject({
        complete: false,
        consistent: false,
        linked: '0',
        unlinked: '2',
        omitted: 2,
        rowsTotal: '2',
        rowsFees: '0.3',
      })
      expect(data.rows.every((r) => r.reason === 'Check report totals first')).toBe(true)
    }
    expect(providerReport(report(rows, '2', '0.3'), ledger).complete).toBe(true)
  })
  it('rejects inconsistent or incomplete ledger inputs', () => {
    const cases: Partial<Ledger>[] = [
      { returned: null },
      { returned: '1.9999999' },
      { payouts: undefined },
      { asset: 'USD' },
      { buyer: '' },
      { orderId: 'bad' },
      { payouts: [payouts[0], { ...payouts[0], hash: a.id.toUpperCase() }] },
      { payouts: [{ ...payouts[0], hash: 'bad' }, payouts[1]] },
      {
        payouts: [
          { ...payouts[0], amount: '0' },
          { ...payouts[1], amount: '2' },
        ],
      },
    ]
    for (const patch of cases)
      expect(() => providerReport(report([a, b]), { ...ledger, ...patch })).toThrow()
  })
  it('rejects malformed reports, duplicate keys, extra fields, and oversized inputs', () => {
    const valid = report([a, b])
    for (const raw of [
      '',
      '{',
      'null',
      '[]',
      '{}',
      report([]),
      report(Array(101).fill(a), '101'),
      valid.padEnd(reportLimit + 1),
      valid.replace('{', '{"amount_fee":"0",'),
      valid.replace('"fee":', '"fee":"0","fee":'),
      valid.replace('{', '{"buyer":"extra",'),
      valid.replace('"payments":', '"payments":null,"other":'),
    ]) {
      expect(() => providerReport(raw, ledger)).toThrow()
    }
    expect(providerReport(valid.padEnd(reportLimit), ledger).complete).toBe(true)
  })
  it('rejects invalid row identifiers, representations and out-of-range values', () => {
    for (const patch of [
      { id_type: 'other' },
      { id: a.id.slice(1) },
      { id_type: 'external', id: 'not valid' },
      { id_type: 'external', id: 'e'.repeat(129) },
      { memo: 'x' },
      { amount: 1 },
      { amount: '1e0' },
      { amount: '01' },
      { amount: '0' },
      { amount: '0.00000001' },
      { amount: '922337203685.4775808' },
      { fee: '-1' },
      { fee: null },
    ]) {
      expect(() => providerReport(report([{ ...a, ...patch }, b]), ledger)).toThrow()
    }
  })
})
