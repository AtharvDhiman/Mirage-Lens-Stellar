import { expect, test } from 'vitest'
import { NETWORK, type Transport } from '../src/chain'
import { coverage } from '../src/settlement/coverage'
import { pilotExample } from '../src/settlement/pilotExample'
import { pooledExample } from '../src/settlement/pooledExample'
import { agrees, readExport } from '../src/settlement/witness'
import { type Execution, type discoverPayments } from '../src/settlement/rail'
import { recipient } from '../src/settlement/accounts'
import pooled from '../evidence/settlement/pooled.json'
const { entries, sender, data } = pooledExample(true)
const t = pooled.transaction,
  ops = data.get(t.hash)!
const x: Execution = {
  ledger: t.ledger,
  position: BigInt(t.paging_token),
  at: t.created_at,
  envelope: t.envelope_xdr,
  result: t.result_xdr,
  sponsored: true,
  skipped: 0,
}
const proof = {
  status: 'SUCCESS',
  txHash: t.hash,
  ledger: t.ledger,
  applicationOrder: 3,
  feeBump: true,
  createdAt: '1798303280',
  envelopeXdr: x.envelope,
  resultXdr: x.result,
}
test('a balanced total and a shared base account conceal independent gaps', () => {
  const a = coverage(entries, sender, data)!.assets[0]
  expect(a).toMatchObject({
    sent: 30000000n,
    expected: 30000000n,
    uncovered: 10000000n,
    outside: 10000000n,
  })
  expect(a.groups.map((g) => [recipient(g.to)?.id, g.records, g.operations])).toEqual([
    ['43', [3], []],
    ['42', [], [ops[1].operation]],
  ])
})
test('pending rows stay out of totals and a claim cannot consume one payout twice', () => {
  const b = pilotExample()
  const r = coverage(b.entries, b.sender, b.data)!
  expect(r.excluded).toBe(1)
  expect(r.assets[0]).toMatchObject({
    expected: 360000000n,
    sent: 300000000n,
    outside: 0n,
    uncovered: 60000000n,
  })
})
test('do not report coverage on unsupported, partial or aliased evidence', () => {
  expect(coverage(entries, sender, data, 1)).toBeNull()
  expect(coverage(entries, sender, new Map())).toBeNull()
  expect(coverage(entries, sender, new Map([[t.hash, [...ops, ops[0]]]]))).toBeNull()
  expect(coverage(entries, sender, new Map([[t.hash, [{ ...ops[0], hash: 'bad' }]]]))).toBeNull()
})
test('separate issuers, senders and single stroops without rounding large totals', () => {
  const amount = 9223372036854775807n
  const a = coverage(
    entries.map((e) => ({ ...e, amount, issuer: sender, code: 'USD' })),
    sender,
    new Map([
      [
        t.hash,
        ops.map((p, i) => ({
          ...p,
          code: 'USD',
          issuer: i === 1 ? ops[2].to : sender,
          amount: i === 1 ? 1n : amount,
          from: i === 2 ? ops[2].to : sender,
        })),
      ],
    ]),
  )!
  expect(a.otherSenders).toBe(1)
  expect(a.assets).toMatchObject([
    { expected: 3n * amount, sent: amount, uncovered: 2n * amount },
    { expected: 0n, outside: 1n },
  ])
})
test('neither recipient substitutions nor row order hide a single missing route', () => {
  for (const e of entries)
    for (const dest of [...entries.map((r) => r.to), ops[1].to]) {
      const instruction = { ...e, to: dest }
      const original = ops.find((p) => p.to === e.to) ?? ops[1]
      const r = coverage([instruction], sender, new Map([[t.hash, [original]]]))!.assets[0]
      expect(r.outside).toBe(original.to === dest ? 0n : original.amount)
      expect(r.uncovered).toBe(r.outside)
    }
})
test('bind every RPC observation to the horizon transaction', () => {
  expect(agrees(t.hash, x, proof)).toBe(true)
  for (const [k, v] of Object.entries(proof)) {
    expect(
      agrees(t.hash, x, {
        ...proof,
        [k]: typeof v === 'string' ? v + 'x' : typeof v === 'boolean' ? !v : v + 1,
      }),
    ).toBe(false)
    expect(agrees(t.hash, x, { ...proof, [k]: undefined })).toBe(false)
  }
  for (const index of ['3', NaN, -1, 0, 3.2, 1048576])
    expect(agrees(t.hash, x, { ...proof, applicationOrder: index })).toBe(false)
})
const read: typeof discoverPayments = async (hash, _sig, observe) => {
  observe?.(hash, x.position, x)
  return ops
}
const task = () => new AbortController()
test('no implicit RPC requests, deduplicate by hash and fail closed on disagreement', async () => {
  const requests: unknown[] = []
  const call: Transport = async <T>(method: string, params?: unknown) => {
    requests.push([method, params])
    return (method === 'getNetwork' ? { passphrase: NETWORK } : proof) as T
  }
  expect((await readExport(entries, task().signal, false, read, call)).verified).toBe(false)
  expect(requests).toEqual([])
  expect((await readExport(entries, task().signal, true, read, call)).verified).toBe(true)
  expect(requests).toEqual([
    ['getNetwork', undefined],
    ['getTransaction', { hash: t.hash }],
  ])
  for (const error of [{ status: 'NOT_FOUND' }, { status: 'FAILED' }, { resultXdr: 'missing' }]) {
    const conflict: Transport = async <T>(method: string) =>
      (method === 'getNetwork' ? { passphrase: NETWORK } : { ...proof, ...error }) as T
    await expect(readExport(entries, task().signal, true, read, conflict)).rejects.toThrow()
  }
  await expect(
    readExport(
      entries,
      task().signal,
      true,
      async () => {
        throw Error()
      },
      call,
    ),
  ).rejects.toThrow()
  const canceled = task()
  const late: Transport = async <T>(method: string) => {
    if (method === 'getTransaction') canceled.abort()
    return (method === 'getNetwork' ? { passphrase: NETWORK } : proof) as T
  }
  await expect(readExport(entries, canceled.signal, true, read, late)).rejects.toThrow()
})
test('all 64 routing lists with the same balance agree with an exhaustive assignment oracle', () => {
  const choices = [...ops.map((p) => p.to), entries[1].to]
  let aligned = 0,
    gaps = 0,
    hiddenFromSingleLookups = 0
  for (const a of choices)
    for (const b of choices)
      for (const c of choices) {
        const targets = [a, b, c]
        const rows = entries.map((r, i) => ({ ...r, to: targets[i] }))
        const report = coverage(rows, sender, data)!.assets[0]
        // Independent enumeration of all six possible one-to-one assignments.
        let best = 0
        for (const first of [0, 1, 2])
          for (const second of [0, 1, 2]) {
            if (first === second) continue
            const order = [first, second, 3 - first - second]
            best = Math.max(best, order.filter((j, i) => ops[j].to === targets[i]).length)
          }
        expect(report.sent).toBe(report.expected)
        expect(report.uncovered).toBe(BigInt(3 - best) * 10000000n)
        expect(report.outside).toBe(report.uncovered)
        if (!report.outside) aligned++
        else {
          gaps++
          if (targets.every((dest) => ops.some((p) => p.to === dest))) hiddenFromSingleLookups++
        }
      }
  expect({ aligned, gaps, hiddenFromSingleLookups }).toEqual({
    aligned: 6,
    gaps: 58,
    hiddenFromSingleLookups: 21,
  })
})
