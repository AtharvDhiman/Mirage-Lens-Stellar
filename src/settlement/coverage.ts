import { hashes, signature, type LedgerData } from './sdp'
import { plainAccount, type Entry } from './sdpInput'
import type { RailPayment } from './rail'

type Group = {
  code: string
  issuer: string
  amount: bigint
  to: string
  records: number[]
  operations: string[]
}
type Asset = {
  code: string
  issuer: string
  expected: bigint
  sent: bigint
  uncovered: bigint
  outside: bigint
  groups: Group[]
}

// Each connected component is a complete bipartite graph. Any operation
// matching one of these rows could match any other row in the group.
// Compute the best possible coverage without choosing winners or trusting notes.
export function coverage(entries: Entry[], sender: string, data: LedgerData, skipped = 0) {
  const requested = hashes(entries)
  if (!plainAccount(sender) || !requested.length || skipped || requested.some((h) => !data.has(h)))
    return null
  const groups = new Map<string, Group>()
  const assets = new Map<string, Asset>()
  function group(row: Entry | RailPayment) {
    const key = signature(row)
    let g = groups.get(key)
    if (!g) {
      const { code, issuer, to } = row
      g = { code, issuer, to, amount: row.amount!, records: [], operations: [] }
      groups.set(key, g)
    }
    return g
  }
  let excluded = 0,
    otherSenders = 0
  for (const e of entries) {
    if (e.issue) {
      excluded++
      continue
    }
    group(e).records.push(e.row)
  }
  const seen = new Set<string>()
  for (const hash of requested) {
    for (const p of data.get(hash)!) {
      if (p.hash !== hash || seen.has(p.operation)) return null
      seen.add(p.operation)
      if (p.from !== sender) {
        otherSenders++
        continue
      }
      group(p).operations.push(p.operation)
    }
  }
  for (const g of groups.values()) {
    const { code, issuer, amount } = g
    const key = code + '/' + issuer
    const asset: Asset = assets.get(key) ?? {
      code,
      issuer,
      expected: 0n,
      sent: 0n,
      uncovered: 0n,
      outside: 0n,
      groups: [],
    }
    const a = g.records.length,
      b = g.operations.length
    asset.expected += amount * BigInt(a)
    asset.sent += amount * BigInt(b)
    asset.uncovered += amount * BigInt(Math.max(0, a - b))
    asset.outside += amount * BigInt(Math.max(0, b - a))
    if (a !== b) asset.groups.push(g)
    assets.set(key, asset)
  }
  return { assets: Array.from(assets.values()), excluded, otherSenders }
}
