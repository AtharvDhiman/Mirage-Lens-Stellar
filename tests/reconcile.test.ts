import { describe, expect, it } from 'vitest'
import { parse, type Ledger, type Row } from '../src/scan/claims'
import { receiptContext } from '../src/scan/receipt-context'
import { compareReceipts, supportNote, type TrailSheet } from '../src/scan/reconcile'
import { replay } from '../src/verify'
import { formatAmount } from '../src/chain'
import circle from '../evidence/testnet/usdc.json'

// This order has two real, equal Testnet installments.
const report = replay(circle, 2)
const ledger: Ledger = {
  returned: '2',
  asset: 'USDC',
  buyer: report.order.buyer,
  orderId: report.order.id,
  payouts: report.rows.flatMap(({ status, proof: p }) =>
    status === 'Included' && p
      ? [{ hash: p.hash, part: p.part, ledger: p.ledger, amount: formatAmount(p.amount) }]
      : [],
  ),
}
const [first, second] = ledger.payouts!
const order = 'Order ID ' + ledger.orderId
const buyer = 'Buyer ' + ledger.buyer
const payment = 'Refund paid 1.0000000 USDC'
const tx = 'Transaction hash ' + first.hash
function sheet(...text: string[]): TrailSheet {
  const lines: Row[] = text.map((raw) => ({ raw, claim: parse(raw), confidence: 94, bbox: null }))
  return { lines, edits: {} }
}
const one = sheet(payment, order, buyer, tx)
const two = sheet(payment, order, buyer, 'Installment ID ' + second.part)
const run = (...sheets: TrailSheet[]) => compareReceipts(sheets, ledger)

describe('one image per checked payout', () => {
  it('compares full transaction and installment IDs independently of upload order', () => {
    const before = structuredClone([ledger, one, two])
    const result = run(two, one)
    expect(result.matches).toEqual([1, 0])
    expect(result.count).toBe(2)
    expect(result.rows.map((r) => r.state)).toEqual(['exact', 'exact'])
    expect([ledger, one, two]).toEqual(before)
  })
  it('keeps equal values ambiguous even after one is paired', () => {
    const result = run(one, sheet(payment, order, buyer))
    expect(result.matches).toEqual([0, undefined])
    expect(result.rows[1].state).toBe('ambiguous')
  })
  it('does not pair a unique amount or an order total by elimination', () => {
    const result = compareReceipts([sheet(payment), sheet('Refund paid 2 USDC')], {
      ...ledger,
      payouts: [first],
      returned: '1',
    })
    expect(result.rows.map((r) => r.state)).toEqual(['amount', 'review'])
    expect(result.count).toBe(0)
    expect(run(sheet('Refund paid 2 USDC', order, buyer, tx)).count).toBe(0)
  })
  it('limits duplicate OCR pages and repeated IDs to a single association', () => {
    const result = run(
      one,
      structuredClone(one),
      sheet(payment, buyer, order, 'Refund ID ' + first.part),
    )
    expect(result.rows.map((r) => r.state)).toEqual(['exact', 'duplicate', 'duplicate'])
    expect(result.count).toBe(1)
  })
  it('never assembles identities across images', () => {
    expect(run(sheet(payment, buyer, tx), sheet(payment, order, tx)).count).toBe(0)
  })
  it('rejects contradictory, truncated and unrelated references', () => {
    for (const bad of [
      sheet(payment, order, buyer, tx, 'Refund ID ' + second.part),
      sheet(payment, order, buyer, tx, 'Refund ID cropped'),
      sheet(payment, order, buyer, tx, 'Order ID ' + first.hash),
      sheet(payment, order, buyer, tx.slice(0, -1)),
      sheet(payment, order + ' Order ID ' + second.hash, buyer, tx),
      sheet(payment, order, buyer + ' Recipient ' + report.order.merchant, tx),
      sheet(payment, buyer, tx, 'Order ID ' + second.hash),
      sheet(payment, order, tx, 'Buyer ' + report.order.merchant),
      sheet('Refund paid 1.0000001 USDC', order, buyer, tx),
      sheet('Refund paid 1 XLM', order, buyer, tx),
    ])
      expect(run(bad).count).toBe(0)
  })
  it('leaves multi-payment images and corrections for manual inspection', () => {
    expect(run(sheet(payment, payment, order, buyer, tx)).count).toBe(0)
    expect(run({ ...one, edits: { 0: parse(payment) } }).rows[0].state).toBe('edited')
  })
  it('never infers a Stellar payout from external status badges or conflicting payment context', () => {
    for (const signals of [
      { ...receiptContext(''), badge: 'Refunded' as const },
      { ...receiptContext(''), history: 'Refund entry' as const },
      { ...receiptContext(''), operation: 'Approval' as const },
    ])
      expect(run({ ...one, signals }).count).toBe(0)
    for (const state of ['Refund pending', 'Refund failed', 'Refund reversed', 'Refund paid 1 USD'])
      expect(run(sheet(payment, order, buyer, tx, state)).count).toBe(0)
  })
  it('never treats a missing total or inconsistent ledger rows as matches', () => {
    for (const variation of [
      { returned: null },
      { returned: '1' },
      { payouts: [first, first] },
      { payouts: [first, { ...second, part: first.part }] },
    ]) {
      const result = compareReceipts([one, two], { ...ledger, ...variation })
      expect(result.consistent).toBe(false)
      expect(result.count).toBe(0)
    }
  })
  it('exports only safe labels and local indices', () => {
    const note = supportNote(run(sheet(payment, order, buyer, tx, 'LOCAL_CANARY'), two))
    expect(note).toContain('Image 1 · Reference agrees · payout 1')
    expect(note).toContain('Image 2 · Reference agrees · payout 2')
    for (const secret of [
      payment,
      first.hash,
      second.part,
      ledger.orderId,
      ledger.buyer,
      'LOCAL_CANARY',
      'USDC',
      '1.0000000',
      String(first.ledger),
    ])
      expect(note).not.toContain(secret)
  })
})
