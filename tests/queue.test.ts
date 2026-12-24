import { describe, expect, it } from 'vitest'
import xlm from '../evidence/testnet/bundle.json'
import circle from '../evidence/testnet/usdc.json'
import { USDC, XLM } from '../src/chain'
import { replay, validateBundle } from '../src/verify'
import { maskedQueueCsv, observed, queue, queueStatus, varialExample } from '../src/wallet/queue'

const bundle = validateBundle(JSON.stringify(xlm))
const partial = replay(bundle, 0).order
const done = replay(bundle, 3).order
const usd = replay(validateBundle(JSON.stringify(circle)), 2).order
const ext = varialExample()
const examples = [done, usd, ext, partial].map((order) => ({ order }))

describe('Merchant refund queue', () => {
  it('keeps original assets distinct and deduplicates full references', () => {
    const view = queue([...examples, ...examples], 'All')
    expect(view.rows).toHaveLength(4)
    expect(view.open).toBe(1)
    expect(view.review).toBe(0)
    expect(view.rows[0].order.id).toBe(partial.id)
    expect(view.totals).toEqual([
      { asset: XLM, approved: 1800000000n, paid: 1650000000n, due: 150000000n },
      { asset: USDC, approved: 20000000n, paid: 20000000n, due: 0n },
    ])
    expect(view.rows.map(observed).every((date) => date.endsWith(' UTC'))).toBe(true)
    expect(queue(examples, 'Refunded').rows).toHaveLength(3)
    expect(queue(examples, 'Unpaid').totals).toEqual([
      { asset: XLM, approved: 400000000n, paid: 250000000n, due: 150000000n },
    ])
  })
  it('excludes unapproved purchases from debt and represents the last unit exactly', () => {
    const fresh = { ...partial, approved: 0n, paid: 0n, parts: [], count: 0 }
    const tiny = { ...usd, approved: 1n, paid: 0n, parts: [], count: 0 }
    const rows = [{ order: fresh }, { order: tiny }]
    const view = queue(rows, 'Unpaid')
    expect(view.rows.map((row) => row.state)).toEqual(['Approved'])
    expect(view.totals).toEqual([{ asset: USDC, approved: 1n, paid: 0n, due: 1n }])
    expect(maskedQueueCsv(view.rows)).toContain(',0.0000001,0,0.0000001,0')
    expect(maskedQueueCsv(queue(rows, 'Purchased').rows)).toContain(',100,0,0,,0')
  })
  it('flags incomplete or conflicting states before they can lower a total', () => {
    const malformed = [
      { ...done, count: 1 },
      { ...done, parts: [done.parts[0], done.parts[0]] },
      { ...done, parts: done.parts.map((p) => ({ ...p, paid: 0n })) },
      { ...done, paid: done.paid + 1n },
      { ...done, asset: 'Other' },
      { ...done, id: '=SUM(1,1)' },
      { ...done, buyer: done.merchant },
    ]
    for (const order of malformed) {
      expect(queueStatus(order)).toBe('Needs review')
      const view = queue([{ order: partial }, { order }], 'All')
      expect(view.review).toBe(1)
      expect(view.rows[0].order).toBe(order)
      expect(view.totals[0].paid).toBe(partial.paid)
      expect(() => maskedQueueCsv(view.rows)).toThrow('inconsistent')
    }
  })
  it('exports only visible rows and masked references with trusted fields', () => {
    const csv = maskedQueueCsv(queue(examples, 'Unpaid').rows)
    expect(csv.trim().split('\r\n')).toHaveLength(2)
    expect(csv).toContain('Stellar Testnet,Archived example,')
    expect(csv).toContain(',Partial,XLM,100,40,25,15,1')
    expect(csv).not.toContain('USDC')
    for (const value of [partial.id, partial.buyer, partial.merchant, partial.parts[0].id])
      expect(csv).not.toContain(value)
    expect(maskedQueueCsv([{ order: done, at: '2026-12-24 14:22:09 UTC' }])).toContain(
      'Contract read,2026-12-24 14:22:09 UTC',
    )
    expect(() => maskedQueueCsv([{ order: done, at: '=1+1' }])).toThrow('Invalid date')
  })
})
