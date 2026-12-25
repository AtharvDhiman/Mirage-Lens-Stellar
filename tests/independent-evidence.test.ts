// No app, CLI or wallet imports. Start with the signed envelopes and operation
// changes, then compare the derived state to the saved RPC snapshots.
import { expect, it } from 'vitest'
import {
  Address,
  Asset,
  hash,
  Keypair,
  Networks,
  scValToNative,
  StrKey,
  Transaction,
  xdr,
} from '@stellar/stellar-sdk'
import pins from '../deployments/testnet.json'
import xlm from '../evidence/testnet/bundle.json'
import circle from '../evidence/testnet/usdc.json'
import setup from '../evidence/testnet/deployment.json'
import trusts from '../evidence/testnet/trustlines.json'
import manifest from '../evidence/testnet/manifest.json'
import wallet from '../evidence/varial/archive.json'
import extension from '../evidence/varial/manifest.json'

const network = Networks.TESTNET
const native = Asset.native()
const credit = new Asset('USDC', 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5')
const captures = [
  setup.upload,
  setup.create,
  ...xlm.transactions,
  ...trusts.transactions,
  circle.funding,
  ...circle.transactions,
  ...wallet.transactions,
]
type Capture = (typeof captures)[number]
const envelope = (c: Capture) => new Transaction(c.envelopeXdr, network)
const meta = (c: Capture) => {
  const m = xdr.TransactionMeta.fromXDR(c.resultMetaXdr, 'base64')
  if (m.type !== 'v4' || m.v4.operations.length !== 1) throw Error('Expected one v4 operation')
  return m.v4
}
const hex = (v: Uint8Array) => Buffer.from(v).toString('hex')
const units = (n: number) => BigInt(n) * 10_000_000n

it('matches all 21 published references to unique signed Testnet envelopes', () => {
  const references = [...manifest.records, ...extension.transactions]
  expect(captures).toHaveLength(21)
  expect(new Set(captures.map((c) => c.hash)).size).toBe(21)
  expect(references.map((r) => r.hash)).toEqual(captures.map((c) => c.hash))
  for (const [i, capture] of captures.entries()) {
    const ref = references[i]
    const tx = envelope(capture)
    expect(hex(tx.hash())).toBe(ref.hash)
    expect(tx.signatures).toHaveLength(1)
    expect(Keypair.fromPublicKey(tx.source).verify(tx.hash(), tx.signatures[0].signature.value)).toBe(
      true,
    )
    expect(tx.operations).toHaveLength(1)
    expect(tx.operations[0].source ?? tx.source).toBe(tx.source)
    expect(ref.ledger).toBe(capture.ledger)
    if ('utc' in ref) {
      expect(new Date(Number(capture.createdAt) * 1000).toISOString()).toBe(ref.utc)
      expect(ref.url).toBe('https://stellar.expert/explorer/testnet/tx/' + ref.hash)
    }
    const result = xdr.TransactionResult.fromXDR(capture.resultXdr, 'base64')
    expect(result.result.type).toBe('txSuccess')
    expect(result.feeCharged).toBeGreaterThan(0n)
    expect(result.feeCharged).toBeLessThanOrEqual(BigInt(tx.fee))
    expect(capture.status).toBe('SUCCESS')
  }
})

it('follows the uploaded Wasm through the deployment and both instance reads', () => {
  const upload = envelope(setup.upload).operations[0]
  const create = envelope(setup.create).operations[0]
  if (
    upload.type !== 'invokeHostFunction' ||
    upload.func.type !== 'hostFunctionTypeUploadContractWasm' ||
    create.type !== 'invokeHostFunction' ||
    create.func.type !== 'hostFunctionTypeCreateContractV2'
  )
    throw Error('Wrong deployment operations')
  const digest = hex(hash(upload.func.wasm))
  expect(digest).toBe(pins.wasm)
  expect(setup.upload.hash).toBe(pins.upload)
  expect(setup.create.hash).toBe(pins.create)
  const executable = create.func.createContractV2.executable
  if (executable.type !== 'contractExecutableWasm') throw Error('Expected Wasm')
  expect(executable.wasmHash.toString()).toBe(digest)
  const deployment = meta(setup.create)
  expect(scValToNative(deployment.sorobanMeta!.returnValue!)).toBe(pins.contract)
  const instances = deployment.operations[0].changes.flatMap((c) =>
    c.type === 'ledgerEntryCreated' && c.value.data.type === 'contractData' ? [c.value.data] : [],
  )
  expect(instances).toHaveLength(1)
  const instance = instances[0].contractData
  expect(instance.key.type).toBe('scvLedgerKeyContractInstance')
  expect(Address.fromScAddress(instance.contract).toString()).toBe(pins.contract)
  if (instance.val.type !== 'scvContractInstance') throw Error('Missing instance')
  expect(instance.val.instance.executable.toXDR('hex')).toBe(executable.toXDR('hex'))
  for (const entry of [setup.inst.entries[0], wallet.instance])
    expect(entry.xdr).toBe(instances[0].toXDR('base64'))
})

// Operation changes exclude fee debit and resource refunds. Require both
// counterparties' before and after balances, not just the change for one.
function deltas(c: Capture, token: Asset) {
  const accounts = new Map<string, { before?: bigint; after?: bigint }>()
  for (const item of meta(c).operations[0].changes) {
    if (item.type !== 'ledgerEntryState' && item.type !== 'ledgerEntryUpdated') continue
    const d = item.value.data
    const a = token.isNative()
      ? d.type === 'account'
        ? d.account
        : undefined
      : d.type === 'trustline' &&
          d.value.asset.toXDR('hex') === token.toTrustLineXdrObject().toXDR('hex')
        ? d.value
        : undefined
    if (!a) continue
    const id = StrKey.encodeEd25519PublicKey(a.accountId.ed25519.toXdrObject())
    const change = accounts.get(id) ?? {}
    const key = item.type === 'ledgerEntryState' ? 'before' : 'after'
    expect(change[key]).toBeUndefined()
    change[key] = a.balance
    accounts.set(id, change)
  }
  return new Map(
    [...accounts].map(([id, { before, after }]) => {
      if (before === undefined || after === undefined) throw Error('Incomplete balance history')
      return [id, after - before] as const
    }),
  )
}

const orders = [
  {
    name: 'Partial XLM',
    id: pins.partial,
    token: native,
    calls: xlm.transactions.slice(0, 3),
    states: [xlm.cases[0].state],
    amounts: [100, 40, 25],
    due: 15,
  },
  {
    name: 'Completed XLM approval',
    id: pins.complete,
    token: native,
    calls: xlm.transactions.slice(4),
    states: xlm.cases.slice(1).map((s) => s.state),
    amounts: [100, 40, 25, 15],
    due: 0,
  },
  {
    name: 'Circle USDC',
    id: pins.usdc,
    token: credit,
    calls: circle.transactions,
    states: circle.cases.map((s) => s.state),
    amounts: [3, 2, 1, 1],
    due: 0,
  },
  {
    name: 'Varial XLM',
    id: extension.orderId,
    token: native,
    calls: wallet.transactions,
    states: [wallet.state],
    amounts: [100, 100, 25, 75],
    due: 0,
  },
]

it.each(orders)(
  '$name reconstructs receipts from ledger writes and balance changes',
  ({ id, calls, states, amounts, token, due }) => {
    const buyer = envelope(calls[0]).source
    const merchant = envelope(calls[1]).source
    expect(buyer).not.toBe(merchant)
    const contract = token.contractId(network)
    const writes = new Map<string, { xdr: string; lastModifiedLedgerSeq: number }>()
    const partKeys = new Set<string>()
    const replayKeys = new Set<string>()
    const pending = new Set(states)
    let returned = 0n
    for (const [step, c] of calls.entries()) {
      const movement = deltas(c, token)
      const expected = units(amounts[step])
      const source = step === 0 ? buyer : merchant
      const destination = step === 0 ? merchant : buyer
      const tx = envelope(c)
      const operation = tx.operations[0]
      if (
        operation.type !== 'invokeHostFunction' ||
        operation.func.type !== 'hostFunctionTypeInvokeContract'
      )
        throw Error('Missing invocation')
      const call = operation.func.invokeContract
      expect(tx.source).toBe(source)
      expect(Address.fromScAddress(call.contractAddress).toString()).toBe(pins.contract)
      expect(call.functionName.toString()).toBe(
        step === 0 ? 'buy' : step === 1 ? 'approve_refund' : 'pay_part',
      )
      expect(scValToNative(call.args.at(-1)!)).toBe(expected)
      expect(call.args).toHaveLength(step === 0 ? 5 : step === 1 ? 2 : 3)
      if (step === 0) {
        expect(scValToNative(call.args[0])).toBe(buyer)
        expect(scValToNative(call.args[1])).toBe(merchant)
        const material = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol('lens_v1'), ...call.args.slice(0, 3)])
        expect(hex(hash(material.toXDR()))).toBe(id)
        expect(scValToNative(call.args[3])).toBe(contract)
      } else expect(hex(scValToNative(call.args[0]))).toBe(id)
      const op = meta(c).operations[0]
      expect(op.events).toHaveLength(step === 1 ? 1 : 2)
      for (const receipt of op.events) expect(receipt.type).toBe(xdr.ContractEventType.contract)
      const transfers = op.events.filter(
        (e) => e.contractId && StrKey.encodeContract(e.contractId.toXdrObject()) === contract,
      )
      if (step === 1) {
        expect(movement.size).toBe(0)
        expect(transfers).toHaveLength(0)
      } else {
        expect(movement).toEqual(
          new Map([
            [source, -expected],
            [destination, expected],
          ]),
        )
        expect(transfers).toHaveLength(1)
        const transfer = transfers[0].body.v0
        expect(transfer.topics.map((t) => scValToNative(t))).toEqual([
          'transfer',
          source,
          destination,
          token.isNative() ? 'native' : 'USDC:' + credit.getIssuer(),
        ])
        expect(scValToNative(transfer.data)).toBe(movement.get(destination))
        if (step > 1) returned += movement.get(buyer)!
      }
      const records = op.events.filter(
        (e) => e.contractId && StrKey.encodeContract(e.contractId.toXdrObject()) === pins.contract,
      )
      expect(records).toHaveLength(1)
      const event = records[0].body.v0
      expect(scValToNative(event.topics[0])).toBe(
        step === 0 ? 'purchase' : step === 1 ? 'approval' : 'refund',
      )
      expect(hex(scValToNative(event.topics[1]))).toBe(id)
      const part = step > 1 ? scValToNative(call.args[1]) : new Uint8Array(32)
      const approved = step === 0 ? 0n : units(amounts[1])
      expect(scValToNative(event.data)).toEqual({
        buyer,
        merchant,
        asset: contract,
        amount: expected,
        approved,
        paid: returned,
        part,
      })

      // The raw state in a subsequent operation must match the last committed
      // bytes. Compare every dated snapshot at its corresponding order step.
      let prior = 0,
        ordersWritten = 0
      for (const ch of op.changes) {
        if (ch.type === 'ledgerEntryRemoved' || ch.value.data.type !== 'contractData') continue
        const d = ch.value.data.contractData
        expect(Address.fromScAddress(d.contract).toString()).toBe(pins.contract)
        expect(d.durability).toBe(xdr.ContractDataDurability.persistent)
        const [tag, keyId, index] = scValToNative(d.key)
        expect(hex(keyId)).toBe(id)
        const key = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData(d)).toXDR('base64')
        const value = {
          xdr: ch.value.data.toXDR('base64'),
          lastModifiedLedgerSeq: ch.value.lastModifiedLedgerSeq,
        }
        if (ch.type === 'ledgerEntryState') {
          expect(tag).toBe('Order')
          expect(value).toEqual(writes.get(key))
          prior++
          continue
        }
        expect(ch.type).toBe(writes.has(key) ? 'ledgerEntryUpdated' : 'ledgerEntryCreated')
        expect(value.lastModifiedLedgerSeq).toBe(c.ledger)
        if (tag === 'Used') {
          expect(step).toBeGreaterThan(1)
          expect(replayKeys.has(key)).toBe(false)
          expect(index).toEqual(part)
          expect(scValToNative(d.val)).toBe(step - 2)
          replayKeys.add(key)
          continue
        }
        if (tag === 'Order') {
          ordersWritten++
          expect(scValToNative(d.val)).toEqual({
            buyer,
            merchant,
            asset: contract,
            amount: units(amounts[0]),
            approved,
            paid: returned,
            ledger: calls[0].ledger,
            approval_ledger: step === 0 ? 0 : calls[1].ledger,
            count: Math.max(0, step - 1),
          })
        } else {
          expect(tag).toBe('Part')
          expect(index).toBe(step - 2)
          expect(scValToNative(d.val)).toEqual({
            id: part,
            amount: expected,
            paid: returned,
            ledger: c.ledger,
          })
          partKeys.add(key)
        }
        writes.set(key, value)
      }
      expect(prior).toBe(step === 0 ? 0 : 1)
      expect(ordersWritten).toBe(1)
      expect(partKeys.size).toBe(Math.max(0, step - 1))
      expect(replayKeys.size).toBe(partKeys.size)
      for (const snapshot of pending) {
        if (
          snapshot.latestLedger < c.ledger ||
          (calls[step + 1] && snapshot.latestLedger >= calls[step + 1].ledger)
        )
          continue
        expect(snapshot.entries).toHaveLength(writes.size)
        expect(
          new Map(
            snapshot.entries.map((e) => [
              e.key,
              { xdr: e.xdr, lastModifiedLedgerSeq: e.lastModifiedLedgerSeq },
            ]),
          ),
        ).toEqual(writes)
        pending.delete(snapshot)
      }
    }
    expect(calls).toHaveLength(amounts.length)
    expect(pending.size).toBe(0)
    expect(units(amounts[1]) - returned).toBe(units(due))
  },
)

it('separates the unrelated 15 XLM cash flow from the two orders of the same buyer', () => {
  const direct = xlm.transactions[3]
  const movement = deltas(direct, native)
  const sender = envelope(direct).source
  expect(sender).toBe(envelope(xlm.transactions[1]).source)
  expect(movement.get(sender)).toBe(-units(15))
  expect(movement.size).toBe(2)
  expect([...movement.values()]).toContain(units(15))
  for (const order of orders) expect(movement.has(envelope(order.calls[0]).source)).toBe(false)
})
