import { readFileSync } from 'node:fs'
import { Address, nativeToScVal, scValToNative, xdr } from '@stellar/stellar-sdk'
import { expect, it } from 'vitest'
import { CONTRACT, NETWORK, USDC, XLM, decodeOrder, hex, type Order } from '../src/chain'
import {
  assertSuccess,
  inspect,
  reconcile,
  validateBundle,
  type Capture,
  type Proof,
} from '../src/verify'

const read = (path: string) => readFileSync('evidence/' + path + '.json', 'utf8')
const xlm = validateBundle(read('testnet/bundle'))
const usdc = validateBundle(read('testnet/usdc'))
const extension: { transactions: Capture[] } = JSON.parse(read('varial/archive'))
const { upload, create }: { upload: Capture; create: Capture } = JSON.parse(read('testnet/deployment'))
const captures = [...xlm.transactions, ...usdc.transactions, ...extension.transactions]

it('pairs each recorded host result with its own ordered events and return value', () => {
  const all = [...captures, upload, create]
  expect(all.length).toBe(18)
  for (const [i, capture] of all.entries()) {
    expect(() => assertSuccess(capture)).not.toThrow()
    // Model a mixed export from adjacent records, keeping the envelope and
    // transaction ID together. Both raw results individually report success.
    const resultXdr = all[(i + 1) % all.length].resultXdr
    expect(() => assertSuccess({ ...capture, resultXdr })).toThrow('execution result')
  }
})

it('checks actual refund storage writes, including the replay marker, against the payment', () => {
  let n = 0
  for (const capture of captures) {
    const p = inspect(capture)
    if (p.kind !== 'refund') continue
    n++
    const meta = xdr.TransactionMeta.fromXDR(capture.resultMetaXdr, 'base64')
    if (meta.type !== 'v4') throw Error('Expected v4 metadata')
    const op = meta.v4.operations[0]
    const writes = op.changes.flatMap((change) => {
      if (change.type === 'ledgerEntryRemoved') return []
      const { data } = change.value
      if (
        data.type !== 'contractData' ||
        Address.fromScAddress(data.contractData.contract).toString() !== CONTRACT
      )
        return []
      expect(data.contractData.durability).toEqual(xdr.ContractDataDurability.persistent)
      const [kind, id, index] = scValToNative(data.contractData.key)
      expect(hex(id)).toBe(p.id)
      return [{ kind, index, action: change.type, value: scValToNative(data.contractData.val) }]
    })
    const record = (kind: string, action: string) => {
      const found = writes.filter((w) => w.kind === kind && w.action === action)
      expect(found).toHaveLength(1)
      return found[0]
    }
    const before = record('Order', 'ledgerEntryState').value
    const after = record('Order', 'ledgerEntryUpdated').value
    const part = record('Part', 'ledgerEntryCreated')
    const guard = record('Used', 'ledgerEntryCreated')
    expect(after).toEqual({ ...before, count: before.count + 1, paid: before.paid + p.amount })
    expect(after).toMatchObject({
      buyer: p.to,
      merchant: p.from,
      asset: p.asset,
      paid: p.paid,
      approved: p.approved,
    })
    expect(part.index).toBe(before.count)
    expect(hex(part.value.id)).toBe(p.part)
    expect(part.value).toMatchObject({ ledger: p.ledger, amount: p.amount, paid: p.paid })
    expect(hex(guard.index)).toBe(p.part)
    expect(guard.value).toBe(part.index)
  }
  expect(n).toBe(7)
})

const id = (n: number) => n.toString(16).padStart(64, '0')
it('checks stored installment identity, sequence and totals before preparing another payment', () => {
  const example = xlm.cases.find((c) => c.state.entries.length === 3)!
  const { state } = example
  const [first, last] = decodeOrder(example.id, state).parts
  const changed = (i: number, key: string, value: xdr.ScVal) => {
    const entries = state.entries.slice()
    const data = xdr.LedgerEntryData.fromXDR(entries[i].xdr, 'base64')
    if (data.type !== 'contractData') throw Error('Expected contract data')
    const record = data.contractData
    if (record.val.type !== 'scvMap' || !record.val.map) throw Error('Expected map')
    const fields = record.val.map.map((f) =>
      scValToNative(f.key) === key ? new xdr.ScMapEntry({ key: f.key, val: value }) : f,
    )
    const updated = xdr.LedgerEntryData.contractData(
      new xdr.ContractDataEntry({ ...record, val: xdr.ScVal.scvMap(fields) }),
    )
    entries[i] = { ...entries[i], xdr: updated.toXDR('base64') }
    return () => decodeOrder(example.id, { ...state, entries })
  }
  expect(changed(2, 'ledger', xdr.ScVal.scvU32(first.ledger))).not.toThrow()
  expect(changed(2, 'ledger', xdr.ScVal.scvU32(first.ledger - 1))).toThrow('installment')
  expect(changed(2, 'ledger', xdr.ScVal.scvU32(state.latestLedger + 1))).toThrow('installment')
  expect(changed(2, 'id', xdr.ScVal.scvBytes(Buffer.from(first.id, 'hex')))).toThrow('installment')
  expect(changed(2, 'id', xdr.ScVal.scvBytes(new Uint8Array(32)))).toThrow('installment')
  expect(changed(1, 'amount', nativeToScVal(0n, { type: 'i128' }))).toThrow('installment')
  expect(changed(2, 'paid', nativeToScVal(last.amount, { type: 'i128' }))).toThrow('installment')
  expect(changed(0, 'paid', nativeToScVal(first.amount, { type: 'i128' }))).toThrow('contract total')
})

