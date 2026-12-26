import { Account, Asset, Networks, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { hex, ISSUER, NETWORK } from '../src/chain'
import { decodePayment, discoverPayments, readPayments } from '../src/settlement/rail'
import { transaction as tx, operations as ops } from '../evidence/settlement/batch.json'

const [a, b, c, d] = ops
const refs = ops.map((op) => ({ hash: op.transaction_hash, operation: op.id }))
const wrongHash = '0'.repeat(64)

it('resolves the six exact classic payments in the archived Testnet batch beyond safe integer precision', () => {
  const rows = ops.map((op) => decodePayment(op, tx))
  expect(rows.map((r) => r.amount)).toEqual([7n, 3n, 7n, 7n, 2n, 4n].map((n) => n * 10000000n))
  expect(rows[0]).toEqual({
    ...refs[0],
    from: a.from,
    to: a.to,
    code: 'XLM',
    issuer: '',
    amount: 70000000n,
    ledger: 6455340,
  })
  expect(rows[0].to).not.toBe(rows[2].to)
  expect(rows[0].to).toBe(rows[3].to)
  expect(new Set(rows.map((r) => r.operation)).size).toBe(6)
  expect(rows.every((r) => BigInt(r.operation) > BigInt(Number.MAX_SAFE_INTEGER))).toBe(true)
})

it('requires all fields of the selected payment to agree with the exact operation', () => {
  for (const changes of [
    { transaction_successful: false },
    { transaction_hash: wrongHash },
    { id: Number(a.id) },
    { id: '0' + a.id },
    { paging_token: b.id },
    { id: b.id, paging_token: b.id },
    { id: c.id, paging_token: c.id },
    { id: tx.paging_token, paging_token: tx.paging_token },
    { type: 'path_payment_strict_send' },
    { type_i: 0 },
    { amount: '7.0000001' },
    { amount: 7 },
    { from: c.to },
    { source_account: c.to },
    { to: c.to },
    { from_muxed_id: '0' },
    { to_muxed: 'M' },
    { source_account_muxed: 'M' },
    { asset_type: 'credit_alphanum4' },
    { asset_issuer: ISSUER },
    { asset_code: 'XLM' },
    { created_at: '1999-01-01T00:00:00Z' },
  ])
    expect(() => decodePayment({ ...a, ...changes }, tx)).toThrow()
})

it('checks ledger, result, source, envelope hash and network in the transaction', () => {
  for (const changes of [
    { id: wrongHash },
    { hash: wrongHash },
    { successful: false },
    { source_account: a.to },
    { source_account_muxed_id: '1' },
    { ledger: tx.ledger + 1 },
    { ledger: null },
    { paging_token: a.id },
    { operation_count: 1 },
    { envelope_xdr: '' },
    { result_xdr: '' },
  ])
    expect(() => decodePayment(a, { ...tx, ...changes })).toThrow()
  const other = hex(TransactionBuilder.fromXDR(tx.envelope_xdr, Networks.PUBLIC).hash())
  expect(() =>
    decodePayment({ ...a, transaction_hash: other }, { ...tx, id: other, hash: other }),
  ).toThrow()

  const decoded = xdr.TransactionResult.fromXDR(tx.result_xdr, 'base64')
  if (decoded.result.type !== 'txSuccess') throw Error('Unexpected fixture')
  const fail = xdr.OperationResult.opInner(
    xdr.OperationResultTr.payment(xdr.PaymentResult.paymentUnderfunded()),
  )
  const results = [fail, ...decoded.result.results.slice(1)]
  const result_xdr = new xdr.TransactionResult({
    ...decoded,
    result: xdr.TransactionResultResult.txSuccess(results),
  }).toXDR('base64')
  expect(() => decodePayment(a, { ...tx, result_xdr })).toThrow()
})

// A local, unsigned test double for an issued asset and explicit operation
// source. This test never submits transactions or claims a ledger inclusion.
function issued(code: string, to = a.to) {
  const asset = new Asset(code, ISSUER)
  const envelope = new TransactionBuilder(new Account(tx.source_account, '1'), {
    fee: '100',
    networkPassphrase: NETWORK,
  })
    .addOperation(Operation.payment({ asset, amount: '0.0000001', destination: to, source: c.to }))
    .setTimeout(0)
    .build()
  const hash = hex(envelope.hash())
  const result = xdr.TransactionResultResult.txSuccess([
    xdr.OperationResult.opInner(xdr.OperationResultTr.payment(xdr.PaymentResult.paymentSuccess())),
  ])
  const result_xdr = new xdr.TransactionResult({
    feeCharged: 100n,
    result,
    ext: xdr.TransactionResultExt.v0(),
  }).toXDR('base64')
  const transaction = {
    ...tx,
    hash,
    id: hash,
    result_xdr,
    envelope_xdr: envelope.toXDR(),
    operation_count: 1,
  }
  const op = {
    ...a,
    source_account: c.to,
    from: c.to,
    to,
    asset_type: asset.getAssetType(),
    asset_issuer: ISSUER,
    asset_code: code,
    amount: '0.0000001',
    transaction_hash: hash,
  }
  return { transaction, op }
}

it.each(['USDC', 'issuerTest'])(
  'binds %s to its issuer, one stroop and the explicit operation source',
  (code) => {
    const { transaction, op } = issued(code)
    expect(decodePayment(op, transaction)).toMatchObject({
      code,
      issuer: ISSUER,
      amount: 1n,
      from: c.to,
      to: a.to,
    })
    for (const changes of [
      { asset_code: code.toLowerCase() },
      { asset_issuer: tx.source_account },
      { from: tx.source_account, source_account: tx.source_account },
    ])
      expect(() => decodePayment({ ...op, ...changes }, transaction)).toThrow()
  },
)

it.each([ISSUER, c.to])('excludes redemptions and self-transfers', (to) => {
  const { transaction, op } = issued('USDC', to)
  expect(() => decodePayment(op, transaction)).toThrow()
})
const request = vi.fn<typeof fetch>()
const base = 'https://horizon-testnet.stellar.org'
const root = () => Response.json({ network_passphrase: NETWORK })
const joined = (op: typeof a) => Response.json({ ...op, transaction: tx })
const signal = new AbortController().signal
beforeEach(() => {
  vi.stubGlobal('fetch', request.mockReset())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

it('checks the network before sending only unique operation IDs, even for repeated allocations', async () => {
  request.mockResolvedValueOnce(root()).mockResolvedValueOnce(joined(a)).mockResolvedValueOnce(joined(b))
  const links = [
    { ...refs[0], ticket: 'PRIVATE' },
    refs[0],
    refs[1],
    { hash: wrongHash, operation: a.id },
  ]
  expect(await readPayments(links, signal)).toEqual([decodePayment(a, tx), decodePayment(b, tx)])
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    base + '/',
    base + '/operations/' + a.id + '?join=transactions',
    base + '/operations/' + b.id + '?join=transactions',
  ])
  for (const [, init] of request.mock.calls)
    expect(init).toMatchObject({
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    })
})

it('skips a missing row, wrong operation, wrong requested hash and oversized body', async () => {
  request
    .mockResolvedValueOnce(root())
    .mockResolvedValueOnce(joined(a))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(joined(d))
    .mockResolvedValueOnce(joined(d))
    .mockResolvedValueOnce(
      new Response(' '.repeat(524289) + JSON.stringify({ ...ops[4], transaction: tx })),
    )
  const links = refs.slice(0, 5)
  links[3] = { ...links[3], hash: wrongHash }
  expect(await readPayments(links, signal)).toEqual([decodePayment(a, tx)])
})

it('cannot count a single operation twice under contradictory Horizon transaction positions', async () => {
  const id = String(BigInt(a.id) + 4096n)
  const moved = {
    ...a,
    id,
    paging_token: id,
    transaction: { ...tx, paging_token: String(BigInt(tx.paging_token) + 4096n) },
  }
  request
    .mockResolvedValueOnce(root())
    .mockResolvedValueOnce(joined(a))
    .mockResolvedValueOnce(Response.json(moved))
  expect(await readPayments([refs[0], { ...refs[0], operation: id }], signal)).toEqual([])
})

it('validates all references before any requests and skips empty imports', async () => {
  for (const operation of ['', '0', '01', '1/2', '1?x', '9223372036854775808'])
    await expect(readPayments([refs[0], { operation, hash: tx.hash }], signal)).rejects.toThrow()
  await expect(
    readPayments(
      Array.from({ length: 31 }, (_, i) => ({ operation: String(i + 1), hash: tx.hash })),
      signal,
    ),
  ).rejects.toThrow()
  await expect(discoverPayments('xyz', signal)).rejects.toThrow()
  expect(await readPayments([], signal)).toEqual([])
  expect(request).not.toHaveBeenCalled()
})

it('rejects a different network, early cancellation and rate limits', async () => {
  request.mockResolvedValueOnce(Response.json({ network_passphrase: Networks.PUBLIC }))
  await expect(readPayments(refs, signal)).rejects.toThrow('Testnet')
  await expect(readPayments(refs, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' })
  expect(request).toHaveBeenCalledTimes(1)
  request
    .mockResolvedValueOnce(root())
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(joined(b))
    .mockResolvedValueOnce(joined(c))
  await expect(readPayments(refs, signal)).rejects.toThrow(/429/)
  expect(request).toHaveBeenCalledTimes(5)
})

it('discards earlier results after a mid-batch cancellation', async () => {
  const controller = new AbortController()
  request
    .mockResolvedValueOnce(root())
    .mockResolvedValueOnce(joined(a))
    .mockResolvedValueOnce(joined(b))
    .mockResolvedValueOnce(joined(c))
    .mockImplementationOnce(async () => {
      controller.abort()
      return joined(d)
    })
  await expect(readPayments(refs, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
  expect(request).toHaveBeenCalledTimes(5)
})

it('offers supported payment candidates from an explicit hash lookup in operation order', async () => {
  const records = [a, { ...b, type: 'create_account' }, ...ops.slice(2)]
  request
    .mockResolvedValueOnce(root())
    .mockResolvedValueOnce(Response.json(tx))
    .mockResolvedValueOnce(Response.json({ _embedded: { records } }))
  const rows = await discoverPayments(tx.hash, signal)
  expect(rows.map((r) => r.operation)).toEqual([a, ...ops.slice(2)].map((o) => o.id))
  const path = base + '/transactions/' + tx.hash
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    base + '/',
    path,
    path + '/operations?limit=100',
  ])
})

it('rejects truncated, reordered and duplicated pages and a substituted discovery hash', async () => {
  for (const records of [ops.slice(1), ops.slice().reverse(), [b, ...ops.slice(1)]]) {
    request
      .mockResolvedValueOnce(root())
      .mockResolvedValueOnce(Response.json(tx))
      .mockResolvedValueOnce(Response.json({ _embedded: { records } }))
    await expect(discoverPayments(tx.hash, signal)).rejects.toThrow()
  }
  request.mockResolvedValueOnce(root()).mockResolvedValueOnce(Response.json(tx))
  await expect(discoverPayments(wrongHash, signal)).rejects.toThrow()
})
