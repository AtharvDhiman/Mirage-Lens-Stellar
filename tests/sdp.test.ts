import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { project, required, columns } from '../src/settlement/sdpInput'
import { compare, hashes, lookupExport, exportReview } from '../src/settlement/sdp'
import { pilotExample } from '../src/settlement/pilotExample'
import { RpcBackoff } from '../src/chain'
import { sampleHash } from '../src/settlement/example'
const { entries, sender, data, csv } = pilotExample()
const a = entries[0]
const ops = data.get(sampleHash)!
const file = (rows: string[]) => [required.join(','), ...rows].join('\n')
const record = ['Mock', '7.0000000', sampleHash, 'SUCCESS', 'XLM', '', a.to].join(',')
const signal = () => new AbortController().signal
describe('SDP export reader', () => {
  it('keeps the checked example consistent and uses the upstream 20-column layout', () => {
    expect(columns.length).toBe(20)
    expect(project(readFileSync('evidence/settlement/sdp-payments.csv', 'utf8'))).toEqual(entries)
    expect(project(file([record]))[0]).toEqual(a)
  })
  it('drops private columns and identifiers even with quotes, newlines and BOM', () => {
    const dirty = csv
      .replace('Test wallet', '"csv, with ""quoted""\nfield"')
      .replace(',,,,,G', ',privateToken,emailOrPhone,externalId,alias,G')
    expect(dirty).toContain('privateToken')
    const snapshot = project('\uFEFF' + dirty.replaceAll('\n', '\r\n'))
    expect(snapshot).toEqual(entries)
    const report = exportReview(compare(snapshot, sender, data), false)
    for (const value of [
      'Mock',
      'emailOrPhone',
      'privateToken',
      'demo-',
      a.to,
      sender,
      sampleHash,
      ops[0].operation,
      '7.0000000',
    ])
      expect(report).not.toContain(value)
    expect(report.split('\r\n').filter(Boolean)).toHaveLength(10)
  })
  it.each([
    '',
    file([record + ',trailing']),
    file([record.replace('Mock', '"Mock')]),
    file([record.replace('Mock', 'M"ock')]),
    file([record.replace('Mock', '"Mock"bad')]),
    file([record]).replace('Amount', 'ID'),
    file([record]).replace('Amount', 'Other'),
    file(Array(101).fill(record)),
    'x'.repeat(262145),
  ])('rejects invalid input %#', (text) => expect(() => project(text)).toThrow())
  it('limits network work before starting lookups', () => {
    const lines = Array.from({ length: 13 }, (_, i) =>
      record.replace('Mock', 'T' + i).replace(sampleHash, i.toString(16).repeat(64)),
    )
    expect(() => project(file(lines))).toThrow(/12/)
  })
  it('blocks every occurrence of a repeated source identifier and skips pending, failed or unknown rows', () => {
    const rows = project(
      file([
        record,
        record,
        ...['PENDING', 'DRAFT', 'FAILED', 'CANCELED', 'READY', 'PAUSED', 'INVENTED'].map((s, i) =>
          record.replace('Mock', 'r' + i).replace('SUCCESS', s),
        ),
      ]),
    )
    expect(rows.map((x) => x.issue)).toEqual([
      'Repeated ID',
      'Repeated ID',
      ...Array(6).fill('Not successful'),
      'Check fields',
    ])
    expect(hashes(rows)).toEqual([])
  })
  it('requires exact fields on a successful row', () => {
    for (const value of ['0', '-1', '1e1', '1.00000001'])
      expect(project(file([record.replace('7.0000000', value)]))[0].issue).toBe('Check fields')
    expect(project(file([record.replace(sampleHash, '')]))[0].issue).toBe('No hash')
    expect(project(file([record.replace('XLM,,', 'XLM,' + sender + ',')]))[0].issue).toBe('Check fields')
    expect(project(file([record.replace('XLM,,', 'USDC,,')]))[0].issue).toBe('Check fields')
  })
})
describe('whole export checks', () => {
  it('keeps equal rows distinct and unallocated even in reverse order', () => {
    const expected = [
      'Several candidates',
      'One candidate',
      'One candidate',
      'Several candidates',
      'Too few payments',
      'One candidate',
      'Too few payments',
      'No candidate',
      'Not successful',
    ]
    expect(compare(entries, sender, data).map((r) => r.state)).toEqual(expected)
    expect(
      compare(entries.slice().reverse(), sender, new Map([[sampleHash, [...ops].reverse()]]))
        .map((r) => r.state)
        .reverse(),
    ).toEqual(expected)
    expect(compare([a], sender, data)[0].state).toBe('Extra candidates')
  })
  it('requires both operator references and blocks reuse regardless of prefix', () => {
    const ref = ops[0].operation,
      other = ops[3].operation
    const states = (left: string, right: string) =>
      compare(entries, sender, data, { 2: left, 5: right })
        .filter((r) => [2, 5].includes(r.entry.row))
        .map((r) => r.state)
    expect(states(ref, other)).toEqual(['Reference agrees', 'Reference agrees'])
    expect(states(ref, '')).toEqual(['Reference agrees', 'Several candidates'])
    expect(states(ref, 'op_' + ref)).toEqual(['Reference reused', 'Reference reused'])
    expect(states(ops[1].operation, other)[0]).toBe('Reference differs')
  })
  it('does not use an unrelated sender or mismatched issuer', () => {
    expect(compare(entries, a.to, data)[0].state).toBe('No candidate')
    const row = { ...entries[1], code: 'USD', issuer: ops[2].to }
    const payments = [{ ...ops[1], code: 'USD', issuer: sender }]
    expect(compare([row], sender, new Map([[sampleHash, payments]]))[0].state).toBe('No candidate')
  })
  it('does not silently drop an inconsistent peer, or reseat an unknown result', () => {
    expect(compare([a, { ...a, row: 3, issue: 'Not successful' }], sender, data)[0].state).toBe(
      'Check related rows',
    )
    expect(compare(entries, sender, new Map())[1].state).toBe('No evidence')
  })
  it('uses one request per hash and refuses missing, duplicated or misleading results', async () => {
    const read = vi.fn(async () => ops)
    expect(await lookupExport(entries, signal(), read)).toEqual(data)
    expect(read).toHaveBeenCalledTimes(1)
    for (const rows of [[ops[0], ops[0]], [{ ...ops[0], hash: 'a'.repeat(64) }]]) {
      expect((await lookupExport(entries, signal(), async () => rows)).size).toBe(0)
    }
    expect(
      (
        await lookupExport(entries, signal(), async () => {
          throw Error()
        })
      ).size,
    ).toBe(0)
  })
  it('stops on cancellation and service backoff', async () => {
    const job = new AbortController()
    job.abort()
    await expect(lookupExport(entries, job.signal, async () => ops)).rejects.toThrow()
    await expect(
      lookupExport(entries, signal(), async () => {
        throw new RpcBackoff(429)
      }),
    ).rejects.toThrow(/429/)
  })
})
