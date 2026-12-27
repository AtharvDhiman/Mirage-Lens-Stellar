import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { it, expect, vi } from 'vitest'
import { runRetry } from '../scripts/retry'
import { retryExample } from '../src/settlement/retryExample'

it('keeps the sample offline by default and reports a flagged queue to automation', async () => {
  const lookup = vi.fn()
  const result = await runRetry(['--sample', '--fail-on-review'], lookup)
  expect(result.code).toBe(3)
  expect(result.csv).toContain('Testnet replay,3,Status conflict')
  for (const flags of [
    [],
    ['--sample', '--force'],
    ['--live', 'private-file.csv', 'wrong-sender'],
    ['--sample', '--live', '--live'],
    ['--check', '--live'],
  ]) {
    expect(await runRetry(flags, lookup)).toMatchObject({ code: 2, csv: '' })
  }
  expect(lookup).not.toHaveBeenCalled()
})

it('uses strict witnesses for live history, masks the output and suppresses stale or mismatched data', async () => {
  const { csv, data, sender } = retryExample()
  const dir = mkdtempSync(join(tmpdir(), 'retry-history-'))
  const file = join(dir, 'private-file.csv')
  try {
    writeFileSync(file, csv.replaceAll('ticket-A', 'sensitive'))
    const lookup = vi.fn().mockResolvedValue({ verified: true, data, skipped: 0 })
    expect((await runRetry(['--check', file], lookup)).code).toBe(0)
    expect(lookup).not.toHaveBeenCalled()
    const result = await runRetry(['--live', file, sender], lookup)
    expect(result.code).toBe(0)
    expect(result.csv).toContain('Horizon + RPC Testnet,5,Route changed')
    expect(lookup.mock.calls[0][2]).toBe(true)
    expect(JSON.stringify(result)).not.toMatch(/sensitive|private-file|[a-f0-9]{64}/)
    for (const bad of [
      { verified: false, data },
      { verified: true, data, skipped: 1 },
      { verified: true, data: new Map() },
    ]) {
      lookup.mockResolvedValueOnce(bad)
      expect(await runRetry(['--live', file, sender], lookup)).toMatchObject({ code: 1, csv: '' })
    }
    lookup.mockRejectedValueOnce(Error('sensitive'))
    const fail = await runRetry(['--live', file, sender], lookup)
    expect(fail).toMatchObject({ code: 1, csv: '' })
    expect(fail.note).not.toContain('sensitive')
  } finally {
    unlinkSync(file)
    rmdirSync(dir)
  }
})
