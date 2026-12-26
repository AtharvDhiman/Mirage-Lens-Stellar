import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { settlement } from '../scripts/settlement'
import { archivedPayments, example, sampleHash } from '../src/settlement/example'
import { fileLimit } from '../src/settlement/input'

const dir = () => mkdtempSync(join(process.cwd(), '.test-batch-'))
const missing = vi.fn(async () => {
  throw Error('Sensitive connection detail')
})
describe('local settlement command', () => {
  it('replays the fixture entirely offline and writes no input identifiers', async () => {
    const r = await settlement(['--sample'], missing)
    expect(r.code).toBe(0)
    expect(r.stdout.split('\r\n').filter(Boolean)).toHaveLength(7)
    expect(r.stdout).toContain('Testnet replay,5,Asset-1,9,7,2,Below expected,')
    expect(r.stdout + r.stderr).not.toMatch(/R-101|G[A-Z2-7]{55}|[a-f0-9]{64}|2772547418456883/)
    expect(await settlement(['--sample', '--fail-on-review'], missing)).toMatchObject({
      code: 3,
      stdout: r.stdout,
    })
    expect(missing).not.toHaveBeenCalled()
  })
  it('requires live sample agreement even for a shared operation', async () => {
    const all = archivedPayments()
    const notShared = all.filter((_, i) => i !== 2)
    expect(await settlement(['--sample', '--live'], async () => notShared)).toMatchObject({
      code: 1,
      stdout: '',
    })
    const r = await settlement(['--sample', '--live'], async () => all)
    expect(r.code).toBe(0)
    expect(r.stdout).toContain('Horizon Testnet,2,Asset-1,10,10,0,Amount matched,')
  })
  it('rejects ambiguous modes without attempting lookup or showing arguments', async () => {
    for (const args of [
      [],
      ['--live', 'personal.csv'],
      ['--sample', '--check'],
      ['--check', 'personal.csv', 'p.csv', '--fail-on-review'],
      ['--sample', '--live', '--live'],
      ['--sample', '--fail-on-review', '--fail-on-review'],
    ]) {
      const r = await settlement(args, missing)
      expect(r).toMatchObject({ code: 2, stdout: '' })
      expect(r.stderr).not.toContain('personal')
    }
    expect(missing).not.toHaveBeenCalled()
  })
  it('keeps validation offline, isolates payment references and masks failures', async () => {
    const d = dir()
    const t = join(d, 'private-customer.csv')
    const p = join(d, 'private-payouts.csv')
    const lines = example()
    const payments = archivedPayments()
    const lookup = vi.fn(async () => payments.slice(0, 2))
    writeFileSync(t, lines.tickets.split('\n').slice(0, 2).join('\n'))
    writeFileSync(p, lines.payouts.split('\n').slice(0, 3).join('\n'))
    try {
      expect(await settlement(['--check', t, p], lookup)).toMatchObject({ code: 0, stdout: '' })
      expect(lookup).not.toHaveBeenCalled()
      expect(await settlement(['--live', t, p, '--fail-on-review'], lookup)).toMatchObject({ code: 0 })
      expect(lookup).toHaveBeenCalledWith(
        payments.slice(0, 2).map(({ operation }) => ({ operation, hash: sampleHash })),
        expect.any(AbortSignal),
      )
      const unavailable = await settlement(['--live', t, p], async () => {
        throw Error('Private data')
      })
      expect(unavailable).toMatchObject({ code: 1, stdout: '' })
      expect(unavailable.stderr).not.toContain('Private')
      const partial = await settlement(['--live', t, p, '--fail-on-review'], async () => [])
      expect(partial.code).toBe(3)
      expect(partial.stdout).toContain('unknown,Unverified')
      for (const bad of [d, t + '.missing', t]) {
        if (bad === t) writeFileSync(t, Buffer.alloc(fileLimit + 1))
        const r = await settlement(['--live', bad, p], lookup)
        expect(r).toMatchObject({ code: 2, stdout: '' })
        expect(r.stderr).not.toMatch(/private|test-batch/i)
      }
      expect(lookup).toHaveBeenCalledTimes(1)
    } finally {
      unlinkSync(t)
      unlinkSync(p)
      rmdirSync(d)
    }
  })
})
