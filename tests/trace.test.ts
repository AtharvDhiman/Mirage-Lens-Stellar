import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { checkedParts, combinations } from '../src/trace'
import { replay, validateBundle } from '../src/verify'
import { MAX } from '../src/chain'

const read = (name: string, i: number) =>
  replay(validateBundle(readFileSync('evidence/testnet/' + name + '.json', 'utf8')), i)

it('keeps only verified payouts, excluding repeated and unrelated rows', () => {
  const report = read('bundle', 0)
  expect(checkedParts(report)?.map((p) => p.proof.amount)).toEqual([250000000n])
  expect(checkedParts({ ...report, errors: ['missing'] })).toBeUndefined()
  expect(checkedParts({ ...report, returned: null })).toBeUndefined()
  expect(checkedParts({ ...report, returned: 400000000n })).toBeUndefined()
  expect(checkedParts({ ...report, rows: report.rows.concat(report.rows) })).toBeUndefined()
})
it('restores contract order and keeps equal transfers distinct', () => {
  const report = read('usdc', 2)
  report.rows.reverse()
  const parts = checkedParts(report)!
  expect(parts.map((p) => p.proof.part)).toEqual(report.order.parts.map((p) => p.id))
  expect(
    combinations(
      parts.map((p) => p.proof.amount),
      10000000n,
    ).count,
  ).toEqual(2)
  expect(
    combinations(
      parts.map((p) => p.proof.amount),
      20000000n,
    ).paths,
  ).toEqual([[0, 1]])
})
it('preserves stroops at the account limit and never reuses a part', () => {
  expect(combinations([MAX - 2n, 1n], MAX)).toEqual({ count: 0, paths: [] })
  expect(combinations([MAX - 2n, 2n], MAX).paths).toEqual([[0, 1]])
  expect(combinations([18n, 2n, 15n], 33n).paths).toEqual([[0, 2]])
  expect(combinations([15n], 30n).count).toEqual(0)
  expect(() => combinations([1n], 0n)).toThrow()
  expect(() => combinations([-1n], 1n)).toThrow()
  expect(() => combinations(Array(33).fill(1n), 1n)).toThrow()
})
it('counts every combination at the 32-payout cap without emitting millions of paths', () => {
  const { count, paths } = combinations(Array(32).fill(1n), 16n)
  expect(count).toBe(601080390)
  expect(paths.length).toBe(2)
  expect(paths[0]).not.toEqual(paths[1])
  expect(paths.every((row) => row.length === 16 && new Set(row).size === 16)).toBe(true)
})
it('agrees with exhaustive enumeration on varied small orders', () => {
  for (let size = 1; size <= 10; size++) {
    const values = Array.from({ length: size }, (_, i) => BigInt(1 + ((i * i) % 7)))
    let sums = [0n]
    for (const v of values) sums = sums.concat(sums.map((n) => n + v))
    for (let n = 1n; n <= 40n; n++) {
      const { count, paths } = combinations(values, n)
      expect(count).toEqual(sums.filter((sum) => sum === n).length)
      expect(paths.length).toEqual(Math.min(2, count))
      for (const path of paths) expect(path.reduce((v, i) => v + values[i], 0n)).toEqual(n)
    }
  }
})
