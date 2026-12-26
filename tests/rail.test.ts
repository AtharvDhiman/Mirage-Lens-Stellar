import { Account, Asset, Networks, Operation, TransactionBuilder, xdr } from '@stellar/stellar-sdk'
import { lookupExport } from '../src/settlement/sdp'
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

const entry = (hash: string) => ({
  hash,
  row: 2,
  amount: 70000000n,
  to: a.to,
  issuer: '',
  code: 'XLM',
  status: 'SUCCESS',
})

// Synthetic wrappers around existing public Testnet examples. No keys,
// signatures, network requests or additional on-chain outcomes are needed.
function sponsored({
  source = a.to,
  wrongInner = false,
  outerFailed = false,
  innerFailed = false,
  slotFailed = false,
  short = false,
  otherStart = 0n,
} = {}) {
  const inner = TransactionBuilder.fromXDR(tx.envelope_xdr, NETWORK)
  if (!('source' in inner)) throw Error('Expected a classic transaction')
  const wrapper = TransactionBuilder.buildFeeBumpTransaction(source, '250', inner, NETWORK)
  const hash = hex(wrapper.hash()),
    innerHash = hex(inner.hash())
  const decoded = xdr.TransactionResult.fromXDR(tx.result_xdr, 'base64')
  if (decoded.result.type !== 'txSuccess') throw Error('Expected success')
  const results = decoded.result.results.slice(short ? 1 : 0)
  if (slotFailed)
    results[0] = xdr.OperationResult.opInner(
      xdr.OperationResultTr.payment(xdr.PaymentResult.paymentUnderfunded()),
    )
  const pair = new xdr.InnerTransactionResultPair({
    transactionHash: wrongInner ? wrapper.hash() : inner.hash(),
    result: new xdr.InnerTransactionResult({
      feeCharged: 0n,
      result: innerFailed
        ? xdr.InnerTransactionResultResult.txFailed(results)
        : xdr.InnerTransactionResultResult.txSuccess(results),
      ext: xdr.InnerTransactionResultExt.v0(),
    }),
  })
  const result_xdr = new xdr.TransactionResult({
    feeCharged: 700n,
    result: outerFailed
      ? xdr.TransactionResultResult.txFeeBumpInnerFailed(pair)
      : xdr.TransactionResultResult.txFeeBumpInnerSuccess(pair),
    ext: xdr.TransactionResultExt.v0(),
  }).toXDR('base64')
  const transaction = {
    ...tx,
    hash,
    id: hash,
    fee_account: source,
    fee_charged: '700',
    max_fee: wrapper.fee,
    signatures: [],
    paging_token: String(BigInt(tx.paging_token) + otherStart),
    fee_bump_transaction: { hash, signatures: [] },
    inner_transaction: { hash: innerHash, max_fee: inner.fee, signatures: tx.signatures },
    envelope_xdr: wrapper.toXDR(),
    result_xdr,
  }
  const records = ops.map((o) => ({
    ...o,
    transaction_hash: hash,
    id: String(BigInt(o.id) + otherStart),
    paging_token: String(BigInt(o.id) + otherStart),
  }))
  return { transaction, op: records[0], records, ref: { hash, operation: records[0].id } }
}
it('binds the outer hash, inner result and actual payment sender even when the recipient pays the fee', () => {
  const { transaction, op, ref, records } = sponsored()
  const rows = records.map((r) => decodePayment(r, transaction))
  expect(rows.map((r) => r.amount)).toEqual(ops.map((o) => decodePayment(o, tx).amount))
  expect(rows[0]).toMatchObject({
    ...ref,
    from: tx.source_account,
    to: transaction.fee_account,
    amount: 70000000n,
  })
  expect(() => decodePayment({ ...op, transaction_hash: tx.hash }, transaction)).toThrow()
  expect(() => decodePayment({ ...op, from: transaction.fee_account }, transaction)).toThrow()
})
it('does not treat outer success as proof of an inner transaction or payment result', () => {
  for (const parameters of [
    { wrongInner: true },
    { outerFailed: true },
    { innerFailed: true },
    { slotFailed: true },
    { short: true },
  ]) {
    const { op, transaction } = sponsored(parameters)
    expect(() => decodePayment(op, transaction)).toThrow()
  }
})
it('rejects contradictory sponsor, transaction identity and fee-bump metadata', () => {
  const { op, transaction: t } = sponsored()
  for (const changes of [
    { fee_account: c.to },
    { fee_account_muxed_id: '9' },
    { source_account: t.fee_account },
    { hash: tx.hash, id: tx.hash },
    { envelope_xdr: tx.envelope_xdr },
    { result_xdr: tx.result_xdr },
    { fee_bump_transaction: null },
    { fee_bump_transaction: { hash: tx.hash } },
    { inner_transaction: null },
    { inner_transaction: { ...t.inner_transaction, hash: t.hash } },
    { inner_transaction: { ...t.inner_transaction, max_fee: '100000000' } },
  ])
    expect(() => decodePayment(op, { ...t, ...changes })).toThrow()
  expect(() => decodePayment(a, { ...tx, inner_transaction: t.inner_transaction })).toThrow()
  expect(() => decodePayment(a, { ...tx, fee_bump_transaction: t.fee_bump_transaction })).toThrow()
})
it('discovers a sponsored payment by its landed hash and blocks alternate wrappers as conflicting evidence', async () => {
  const one = sponsored(),
    two = sponsored({ source: c.to, otherStart: 4096n })
  request
    .mockResolvedValueOnce(root())
    .mockResolvedValueOnce(Response.json(one.transaction))
    .mockResolvedValueOnce(Response.json({ _embedded: { records: one.records } }))
  expect(await discoverPayments(one.ref.hash, signal)).toHaveLength(6)
  request.mockResolvedValueOnce(root()).mockResolvedValueOnce(Response.json(one.transaction))
  await expect(discoverPayments(tx.hash, signal)).rejects.toThrow()
  const response = ({ op, transaction }: typeof one) => Response.json({ ...op, transaction })
  request.mockResolvedValueOnce(root()).mockResolvedValueOnce(response(one))
  expect(await readPayments([one.ref], signal)).toEqual([decodePayment(one.op, one.transaction)])
  request
    .mockResolvedValueOnce(root())
    .mockResolvedValueOnce(response(one))
    .mockResolvedValueOnce(response(two))
  expect(await readPayments([one.ref, two.ref], signal)).toEqual([])
  request
    .mockResolvedValueOnce(root())
    .mockResolvedValueOnce(joined(a))
    .mockResolvedValueOnce(response(two))
  expect(await readPayments([refs[0], two.ref], signal)).toEqual([])
  request.mockResolvedValueOnce(root()).mockResolvedValueOnce(response(one))
  expect(await readPayments([refs[0]], signal)).toEqual([])
})

