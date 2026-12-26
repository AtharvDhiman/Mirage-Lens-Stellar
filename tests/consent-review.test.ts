import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Account, Asset, Keypair, StrKey, rpc, xdr } from '@stellar/stellar-sdk'
import { NETWORK, USDC, type Order } from '../src/chain'
import {
  authorize,
  confirm,
  prepare,
  sameOrder,
  validate,
  type Intent,
  type Wallet,
} from '../src/wallet/flow'
import { loadFunds, server, usd } from '../src/wallet/ledger'

// Public identifiers only. No signer, RPC connection or signed envelopes.
const owner = StrKey.encodeEd25519PublicKey(new Uint8Array(32).fill(17))
const buyer = StrKey.encodeEd25519PublicKey(new Uint8Array(32).fill(23))
const key = 'a1'.repeat(32)
const trust: Intent = { action: 'trust', sender: owner, target: '', asset: USDC, amount: 0n, key }
const order: Order = {
  id: '9b'.repeat(32),
  merchant: owner,
  buyer,
  asset: USDC,
  amount: 100n,
  approved: 50n,
  paid: 20n,
  count: 1,
  ledger: 18,
  approval_ledger: 19,
  parts: [{ id: key, ledger: 20, amount: 20n, paid: 20n }],
}
const id = (address: string) => Keypair.fromPublicKey(address).xdrAccountId()
const accountId = id(owner)
function account(who = owner, balance = 10000n) {
  return {
    key: xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId })),
    val: xdr.LedgerEntryData.account(
      new xdr.AccountEntry({
        accountId: id(who),
        balance,
        seqNum: 4n,
        numSubEntries: 0,
        flags: 0,
        inflationDest: null,
        homeDomain: '',
        thresholds: new Uint8Array(4),
        signers: [],
        ext: xdr.AccountEntryExt.v0(),
      }),
    ),
  }
}
function line(who = owner, asset = usd) {
  return {
    key: xdr.LedgerKey.trustline(
      new xdr.LedgerKeyTrustLine({ accountId, asset: usd.toTrustLineXdrObject() }),
    ),
    val: xdr.LedgerEntryData.trustline(
      new xdr.TrustLineEntry({
        accountId: id(who),
        asset: asset.toTrustLineXdrObject(),
        balance: 50n,
        limit: 800n,
        flags: 1,
        ext: xdr.TrustLineEntryExt.v0(),
      }),
    ),
  }
}
const tip = (sequence = 21, baseReserve = 200) =>
  ({ sequence, headerXdr: { baseReserve, baseFee: 100 } }) as rpc.Api.GetLatestLedgerResponse
