import { Account, Asset, MuxedAccount, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import { describe, expect, it } from 'vitest'
import { hex, ISSUER, NETWORK } from '../src/chain'
import { destination } from '../src/settlement/accounts'
import { decodePayment } from '../src/settlement/rail'
import { transaction as tx, operations } from '../evidence/settlement/batch.json'

const first = operations[0]
const recipient = first.to
const mux = (base: string, id: string) => new MuxedAccount(new Account(base, '0'), id).accountId()

// Unsigned local test doubles for the two routing fields that Horizon
// supplies alongside the underlying destination on muxed payments.
function fixture(id: string, base = recipient, source = first.from, asset = Asset.native()) {
  const address = mux(base, id)
  const inner = new TransactionBuilder(new Account(tx.source_account, '1'), {
    fee: '100',
    networkPassphrase: NETWORK,
  })
    .addOperation(Operation.payment({ source, amount: '7', destination: address, asset }))
    .setTimeout(0)
    .build()
  const hash = hex(inner.hash())
  const result = new xdr.TransactionResult({
    feeCharged: 100n,
    ext: xdr.TransactionResultExt.v0(),
    result: xdr.TransactionResultResult.txSuccess([
      xdr.OperationResult.opInner(xdr.OperationResultTr.payment(xdr.PaymentResult.paymentSuccess())),
    ]),
  })
  const transaction = {
    ...tx,
    id: hash,
    hash,
    operation_count: 1,
    result_xdr: result.toXDR('base64'),
    envelope_xdr: inner.toXDR(),
  }
  const op = {
    ...first,
    transaction_hash: hash,
    source_account: source,
    from: source,
    to: base,
    to_muxed: address,
    to_muxed_id: id,
    asset_type: asset.getAssetType(),
    ...(asset.isNative() ? {} : { asset_code: asset.getCode(), asset_issuer: asset.getIssuer() }),
  }
  return { transaction, op, address }
}

describe('multiplexed payment destinations', () => {
  it.each(['0', '1', '9007199254740993', '18446744073709551615'])(
    'retains the exact route for uint64 ID %s',
    (id) => {
      const { op, transaction, address } = fixture(id)
      expect(destination(address)).toBe(recipient)
      expect(destination(recipient)).toBe(recipient)
      expect(decodePayment(op, transaction)).toMatchObject({
        from: first.from,
        to: address,
        amount: 70000000n,
      })
      expect(address).not.toBe(recipient)
    },
  )
  it('checks the full M-address and its base and string ID, including missing fields', () => {
    const { op, transaction } = fixture('0')
    const { to_muxed: _, to_muxed_id: _id, ...plain } = op
    for (const altered of [
      plain,
      { ...plain, to_muxed: op.to_muxed },
      { ...plain, to_muxed_id: '0' },
      ...[
        { to: first.from },
        { to: op.to_muxed },
        { to_muxed_id: 0 },
        { to_muxed_id: '00' },
        { to_muxed_id: '1' },
        { to_muxed: mux(recipient, '1') },
        { to_muxed: mux(first.from, '0') },
        { to_muxed: recipient },
        { to_muxed: null },
        { amount: '6.0000000' },
        { from_muxed: mux(first.from, '5') },
      ].map((changes) => ({ ...op, ...changes })),
    ])
      expect(() => decodePayment(altered, transaction)).toThrow()
  })
  it('rejects invented routing on a plain payment and malformed address strings', () => {
    const addr = mux(recipient, '3')
    expect(() => decodePayment({ ...first, to_muxed: addr, to_muxed_id: '3' }, tx)).toThrow()
    const corrupted = addr.slice(0, -1) + (addr.endsWith('A') ? 'B' : 'A')
    for (const raw of [
      corrupted,
      '',
      addr + ' ',
      addr.toLowerCase(),
      addr.slice(1),
      recipient.slice(1),
      tx.hash,
    ])
      expect(destination(raw)).toBeUndefined()
  })
  it('rejects a multiplexed source and a transfer to the sender through another route', () => {
    for (const { op, transaction } of [
      fixture('2', first.from),
      fixture('3', recipient, mux(first.from, '9')),
    ]) {
      expect(() => decodePayment(op, transaction)).toThrow()
    }
  })
  it('keeps issuer checks for issued assets and rejects routed redemptions', () => {
    const credit = new Asset('USDC', ISSUER)
    const { transaction, op, address } = fixture('9', recipient, first.from, credit)
    expect(decodePayment(op, transaction)).toMatchObject({ to: address, issuer: ISSUER, code: 'USDC' })
    expect(() => decodePayment({ ...op, asset_issuer: first.from }, transaction)).toThrow()
    const redemption = fixture('9', ISSUER, first.from, credit)
    expect(() => decodePayment(redemption.op, redemption.transaction)).toThrow()
  })
})
