import { network, rpcCall, type Transport } from '../chain'
import { discoverPayments, type Execution } from './rail'
import { hashes, lookupExport } from './sdp'
import type { Entry } from './sdpInput'

// Two API views of the same Testnet. Do not treat agreement as a proof of inclusion.
export function agrees(hash: string, tx: Execution, rpc: Record<string, unknown>) {
  const index = rpc.applicationOrder
  return (
    rpc.status === 'SUCCESS' &&
    rpc.txHash === hash &&
    rpc.ledger === tx.ledger &&
    typeof index === 'number' &&
    Number.isInteger(index) &&
    index > 0 &&
    index < 1048576 &&
    (BigInt(tx.ledger) << 32n) + (BigInt(index) << 12n) === tx.position &&
    rpc.createdAt === String(Date.parse(tx.at) / 1000) &&
    rpc.feeBump === tx.sponsored &&
    rpc.envelopeXdr === tx.envelope &&
    rpc.resultXdr === tx.result
  )
}

export async function readExport(
  entries: Entry[],
  signal: AbortSignal,
  strict: boolean,
  read = discoverPayments,
  call: Transport = rpcCall,
) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(60000)])
  const captures = new Map<string, Execution>()
  const eligible = hashes(entries)
  if (eligible.length > 12) throw Error('Too many transactions.')
  const data = await lookupExport(entries, deadline, (hash, task, observe) =>
    read(hash, task, (inner, start, tx) => {
      if (tx) captures.set(hash, tx)
      observe?.(inner, start, tx)
    }),
  )
  let skipped = 0
  for (const hash of data.keys()) {
    const proof = captures.get(hash)
    if (!proof) throw Error('No execution record.')
    skipped += proof.skipped
  }
  if (strict && eligible.length) {
    // Do not publish even a partial report when strict checking was requested.
    if (data.size !== eligible.length || skipped) throw Error('Missing or unsupported Horizon evidence.')
    await network(deadline, call)
    for (const hash of eligible) {
      deadline.throwIfAborted()
      const rpc = await call<Record<string, unknown>>('getTransaction', { hash }, deadline)
      if (!agrees(hash, captures.get(hash)!, rpc)) throw Error('RPC evidence missing or inconsistent.')
    }
  }
  deadline.throwIfAborted()
  return { data, skipped, verified: strict && eligible.length > 0 }
}