function wallet(): Wallet {
  return {
    getAddress: async () => ({ address: owner }),
    getNetwork: async () => ({ network: 'TESTNET', networkPassphrase: NETWORK }),
    isConnected: async () => ({ isConnected: true }),
    requestAccess: async () => ({ address: owner }),
    signTransaction: vi.fn(async () => ({ signedTxXdr: '', signerAddress: '' })),
  }
}
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => {
      throw Error('Network access disabled')
    }),
  )
  vi.spyOn(server, 'getNetwork').mockResolvedValue({ passphrase: NETWORK, protocolVersion: '30' })
  vi.spyOn(server, 'getAccount').mockResolvedValue(new Account(owner, '4'))
  vi.spyOn(server, 'getLatestLedger').mockResolvedValue(tip())
  vi.spyOn(server, 'getLedgerEntries').mockResolvedValue({ latestLedger: 21, entries: [account()] })
  vi.spyOn(server, 'sendTransaction').mockRejectedValue(Error('Submission disabled'))
})
afterEach(() => {
  expect(server.sendTransaction).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
it('matches a reordered trustline and account by owner, asset, and lookup key', async () => {
  vi.mocked(server.getLedgerEntries).mockResolvedValue({
    latestLedger: 21,
    entries: [line(), account()],
  })
  await expect(loadFunds(owner, 200n, 21)).resolves.toMatchObject({
    seq: 4n,
    spendable: 9600n,
    line: { authorized: true, room: 750n },
  })
})
it.each([
  { kind: 'wrong account owner', entries: [account(buyer)] },
  { kind: 'wrong trustline owner', entries: [account(), line(buyer)] },
  { kind: 'different USDC issuer', entries: [account(), line(owner, new Asset('USDC', buyer))] },
  { kind: 'repeated account', entries: [account(), account()] },
  { kind: 'repeated trustline', entries: [account(), line(), line()] },
])('requires the exact requested balance rows for $kind', async ({ entries }) => {
  vi.mocked(server.getLedgerEntries).mockResolvedValue({ latestLedger: 21, entries })
  await expect(loadFunds(owner, 200n)).rejects.toThrow('Unexpected')
})
it('rejects balances older than the preflight header', async () => {
  vi.mocked(server.getLedgerEntries).mockResolvedValue({ latestLedger: 20, entries: [account()] })
  await expect(prepare(wallet(), trust)).rejects.toThrow('stale')
})
it('blocks an unknown action or an order attached to a trustline action', () => {
  expect(() => validate({ ...trust, action: 'withdraw' as Intent['action'] })).toThrow('Unknown')
  expect(() => validate({ ...trust, order })).toThrow('existing order')
})
it('checks installment identity, running totals and ledger positions even at unchanged totals', () => {
  expect(() => sameOrder(order, structuredClone(order))).not.toThrow()
  for (const edit of [{ id: 'aa'.repeat(32) }, { ledger: 23 }, { amount: 19n }, { paid: 21n }]) {
    expect(() => sameOrder(order, { ...order, parts: [{ ...order.parts[0], ...edit }] })).toThrow(
      'Order changed',
    )
  }
  for (const edit of [{ ledger: 17 }, { approval_ledger: 18 }, { parts: [] }]) {
    expect(() => sameOrder(order, { ...order, ...edit })).toThrow('Order changed')
  }
})
it('keeps the prepared intent separate from form state and consumes the review once', async () => {
  const api = wallet()
  const input = { ...trust }
  const preparing = prepare(api, input)
  input.amount = 99n
  const review = await preparing
  expect(review.intent.amount).toBe(0n)
  expect(Object.isFrozen(review.intent)).toBe(true)
  await expect(authorize(api, { ...review }, () => true)).rejects.toThrow('Review closed')
  const first = authorize(api, review, () => true)
  await expect(authorize(api, review, () => true)).rejects.toThrow('Review closed')
  await expect(first).rejects.toThrow('cancelled')
  await expect(authorize(api, review, () => true)).rejects.toThrow('Review closed')
  expect(api.signTransaction).toHaveBeenCalledOnce()
  expect(api.signTransaction).toHaveBeenCalledWith(review.tx.toXdr(), {
    address: owner,
    networkPassphrase: NETWORK,
  })
})
it('declines to change an existing trustline if it appeared after the review', async () => {
  const api = wallet()
  const review = await prepare(api, trust)
  vi.mocked(server.getLedgerEntries).mockResolvedValue({
    latestLedger: 22,
    entries: [account(), line()],
  })
  await expect(authorize(api, review, () => true)).rejects.toThrow('already exists')
  expect(api.signTransaction).not.toHaveBeenCalled()
})
it('rechecks spendable balance at the same sequence before opening the wallet', async () => {
  const api = wallet()
  const review = await prepare(api, trust)
  vi.mocked(server.getLedgerEntries).mockResolvedValue({
    latestLedger: 22,
    entries: [account(owner, 699n)],
  })
  await expect(authorize(api, review, () => true)).rejects.toThrow('reserve')
  expect(api.signTransaction).not.toHaveBeenCalled()
})
it.each([tip(20), tip(22, 300)])(
  'requires a fresh review on a stale ledger or changed reserve',
  async (head) => {
    const api = wallet()
    const review = await prepare(api, trust)
    vi.mocked(server.getLatestLedger).mockResolvedValue(head)
    await expect(authorize(api, review, () => true)).rejects.toThrow('reserve changed')
    expect(api.signTransaction).not.toHaveBeenCalled()
  },
)
it('ignores a confirmation after its owning view has closed', async () => {
  let active = true
  const pending = { hash: key, expiry: 200, intent: trust }
  const request = vi.spyOn(server, 'getTransaction').mockImplementation(async () => {
    active = false
    return { txHash: key, status: 'FAILED' } as rpc.Api.GetTransactionResponse
  })
  await expect(confirm(pending, () => active, 1)).resolves.toBe('unresolved')
  await expect(confirm(pending, () => false, 1)).resolves.toBe('unresolved')
  expect(request).toHaveBeenCalledOnce()
  expect(server.getNetwork).toHaveBeenCalledOnce()
})