const { buyer, merchant } = decodeOrder(xlm.cases[0].id, xlm.cases[0].state)
const maximum = 9_223_372_036_854_775_807n

// An independent two-account book. Observe the buyer's balance after the sale
// and compare every later balance delta with the verifier's counted receipts.
function exercise(asset: string, amounts: bigint[], price: bigint) {
  const cap = amounts.reduce((a, b) => a + b, 0n)
  const order: Order = {
    id: id(500),
    buyer,
    merchant,
    asset,
    amount: price,
    approved: 0n,
    paid: 0n,
    count: 0,
    parts: [],
    ledger: 1,
    approval_ledger: 0,
  }
  const sale: Proof = {
    id: order.id,
    hash: id(100),
    network: NETWORK,
    contract: CONTRACT,
    from: buyer,
    to: merchant,
    asset,
    kind: 'purchase',
    amount: price,
    part: id(0),
    ledger: 1,
    approved: 0n,
    paid: 0n,
    op: 0,
    event: 1,
    transfer: 0,
    fee: 100n,
    at: 1,
  }
  const wallet = { buyer: maximum, merchant: 0n }
  wallet.buyer -= price
  wallet.merchant += price
  const afterSale = wallet.buyer
  expect(reconcile(order, [sale]).remaining).toBeNull()
  order.approved = cap
  order.approval_ledger = 2
  const approval: Proof = {
    ...sale,
    hash: id(101),
    from: merchant,
    to: buyer,
    kind: 'approval',
    amount: cap,
    approved: cap,
    ledger: 2,
    event: 0,
    transfer: undefined,
  }
  const receipts = [sale, approval]
  const promised = reconcile(order, receipts)
  expect([promised.returned, promised.remaining]).toEqual([0n, cap])
  for (const [i, amount] of amounts.entries()) {
    wallet.buyer += amount
    wallet.merchant -= amount
    order.count++
    order.paid += amount
    // Some consecutive operations share a ledger.
    const part = { id: id(i + 1), amount, paid: order.paid, ledger: 3 + Math.floor(i / 2) }
    order.parts.push(part)
    const receipt: Proof = {
      ...approval,
      hash: id(i + 200),
      kind: 'refund',
      part: part.id,
      ledger: part.ledger,
      amount,
      paid: part.paid,
      event: 1,
      transfer: 0,
    }
    receipts.push(receipt)
    const evidence = [receipt, ...receipts.toReversed(), sale, approval]
    const report = reconcile(order, evidence)
    expect(report.errors).toEqual([])
    expect(report.checked).toBe(wallet.buyer - afterSale)
    expect(report.returned).toBe(price - wallet.merchant)
    expect(report.remaining).toBe(wallet.merchant - (price - cap))
    expect(report.rows.filter((r) => r.status === 'Included')).toHaveLength(i + 1)
    const missing = receipts[2 + (i % 3)].hash
    const incomplete = reconcile(
      order,
      evidence.filter((r) => r.hash !== missing),
    )
    expect(incomplete.errors.length).toBeGreaterThan(0)
    expect(incomplete.remaining).toBeNull()
    expect(incomplete.returned).toBeNull()
  }
}

for (const [symbol, asset] of [
  ['XLM', XLM],
  ['USDC', USDC],
]) {
  it('matches every ' + symbol + ' payment prefix against an independent atomic-unit ledger', () => {
    for (let count = 1; count <= 32; count++) {
      const tiny = Array<bigint>(count).fill(1n)
      const mixed = tiny.map((_, index) => BigInt(((count * 97 + index * 173) % 997) + 1) * 1000001n)
      const high = tiny.map((_, index) => (index === count - 1 ? maximum - BigInt(count - 1) : 1n))
      exercise(asset, tiny, BigInt(count) + 1n)
      exercise(asset, mixed, 100_000_000_000n)
      exercise(asset, high, maximum)
    }
  })
}
