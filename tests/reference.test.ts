import { describe, it, expect } from 'vitest'
import { publicTransaction, compareTransaction } from '../src/scan/reference'
import { receiptContext, withExtraClues } from '../src/scan/receipt-context'
import { boostInk } from '../src/scan/ink'
import { inspect, explorer } from '../src/verify'
import { formatAmount } from '../src/chain'
import type { Ledger } from '../src/scan/claims'
import bundle from '../evidence/testnet/bundle.json'
const [purchase, approval, part, other] = bundle.transactions.map(inspect)
const ledger: Ledger = {
  buyer: part.to,
  orderId: part.id,
  asset: 'XLM',
  returned: '25',
  receipts: [purchase, approval, part].map((p, i) => ({
    hash: p.hash,
    ledger: p.ledger,
    amount: formatAmount(p.amount),
    kind: (['purchase', 'approval', 'refund'] as const)[i],
  })),
}
const url = explorer(part.hash)
describe('A reviewed transaction reference is independent of the image', () => {
  it('accepts a full reference or the canonical Stellar Expert Testnet path only', () => {
    expect(publicTransaction(part.hash.toUpperCase())).toBe(part.hash)
    expect(publicTransaction(' ' + url + ' ')).toBe(part.hash)
    for (const invalid of [
      url.slice(0, -1),
      url + '/',
      url + '?anything',
      url + '#fragment',
      url.replace('testnet', 'public'),
      url.replace('https:', 'http:'),
      url.replace('.expert', '.expert.example'),
      url.replace('.expert', '.expert@unrelated.example'),
      url.replace('/tx/', '/tx/../tx/'),
      part.hash.slice(0, 9) + '…',
      part.hash + '\n' + part.hash,
    ])
      expect(publicTransaction(invalid)).toBeUndefined()
  })
  it('resolves purchase, approval, installment and direct movement independently', () => {
    for (const [index, p] of [purchase, approval, part, other].entries()) {
      expect(compareTransaction(p, ledger, 'Unclear')).toMatchObject({
        operation: ['Purchase', 'Approval', 'Installment', 'Other'][index],
        sameReceipt: index < 3,
        disagreement: false,
      })
    }
    expect(compareTransaction(approval, ledger, 'Installment').disagreement).toBe(true)
    expect(compareTransaction(other, ledger, 'Installment').explanation).toContain('outside')
    expect(ledger.returned).toBe('25')
  })
  it('requires the same full reference, order, ledger, role, amount and asset', () => {
    for (const change of [
      { hash: 'f'.repeat(64) },
      { id: part.id.slice(1) },
      { kind: 'purchase' },
      { ledger: part.ledger + 1 },
      { amount: part.amount + 1n },
    ])
      expect(compareTransaction({ ...part, ...change }, ledger).sameReceipt).toBe(false)
    expect(compareTransaction(part, { ...ledger, asset: 'USDC' }).sameReceipt).toBe(false)
    expect(compareTransaction(part, { ...ledger, receipts: [] }).explanation).toContain('absent')
  })
})
describe('Local ink cleanup', () => {
  it('keeps a uniform page white without altering alpha and keeps contrasting strokes', () => {
    const w = 31
    const pixels = new Uint8ClampedArray(w * w * 4).fill(190)
    for (let i = 0; i < w * w; i++) pixels[i * 4 + 3] = 255
    const idx = 4 * (w * 15 + 15)
    pixels.fill(100, idx, idx + 3)
    boostInk(pixels, w, w)
    expect([...pixels.slice(0, 4)]).toEqual([255, 255, 255, 255])
    expect([...pixels.slice(idx, idx + 4)]).toEqual([0, 0, 0, 255])
    expect(pixels.at(-1)).toBe(255)
  })
  it('limits allocations to valid sizes', () => {
    for (const [w, h] of [
      [0, 10],
      [1, -1],
      [2048, 2048],
      [32, 12],
      [0.5, 2],
    ])
      expect(() => boostInk(new Uint8ClampedArray(4), w, h)).toThrow()
  })
  it('only supplements keywords and never alters or invents a contract operation', () => {
    const input = receiptContext('PAID')
    const expected = { ...input }
    expect(withExtraClues(input, 'NO CASH REFUND, CHANGE 2')).toMatchObject({
      paid: true,
      refund: true,
      change: true,
      enhanced: ['refund', 'change'],
    })
    expect(input).toEqual(expected)
    const text = 'Stellar Expert Transaction Summary Status: successful invoked contract xx pay_part (1)'
    expect(withExtraClues(input, text)).toEqual(expected)
    expect(withExtraClues(receiptContext(text), 'PAID')).toEqual(receiptContext(text))
    expect(withExtraClues(undefined, 'noise')).toBeUndefined()
  })
})
