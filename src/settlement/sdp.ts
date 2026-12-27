import { groups } from './groups'
import { RpcBackoff } from '../chain'
import { plainAccount, type Entry } from './sdpInput'
import { discoverPayments, type RailPayment } from './rail'

export const actions = {
  'One candidate': 'Compare the operation with the payout record before linking it.',
  'Reference agrees':
    'The supplied operation matches these fields. Verify the underlying obligation separately.',
  'Several candidates':
    'Check individual operation IDs in the original payout manifest. Do not assign by row order.',
  'Extra candidates':
    'More payments than rows have these details. Investigate possible extra payments or missing rows.',
  'Too few payments': 'Multiple claims compete for too few payments. Keep all of them open.',
  'Reference reused': 'The same operation was entered twice. Ask for the original allocation.',
  'Reference differs': 'The supplied operation does not match the expected payment.',
  'Check related rows': 'Review the conflicting export rows before assigning this payment.',
  'No candidate': 'Check the account, amount, issuer and payment type. This does not prove failure.',
  'No evidence': 'Check Testnet history or try again. Never resend based on a missing lookup.',
  'Repeated ID': 'The same source payment ID appears more than once. Check the export.',
  'Not successful': 'The export does not report success. Ask the operator for the latest status.',
  'Check fields': 'Check the original record. Use public Testnet accounts and exact amounts.',
  'No hash': 'Request the Stellar transaction hash from the operator.',
}
export type Choice = keyof typeof actions
export type LedgerData = Map<string, RailPayment[]>
export type Notes = Record<number, string>
export function hashes(entries: Entry[]) {
  return [...new Set(entries.filter((r) => !r.issue).map((r) => r.hash))]
}

export async function lookupExport(entries: Entry[], signal: AbortSignal, read = discoverPayments) {
  const data: LedgerData = new Map()
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(60000)])
  const refs = hashes(entries)
  if (refs.length > 12) throw Error('Too many transactions.')
  // Distinct export hashes cannot share an inner execution, Horizon transaction
  // position or operation. Retain the original owner to catch third aliases too.
  const owners = new Map<string, string>()
  const rejected = new Set<string>()
  function reserve(key: string, hash: string) {
    const first = owners.get(key)
    if (first === undefined) owners.set(key, hash)
    else {
      rejected.add(first)
      rejected.add(hash)
    }
  }
  for (const hash of refs) {
    deadline.throwIfAborted()
    try {
      let execution = hash
      let position: bigint | undefined
      const list = await read(hash, deadline, (inner, start) => {
        execution = inner
        position = start
      })
      if (list.length > 100 || !list.every((p) => p.hash === hash)) continue
      reserve('execution/' + execution, hash)
      if (position !== undefined) reserve('position/' + position, hash)
      for (const p of list) reserve('operation/' + p.operation, hash)
      data.set(hash, list)
    } catch (error) {
      deadline.throwIfAborted()
      if (error instanceof RpcBackoff) throw error
      // A failed lookup leaves this hash absent from the evidence map.
    }
  }
  deadline.throwIfAborted()
  for (const hash of rejected) data.delete(hash)
  return data
}

export const signature = (row: Entry | RailPayment) =>
  [row.hash, row.to, row.code, row.issuer, row.amount].join('/')

export function compare(entries: Entry[], sender: string, data: LedgerData, notes: Notes = {}) {
  if (!plainAccount(sender)) throw Error('Provide the distribution account.')
  const sameFields = groups(entries, signature)
  const byPayment = new Map<string, RailPayment[]>()
  for (const [hash, items] of data) {
    for (const [key, group] of groups(
      items.filter((p) => p.hash === hash && p.from === sender && p.to !== sender),
      signature,
    ))
      byPayment.set(key, group)
  }
  const reference = (e: Entry) => notes[e.row]?.trim().replace(/^op_/, '') ?? ''
  const references = groups(entries, reference)
  return entries.map((entry) => {
    const k = signature(entry)
    const peers = sameFields.get(k)!
    const observations = data.get(entry.hash)
    const options = entry.issue ? [] : (byPayment.get(k) ?? [])
    const ref = reference(entry)
    function decide(): Choice {
      if (entry.issue) return entry.issue
      if (!observations) return 'No evidence'
      if (!options.length) return 'No candidate'
      if (peers.some((p) => p.issue)) return 'Check related rows'
      if (options.length < peers.length) return 'Too few payments'
      if (options.length > peers.length) return 'Extra candidates'
      if (ref) {
        if (!options.some((o) => o.operation === ref)) return 'Reference differs'
        if (references.get(ref)!.length > 1) return 'Reference reused'
        return 'Reference agrees'
      }
      return options.length === 1 ? 'One candidate' : 'Several candidates'
    }
    const state = decide()
    return { entry, options, state, action: actions[state], peers: peers.map((p) => p.row) }
  })
}
export type ExportDecision = ReturnType<typeof compare>[number]
export function exportReview(rows: ExportDecision[], live: boolean, verified = false) {
  return (
    [
      'evidence,export_record,status,rows_with_same_fields,candidates,result,next_step',
      ...rows.map(({ entry, peers, options, state, action }) =>
        [
          verified && live ? 'Horizon + RPC Testnet' : live ? 'Horizon Testnet' : 'Testnet replay',
          entry.row,
          entry.status,
          peers.length,
          entry.issue || state === 'No evidence' ? 'unknown' : options.length,
          state,
          '"' + action + '"',
        ].join(','),
      ),
    ].join('\r\n') + '\r\n'
  )
}
