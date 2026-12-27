import { recipient } from './accounts'
import { plainAccount, type RetryEntry, type Entry } from './sdpInput'
import type { LedgerData } from './sdp'
import type { RailPayment } from './rail'

// The pilot only checks successful export rows. Here a non-success row with a
// hash is itself a reason to look. Project distinct references for transport
// without changing the status or eligibility of the original record.
export function retryReferences(rows: RetryEntry[]): Entry[] {
  const unique = new Map<string, Entry>()
  for (const row of rows)
    if (row.hash && !row.invalid) unique.set(row.hash, { ...row, issue: undefined })
  return [...unique.values()]
}

export const advice = {
  'Check input': 'Correct the fields or duplicate payment ID in the original export.',
  'Status conflict':
    'The referenced transaction contains a compatible payment. Request the operation assignment before any retry.',
  'Related payment':
    'Check the earlier record and allocation for this external reference. It may cover the proposed payment.',
  'Same payment details':
    'Compare the two instructions. A matching transfer may be a separate obligation.',
  'Route changed':
    'Check the original routing ID and the custodian ledger. A base account can serve different recipients.',
  'Reference repeated': 'Check the original instructions and status history for the related records.',
  'No match in scope':
    'Request more history and verify the original instruction. This result cannot establish failure.',
} as const
export type Reason = keyof typeof advice
type Finding = {
  entry: RetryEntry
  reason: Reason
  candidates: RailPayment[]
  alternate: RailPayment[]
  linked: number[]
}

export function reviewRetries(
  rows: RetryEntry[],
  sender: string,
  data: LedgerData,
  skipped = 0,
): Finding[] {
  const refs = retryReferences(rows)
  if (!plainAccount(sender) || !refs.length || skipped || data.size !== refs.length)
    throw Error('Incomplete payment history.')
  const seen = new Set<string>()
  const byDetail = new Map<string, RailPayment[]>()
  const key = (x: RetryEntry | RailPayment) => [x.to, x.code, x.issuer, x.amount].join('/')
  for (const { hash } of refs) {
    const payments = data.get(hash)
    if (!payments || payments.length > 100) throw Error('Missing transaction evidence.')
    for (const p of payments) {
      if (p.hash !== hash || seen.has(p.operation) || p.amount <= 0n)
        throw Error('Conflicting evidence.')
      seen.add(p.operation)
      if (p.from !== sender) continue
      const group = byDetail.get(key(p)) ?? []
      group.push(p)
      byDetail.set(key(p), group)
    }
  }
  const byRow = new Map(rows.map((r) => [r.row, r]))
  return rows
    .filter((r) => r.status !== 'SUCCESS' || r.issue)
    .map((entry): Finding => {
      const hold = entry.invalid || entry.status === 'SUCCESS'
      const candidates = hold ? [] : (byDetail.get(key(entry)) ?? [])
      const target = recipient(entry.to)
      const alternate: RailPayment[] = []
      const linked: number[] = []
      for (const n of entry.related) {
        const prior = byRow.get(n)
        if (!prior || prior.invalid || !prior.hash || hold) continue
        const witnesses = (byDetail.get(key(prior)) ?? []).filter((p) => p.hash === prior.hash)
        if (!witnesses.length) continue
        if (key(entry) === key(prior)) linked.push(n)
        else if (
          target &&
          target.base === recipient(prior.to)?.base &&
          prior.to !== entry.to &&
          entry.code === prior.code &&
          entry.issuer === prior.issuer &&
          entry.amount === prior.amount
        )
          alternate.push(...witnesses)
      }
      // Never assign candidates to rows. One operation may raise several warnings.
      const reason: Reason = hold
        ? 'Check input'
        : candidates.some((p) => p.hash === entry.hash)
          ? 'Status conflict'
          : linked.length
            ? 'Related payment'
            : alternate.length
              ? 'Route changed'
              : candidates.length
                ? 'Same payment details'
                : entry.related.length
                  ? 'Reference repeated'
                  : 'No match in scope'
      return { entry, reason, candidates, linked, alternate: [...new Set(alternate)] }
    })
}

export function maskedRetries(results: Finding[], live: boolean) {
  return (
    [
      'source,record,reason,matching_operations,alternate_route_operations,related_records,next_step',
      ...results.map(({ entry, reason, candidates, alternate }) =>
        [
          live ? 'Horizon + RPC Testnet' : 'Testnet replay',
          entry.row,
          reason,
          reason === 'Check input' ? 'unknown' : candidates.length,
          reason === 'Check input' ? 'unknown' : alternate.length,
          entry.related.length,
          '"' + advice[reason] + '"',
        ].join(','),
      ),
    ].join('\r\n') + '\r\n'
  )
}
