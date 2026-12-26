import type { Proof, Report } from './verify'

// Split the contract's 32 possible payouts into halves. Each side visits at
// most 65,536 subsets. Count every match, retaining only two example paths.
export function combinations(values: bigint[], target: bigint) {
  if (values.length > 32 || values.some((v) => v <= 0n) || target <= 0n)
    throw Error('Expected up to 32 positive payouts and a positive total.')
  const middle = Math.floor(values.length / 2)
  const paths: number[][] = []
  let count = 0
  const buckets = new Map<bigint, { count: number; first: number; second?: number }>()
  function walk(start: number, end: number, visit: (sum: bigint, mask: number) => void) {
    function branch(i: number, sum: bigint, mask: number) {
      if (sum > target) return
      if (i === end) return visit(sum, mask)
      branch(i + 1, sum, mask)
      branch(i + 1, sum + values[i], mask | (1 << (i - start)))
    }
    branch(start, 0n, 0)
  }
  walk(0, middle, (sum, mask) => {
    const entry = buckets.get(sum)
    if (!entry) buckets.set(sum, { count: 1, first: mask })
    else {
      entry.count++
      entry.second ??= mask
    }
  })
  walk(middle, values.length, (sum, mask) => {
    const entry = buckets.get(target - sum)
    if (!entry) return
    count += entry.count
    if (paths.length === 2) return
    for (const left of [entry.first, entry.second]) {
      if (left === undefined || paths.length === 2) break
      paths.push(
        values.flatMap((_, i) =>
          (i < middle ? left & (1 << i) : mask & (1 << (i - middle))) ? [i] : [],
        ),
      )
    }
  })
  return { count, paths }
}

// Only consume reconciled rows. Walking the contract's part list restores
// payout order even when the network returned events out of sequence.
export function checkedParts(report: Report) {
  const { order, rows, errors, returned } = report
  if (errors.length || returned === null || order.parts.length !== order.count || order.count > 32)
    return
  const parts: { proof: Proof; row: number }[] = []
  const seen = new Set<string>()
  let total = 0n
  for (const part of order.parts) {
    const row = rows.findIndex((r) => r.status === 'Included' && r.proof?.part === part.id)
    const proof = rows[row]?.proof
    if (
      !proof ||
      seen.has(proof.hash) ||
      proof.amount <= 0n ||
      proof.amount !== part.amount ||
      proof.id !== order.id ||
      proof.to !== order.buyer ||
      proof.asset !== order.asset
    )
      return
    seen.add(proof.hash)
    parts.push({ proof, row })
    total += proof.amount
  }
  if (total !== returned || rows.filter((r) => r.status === 'Included').length !== parts.length) return
  return parts
}