it('holds all competing fee-bump wrappers and standalone aliases even at different operation IDs', async () => {
  const one = sponsored({ otherStart: 4096n }),
    two = sponsored({ source: c.to, otherStart: 8192n })
  const plain = { transaction: tx, records: ops }
  for (const set of [
    [one, two],
    [plain, one],
    [two, one, plain],
  ]) {
    for (const { transaction, records } of set) {
      request
        .mockResolvedValueOnce(root())
        .mockResolvedValueOnce(Response.json(transaction))
        .mockResolvedValueOnce(Response.json({ _embedded: { records } }))
    }
    const data = await lookupExport(
      set.map((r) => entry(r.transaction.hash)),
      signal,
    )
    expect(data.size).toBe(0)
  }
})
it('retains every payment in a single sponsored transaction even when several export rows reference it', async () => {
  const { transaction, records } = sponsored()
  request
    .mockResolvedValueOnce(root())
    .mockResolvedValueOnce(Response.json(transaction))
    .mockResolvedValueOnce(Response.json({ _embedded: { records } }))
  const data = await lookupExport([entry(transaction.hash), entry(transaction.hash)], signal)
  expect(data.get(transaction.hash)).toHaveLength(6)
  expect(request).toHaveBeenCalledTimes(3)
})
it('blocks one operation listed under distinct hashes without dropping unrelated evidence from a test reader', async () => {
  const a1 = decodePayment(a, tx),
    b1 = decodePayment(b, tx)
  const second = '1'.repeat(64),
    other = '2'.repeat(64)
  const read = async (hash: string) => [{ ...(hash === other ? b1 : a1), hash }]
  for (const hashes of [
    [tx.hash, second, other],
    [other, second, tx.hash],
  ]) {
    const data = await lookupExport(hashes.map(entry), signal, read)
    expect([...data.keys()]).toEqual([other])
  }
})
it('blocks inconsistent transaction positions even if the returned operation slots are disjoint', async () => {
  const ids = ['1'.repeat(64), '2'.repeat(64)]
  const data = await lookupExport(ids.map(entry), signal, async (hash, _signal, observe) => {
    observe?.(hash, BigInt(tx.paging_token))
    return [{ ...decodePayment(hash === ids[0] ? a : b, tx), hash }]
  })
  expect(data.size).toBe(0)
})
