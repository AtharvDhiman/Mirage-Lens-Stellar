import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { NETWORK, readState, decodeOrder, type Entries, type Entry, type Transport } from '../src/chain'
import { live, validateBundle } from '../src/verify'

const bundle = validateBundle(readFileSync('evidence/testnet/bundle.json', 'utf8'))
const { id, state } = bundle.cases[3]
const [order, first, second] = state.entries
const deployment: Entries = JSON.parse(readFileSync('evidence/testnet/deployment.json', 'utf8')).inst

// Use the published deployment, complete order and transactions. Only the
// availability of persistent records varies, without modifying any stored XDR.
function transport(batch: (attempt: number) => Entry[]): Transport {
  let reads = 0
  return (async (method, params) => {
    const { keys, startLedger, hash } = (params ?? {}) as {
      keys: string[]
      startLedger: number
      hash: string
    }
    switch (method) {
      case 'getNetwork':
        return { passphrase: NETWORK }
      case 'getLedgerEntries':
        if (keys[0] === deployment.entries[0].key) return deployment
        expect(keys[0]).toBe(order.key)
        return {
          latestLedger: state.latestLedger,
          entries: keys.length === 1 ? [order] : batch(++reads),
        }
      case 'getEvents':
        return {
          events: bundle.transactions
            .filter((tx) => tx.ledger === startLedger)
            .map((tx) => ({ txHash: tx.hash, ledger: tx.ledger })),
        }
      case 'getTransaction':
        return bundle.transactions.find((tx) => tx.hash === hash)
      default:
        throw Error('Unexpected method ' + method)
    }
  }) as Transport
}

it('retains contract counters and checked earlier receipts when a later installment is absent', async () => {
  const call = transport(() => [first, order])
  const { report, ledger } = await live(id, [], undefined, call)
  expect(ledger).toBe(state.latestLedger)
  expect(report.order).toMatchObject({ id, count: 2, approved: 400000000n, paid: 400000000n })
  expect(report.checked).toBe(250000000n)
  expect(report.returned).toBeNull()
  expect(report.remaining).toBeNull()
  expect(report.errors.join(' ')).toMatch(/record 2 of 2 missing or archived/)
  expect(report.errors).not.toContain('Stored amounts conflict')
  await expect(readState(id, undefined, call)).rejects.toThrow('archived')
  expect(() => decodeOrder(id, { ...state, entries: [order, first] })).toThrow()
})

it('never shifts a later receipt into an expired slot or claims a zero refund', async () => {
  const expired = { ...first, liveUntilLedgerSeq: state.latestLedger - 1 }
  const call = transport(() => [second, expired, order])
  const { report } = await live(id, [], undefined, call)
  expect(report.order.paid).toBe(400000000n)
  expect(report.order.parts).toHaveLength(0)
  expect(report.rows.map((row) => row.status)).toEqual(['Purchase', 'Approved'])
  expect(report.errors.join(' ')).toMatch(/record 1 of 2 missing or archived/)
  expect(report.returned).toBeNull()
  expect(report.remaining).toBeNull()
  await expect(readState(id, undefined, call)).rejects.toThrow('archived')
})

it('requires a fresh, matching order in the same batch, even if the first read succeeded', async () => {
  for (const rows of [
    [first, second],
    [{ ...order, liveUntilLedgerSeq: state.latestLedger - 1 }],
    [{ ...order, xdr: bundle.cases[0].state.entries[0].xdr }],
    [order, order],
  ])
    await expect(
      live(
        id,
        [],
        undefined,
        transport(() => rows),
      ),
    ).rejects.toThrow()
})

it('withholds a conclusion when a record disappears between the two reads', async () => {
  const call = transport((i) => (i === 1 ? [order, first, second] : [order, first]))
  const { report } = await live(id, [], undefined, call)
  expect(report.errors).toContain('Order changed during verification. Recheck.')
  expect(report.returned).toBeNull()
  expect(report.remaining).toBeNull()
})

it('a fresh recheck can verify all installments once restored', async () => {
  const call = transport(() => [second, first, order])
  const { report } = await live(id, [], undefined, call)
  expect(report.errors).toEqual([])
  expect(report.returned).toBe(400000000n)
  expect(report.remaining).toBe(0n)
  expect((await readState(id, undefined, call)).order.parts).toHaveLength(2)
})
