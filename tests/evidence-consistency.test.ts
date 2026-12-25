import { expect, it } from 'vitest'
import { decodeOrder, NETWORK, type Transport } from '../src/chain'
import { live, receipt } from '../src/verify'
import { cases, transactions } from '../evidence/testnet/bundle.json'
import { inst } from '../evidence/testnet/deployment.json'

const { id, state } = cases[3]
const final = transactions.at(-1)!

it('withholds both totals if the public lookup returns a conflicting transaction reference', async () => {
  // Serve the captured order and all its original transaction envelopes. Only the
  // hash returned by the RPC for the last payment disagrees with the request.
  const call: Transport = (async (method, params) => {
    const { keys, startLedger, hash } = (params ?? {}) as {
      keys: string[]
      startLedger: number
      hash: string
    }
    if (method === 'getNetwork') return { passphrase: NETWORK }
    if (method === 'getLedgerEntries') {
      if (keys[0] === inst.entries[0].key) return inst
      return { ...state, entries: state.entries.filter((e) => keys.includes(e.key)) }
    }
    if (method === 'getEvents')
      return {
        events: transactions
          .filter((t) => t.ledger === startLedger)
          .map((t) => ({ txHash: t.hash, ledger: t.ledger })),
      }
    if (method === 'getTransaction')
      return hash === final.hash
        ? { ...final, hash: transactions[0].hash, txHash: final.hash }
        : transactions.find((t) => t.hash === hash)
    throw Error('Unexpected RPC method')
  }) as Transport
  const { report } = await live(id, [], undefined, call)
  expect(report.returned).toBeNull()
  expect(report.remaining).toBeNull()
  expect(report.checked).toBe(250000000n)
  expect(report.errors.join(' ')).toContain('response hash')
})

it('accepts a response omitting the optional hash when the envelope agrees', async () => {
  const call = (async () => ({ ...final, hash: undefined })) as Transport
  await expect(receipt(final.hash, undefined, call)).resolves.toMatchObject({ hash: final.hash })
})

it.each([0, 1, 2])('rejects an entry last modified before its recorded payout at index %i', (index) => {
  const entries = state.entries.map((e, i) =>
    i === index ? { ...e, lastModifiedLedgerSeq: e.lastModifiedLedgerSeq - 1 } : e,
  )
  expect(() => decodeOrder(id, { ...state, entries })).toThrow()
})

it('allows entries restored after the payout without moving its original ledger', () => {
  const latestLedger = state.latestLedger + 1
  const entries = state.entries.map((e) => ({ ...e, lastModifiedLedgerSeq: latestLedger }))
  expect(decodeOrder(id, { latestLedger, entries })).toEqual(decodeOrder(id, state))
})
