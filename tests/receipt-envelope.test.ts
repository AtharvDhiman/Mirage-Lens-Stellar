import { expect, it } from 'vitest'
import { hash, Networks, Transaction, xdr } from '@stellar/stellar-sdk'
import { assertSuccess, inspect, receipt, type Capture } from '../src/verify'
import type { Transport } from '../src/chain'
import xlm from '../evidence/testnet/bundle.json'

const payout = xlm.transactions[2]
const direct = xlm.transactions[3]

it('agrees with a supplied RPC transaction reference and rejects contradictory ones', async () => {
  const call = (txHash?: string) => (async () => ({ ...payout, txHash })) as Transport
  for (const ref of [payout.hash, undefined]) {
    const p = await receipt(payout.hash, undefined, call(ref))
    expect(p.hash).toBe(payout.hash)
  }
  for (const ref of [direct.hash, '', payout.hash.slice(0, 32)])
    await expect(receipt(payout.hash, undefined, call(ref))).rejects.toThrow('response hash')
})

it('requires a real ledger number and agreement with the ledger of the operation writes', () => {
  for (const ledger of [0, -1, 1.5, 2 ** 32, NaN, Infinity]) {
    expect(() => assertSuccess({ ...payout, ledger })).toThrow('ledger or time')
  }
  expect(() => assertSuccess({ ...payout, ledger: payout.ledger + 1 })).toThrow('operation writes')
})

it('validates decimal seconds and honors the inclusive signed time bound', () => {
  const tx = new Transaction(payout.envelopeXdr, Networks.TESTNET)
  const bound = Number(tx.timeBounds!.maxTime)
  expect(bound).toBeGreaterThan(0)
  for (const createdAt of [Number(payout.createdAt), payout.createdAt, bound]) {
    expect(inspect({ ...payout, createdAt }).at).toBe(Number(createdAt))
  }
  for (const createdAt of [
    '',
    0,
    '-1',
    1.2,
    '0x1',
    '1e5',
    ' 123',
    Number.MAX_SAFE_INTEGER,
    NaN,
    Infinity,
    bound + 1,
  ])
    expect(() => assertSuccess({ ...payout, createdAt })).toThrow('ledger or time')
})

// Build operation-level test doubles locally. Re-encode the execution result for
// each variant so the assertions actually reach the transfer shape checks.
function transferVariant(c: Capture, mode: 'amount' | 'memo' | 'duplicate' | 'wrong type') {
  const meta = xdr.TransactionMeta.fromXDR(c.resultMetaXdr, 'base64')
  if (meta.type !== 'v4' || !meta.v4.sorobanMeta?.returnValue) throw Error('Missing receipt')
  const operation = meta.v4.operations[0]
  const [transfer, ...others] = operation.events
  const original = transfer.body.v0
  const entry = new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('amount'), val: original.data })
  const memo = new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol('to_muxed_id'), val: xdr.ScVal.scvU64(1n) })
  const fields =
    mode === 'memo'
      ? [entry, memo]
      : mode === 'duplicate'
        ? [entry, entry]
        : mode === 'wrong type'
          ? [
              new xdr.ScMapEntry({
                key: entry.key,
                val: xdr.ScVal.scvU64(c === payout ? 250000000n : 150000000n),
              }),
            ]
          : [entry]
  const data = xdr.ScVal.scvMap(fields)
  const body = xdr.ContractEventBody.v0(new xdr.ContractEventV0({ ...original, data }))
  const events = [new xdr.ContractEvent({ ...transfer, body }), ...others]
  const operations = [new xdr.OperationMetaV2({ ...operation, events })]
  const resultMetaXdr = xdr.TransactionMeta.v4(
    new xdr.TransactionMetaV4({ ...meta.v4, operations }),
  ).toXDR('base64')
  const execution = new xdr.InvokeHostFunctionSuccessPreImage({
    returnValue: meta.v4.sorobanMeta.returnValue,
    events,
  })
  const ok = xdr.InvokeHostFunctionResult.invokeHostFunctionSuccess(
    new xdr.Hash(hash(execution.toXDR())),
  )
  const result = xdr.TransactionResultResult.txSuccess([
    xdr.OperationResult.opInner(xdr.OperationResultTr.invokeHostFunction(ok)),
  ])
  const saved = xdr.TransactionResult.fromXDR(c.resultXdr, 'base64')
  const resultXdr = new xdr.TransactionResult({ ...saved, result }).toXDR('base64')
  return { ...c, resultXdr, resultMetaXdr }
}
it.each([
  ['direct payment', direct],
  ['refund', payout],
] as const)('checks plain and mapped amounts on a %s', (_, capture) => {
  const amount = inspect(capture).amount
  expect(inspect(transferVariant(capture, 'amount')).amount).toBe(amount)
  for (const mode of ['memo', 'duplicate', 'wrong type'] as const) {
    const changed = transferVariant(capture, mode)
    expect(() => assertSuccess(changed)).not.toThrow()
    expect(() => inspect(changed)).toThrow(/transfer/i)
  }
})
