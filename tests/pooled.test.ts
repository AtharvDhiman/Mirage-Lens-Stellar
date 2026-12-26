import { describe, expect, it } from 'vitest'
import { pooledExample, pooledHash } from '../src/settlement/pooledExample'
import { compare } from '../src/settlement/sdp'
import { project } from '../src/settlement/sdpInput'
import { parseBatch, headers } from '../src/settlement/input'
import { review } from '../src/settlement/review'
import { readFileSync } from 'node:fs'
import { recipient } from '../src/settlement/accounts'
import fixture from '../evidence/settlement/pooled.json'

const { entries, sender, data } = pooledExample()
const rows = data.get(pooledHash)!
const base = rows[2].to
describe('Testnet sponsored routing', () => {
  it('resolves only the exact destination identities for the same underlying wallet', () => {
    expect(project(readFileSync('evidence/settlement/sdp-pooled.csv', 'utf8'))).toEqual(entries)
    expect(entries.map((r) => recipient(r.to)?.id)).toEqual(['41', '42', undefined, '43'])
    expect(entries.every((e) => recipient(e.to)?.base === base)).toBe(true)
    expect(compare(entries, sender, data).map((r) => r.options.map((p) => p.operation))).toEqual(
      rows.map((p) => [p.operation]).concat([[]]),
    )
    expect(
      compare(entries, fixture.transaction.fee_account, data).every((r) => r.state === 'No candidate'),
    ).toBe(true)
  })
  it('rejects an incorrect routing ID in the original two-file workflow', () => {
    for (const e of entries) {
      const batch = parseBatch(
        headers[0] + '\nOrder,' + sender + ',' + e.to + ',XLM,,1',
        headers[1] + '\nOrder,' + pooledHash + ',op_' + rows[0].operation,
      )
      expect(review(batch, rows)[0].state).toBe(e === entries[0] ? 'Amount matched' : 'Wrong recipient')
    }
  })
  it('rejects self-payment and issuer redemption via a muxed destination', () => {
    const row = '\nP,' + base + ',' + entries[0].to + ',XLM,,1'
    expect(() => parseBatch(headers[0] + row, headers[1])).toThrow()
    expect(() =>
      parseBatch(
        headers[0] + row.replace(base, sender).replace('XLM,,', 'USD,' + base + ','),
        headers[1],
      ),
    ).toThrow()
  })
})
