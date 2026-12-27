import { describe, expect, it } from 'vitest'
import { retryExample } from '../src/settlement/retryExample'
import { retryRows } from '../src/settlement/sdpInput'
import { maskedRetries, retryReferences, reviewRetries } from '../src/settlement/retry'

const { entries, sender, data, csv } = retryExample()
const hash = entries[0].hash
const payments = data.get(hash)!
const [first, second] = payments
const one = entries[1]
describe('Payment history before a retry', () => {
  it('finds payment evidence behind a non-success status, a reused code, a route change and an unlinked match', () => {
    const found = reviewRetries(entries, sender, data)
    expect(found.map((f) => f.reason)).toEqual([
      'Status conflict',
      'Related payment',
      'Route changed',
      'Same payment details',
      'No match in scope',
    ])
    expect(found[0].candidates).toEqual([second])
    expect(found[1].linked).toEqual([2])
    expect(found[2].alternate).toEqual([second])
    expect(found[2].candidates).toHaveLength(0)
    expect(found[4].candidates).toHaveLength(0)
    expect(retryReferences(entries)).toHaveLength(1)
    expect(one.issue).toBe('Not successful')
    expect(retryReferences([one])[0].hash).toBe(hash)
    expect(reviewRetries([one], sender, data)[0].reason).toBe('Status conflict')
  })
  it('compares exact assets, seven decimals, issuer, sender and destination across exports', () => {
    const e = { ...one, code: 'PAY', issuer: sender }
    const payment = { ...second, code: e.code, issuer: e.issuer }
    const ledger = new Map([[hash, [payment]]])
    expect(reviewRetries([e], sender, ledger)[0].candidates).toEqual([payment])
    for (const diff of [
      { issuer: payments[2].to },
      { code: 'pay' },
      { to: first.to },
      { amount: e.amount! + 1n },
    ]) {
      expect(reviewRetries([{ ...e, ...diff }], sender, ledger)[0].candidates).toHaveLength(0)
    }
    expect(reviewRetries([e], payments[2].to, ledger)[0].candidates).toHaveLength(0)
    expect(() => reviewRetries([e], '', ledger)).toThrow()
  })
  it('never assumes a shared reference is a match or changes an external code to a public ID', () => {
    const changed = retryRows(csv.replace('p4,1,', 'p4,2,'))
    expect(reviewRetries(changed, sender, data)[2].reason).toBe('Reference repeated')
    const noCodes = retryRows(
      csv
        .split('\r\n')
        .map((line) => line.split(',').slice(0, 7).join(','))
        .join('\r\n'),
    )
    expect(noCodes.every((r) => !r.related.length)).toBe(true)
    expect(reviewRetries(noCodes, sender, data)[2].reason).toBe('No match in scope')
    expect(() => retryRows(csv.replace('ticket-A', 'a@b.invalid'))).toThrow()
    const hidden = retryRows(csv.replaceAll('ticket-A', 'canary-999'))
    expect(JSON.stringify(hidden, (_, v) => (typeof v === 'bigint' ? String(v) : v))).not.toContain(
      'canary-999',
    )
    const mask = maskedRetries(reviewRetries(hidden, sender, data), true)
    expect(mask).toContain('Horizon + RPC Testnet,3,Status conflict')
    expect(mask).not.toMatch(/canary|ticket-|[0-9a-f]{64}|[GM][A-Z2-7]{55}|277279824|XLM/)
  })
  it('holds invalid inputs and refuses unsupported, aliased or incomplete evidence', () => {
    for (const broken of [
      csv.replace('p2,1', 'p3,1'),
      csv.replace('p2,1', 'p2,0'),
      csv.replace('p2,1,' + hash, 'p2,1,error'),
    ]) {
      const row = reviewRetries(retryRows(broken), sender, data).find((f) => f.entry.row === 3)
      expect(row).toMatchObject({ reason: 'Check input', candidates: [] })
    }
    expect(() => reviewRetries(entries, sender, new Map())).toThrow()
    expect(() => reviewRetries(entries, sender, new Map([[hash, [first, first]]]))).toThrow()
    expect(() =>
      reviewRetries(entries, sender, new Map([[hash, [{ ...first, hash: 'a'.repeat(64) }]]])),
    ).toThrow()
    expect(() => reviewRetries(entries, sender, data, 1)).toThrow()
    const lines = csv.split('\r\n')
    expect(() =>
      retryRows(
        [
          lines[0],
          ...Array.from({ length: 13 }, (_, i) =>
            lines[2].replace('p2,', 'id' + i + ',').replace(hash, i.toString().padStart(64, '0')),
          ),
        ].join('\n'),
      ),
    ).toThrow(/12/)
  })
})
