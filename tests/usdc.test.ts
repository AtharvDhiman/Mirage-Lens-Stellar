import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { Keypair } from '@stellar/stellar-sdk'
import config from '../deployments/testnet.json'
import { checkTrustlines, matchPins, usdcPins } from '../scripts/usdc-evidence'
import { ISSUER, NETWORK, USDC, XLM } from '../src/chain'
import { assertSuccess, checkTransfer, inspect, reconcile, replay, validateBundle } from '../src/verify'

const source = readFileSync('evidence/testnet/usdc.json', 'utf8')
const bundle = validateBundle(source)
const completed = replay(bundle, 2)
const receipts = bundle.transactions.map(inspect)
it('recomputes a real Circle USDC purchase and two distinct equal payouts', () => {
  expect(completed.order.asset).toBe(USDC)
  expect(completed.order.id).toBe(config.usdc)
  expect(completed.order.amount).toBe(30000000n)
  expect(receipts.map((p) => p.amount)).toEqual([30000000n, 20000000n, 10000000n, 10000000n])
  expect(receipts[2].part).not.toBe(receipts[3].part)
  expect(receipts.map((p) => p.kind)).toEqual(['purchase', 'approval', 'refund', 'refund'])
  expect(receipts[1].transfer).toBeUndefined()
  for (const [i, c] of bundle.transactions.entries()) {
    const { tx } = assertSuccess(c)
    expect(tx.networkPassphrase).toBe(NETWORK)
    expect(tx.source).toBe(receipts[i].from)
    expect(Keypair.fromPublicKey(tx.source).verify(tx.hash(), tx.signatures[0].signature.value)).toBe(
      true,
    )
  }
  for (const i of [0, 1, 2]) {
    const r = replay(bundle, i)
    expect(r.errors).toEqual([])
    expect([r.returned, r.remaining]).toEqual([BigInt(i) * 10000000n, BigInt(2 - i) * 10000000n])
  }
})
it('checks USDC movements against both official trustlines and keeps XLM fees separate', () => {
  const p = receipts[2]
  const { changes } = assertSuccess(bundle.transactions[2])
  checkTransfer(changes, p.from, p.to, p.amount, USDC)
  expect(() => checkTransfer(changes, p.to, p.from, p.amount, USDC)).toThrow()
  expect(() => checkTransfer(changes, p.from, p.to, p.amount + 1n, USDC)).toThrow()
  expect(() => checkTransfer(changes, p.from, p.to, p.amount, XLM)).toThrow()
  expect(() =>
    checkTransfer(
      changes.filter((change) => change.type !== 'ledgerEntryUpdated'),
      p.from,
      p.to,
      p.amount,
      USDC,
    ),
  ).toThrow()
  const bad = receipts.map((p, i) => (i === 2 ? { ...p, asset: XLM } : p))
  expect(reconcile(completed.order, bad).remaining).toBeNull()
  expect(reconcile(completed.order, [...receipts, receipts[3]]).returned).toBe(20000000n)
})
it('non-exchange funding needs no path payment to verify a refund', () => {
  const withoutExchange = { ...bundle, funding: undefined }
  const report = replay(withoutExchange, 2)
  expect(report.errors).toEqual([])
  expect(report.returned).toBe(20000000n)
  expect(usdcPins(withoutExchange, config.wasm).usdc).toBe(config.usdc)
})
it.runIf(bundle.funding)(
  'the Testnet exchange is a separate capped self-payment, never a refund',
  () => {
    const { tx } = assertSuccess(bundle.funding!)
    const op = tx.operations[0]
    if (op.type !== 'pathPaymentStrictReceive') throw Error('Wrong exchange operation')
    expect(tx.source).toBe(completed.order.buyer)
    expect(op.destination).toBe(tx.source)
    expect(op.sendAsset.isNative()).toBe(true)
    expect(op.sendMax).toBe('2.0000000')
    expect(op.destAmount).toBe('3.0000000')
    expect(op.destAsset.issuer).toBe(ISSUER)
    expect(op.destAsset.contractId(NETWORK)).toBe(USDC)
    expect(() => inspect(bundle.funding!)).toThrow()
  },
)
it('binds the two trustline operations and ledger changes to the USDC order', () => {
  const lines = JSON.parse(readFileSync('evidence/testnet/trustlines.json', 'utf8'))
  const [buyer, merchant] = checkTrustlines(lines, completed.order)
  expect(buyer.hash).not.toBe(merchant.hash)
  expect(() => checkTrustlines(lines, { ...completed.order, buyer: ISSUER })).toThrow()
  expect(() => checkTrustlines(lines, { ...completed.order, ledger: buyer.ledger - 1 })).toThrow()
  for (const transactions of [
    [buyer],
    [buyer, buyer],
    [bundle.transactions[0], merchant],
    [{ ...buyer, resultMetaXdr: merchant.resultMetaXdr }, merchant],
  ])
    expect(() => checkTrustlines({ version: 1, transactions }, completed.order)).toThrow()
})
it('permits pin recovery only for the matching seeded order and exact capture', () => {
  const pins = usdcPins(bundle, config.wasm)
  expect(() => matchPins(pins, config)).not.toThrow()
  expect(() => matchPins(pins)).toThrow()
  expect(() => matchPins(pins, { ...pins, usdc: config.complete })).toThrow()
  expect(() => matchPins(pins, { ...pins, usdcChecksum: config.checksum })).toThrow()
  expect(() => usdcPins({ ...bundle, issuer: completed.order.buyer }, config.wasm)).toThrow()
})
it('rejects changed USDC issuers and replay data before rendering', () => {
  expect(() => validateBundle(JSON.stringify({ ...bundle, issuer: completed.order.buyer }))).toThrow()
  expect(() => validateBundle(JSON.stringify({ ...bundle, cases: bundle.cases.toReversed() }))).toThrow()
})
