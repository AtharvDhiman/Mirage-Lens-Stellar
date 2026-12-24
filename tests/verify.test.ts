import { it, expect, describe } from 'vitest'
import { readFileSync } from 'node:fs'
import { Asset, StrKey } from '@stellar/stellar-sdk'
import {
  checkInstance,
  parseAmount,
  formatAmount,
  validParty,
  MAX,
  NETWORK,
  XLM,
  USDC,
  ISSUER,
  DEMO,
  network,
  readState,
  type Transport,
} from '../src/chain'
import {
  checkTransfer,
  assertSuccess,
  findEvents,
  live,
  receipt,
  inspect,
  reconcile,
  replay,
  validateBundle,
  type Proof,
  type Capture,
} from '../src/verify'
import { pack } from '../src/pack'
const raw = readFileSync('evidence/testnet/bundle.json', 'utf8')
const b = validateBundle(raw)
const p = replay(b, 0),
  c = replay(b, 3)
const o = p.order,
  other = StrKey.encodeEd25519PublicKey(new Uint8Array(32).fill(99)),
  otherId = 'f'.repeat(64)
const [buy, approve, first, wrong] = b.transactions.map(inspect)
const independent = [buy, approve, first]
const good = (...proofs: Proof[]) => reconcile(o, proofs)
describe('captured evidence', () => {
  it('four separately dated snapshots', () => {
    expect(b.cases.map((_, i) => replay(b, i).remaining)).toEqual([
      150000000n,
      400000000n,
      150000000n,
      0n,
    ])
    expect(p.order.id).not.toBe(c.order.id)
    expect(p.rows.map((x) => x.status)).toEqual([
      'Purchase',
      'Approved',
      'Included',
      'Wrong wallet',
      'Duplicate',
    ])
    expect(c.rows.filter((x) => x.status === 'Included')).toHaveLength(2)
    expect(first.transfer).not.toBe(first.event)
    expect(first.fee).toBeGreaterThan(0n)
  })
  it('rejects forged flags, altered records and untrusted deployment', () => {
    for (const mutation of [
      { verified: true },
      { network: 'other' },
      { contract: other },
      { cases: [] },
      { version: 2 },
      { transactions: [] },
    ])
      expect(() => validateBundle(JSON.stringify({ ...b, ...mutation }))).toThrow()
    expect(() => validateBundle(' '.repeat(1500001))).toThrow()
  })
  it('rejects missing history, failed transactions, invalid envelope and hash substitution', () => {
    for (const mutation of [
      { status: 'NOT_FOUND' },
      { status: 'PENDING' },
      { status: 'FAILED' },
      { hash: otherId },
      { envelopeXdr: b.transactions[1].envelopeXdr },
      { resultMetaXdr: b.transactions[3].resultMetaXdr },
    ])
      expect(() => inspect({ ...b.transactions[2], ...mutation })).toThrow()
  })
  it('masked output actually omits identifiers', () => {
    const text = JSON.stringify(pack(p, 'date', 'replay'))
    for (const token of [o.id, o.buyer, o.merchant, first.hash, first.part])
      expect(text).not.toContain(token)
  })
})
const counterfeit = new Asset('USDC', other).contractId(NETWORK)
const scenarios: [string, Proof[], bigint | null, string?][] = [
  ['partial', independent, 150000000n],
  ['source permutation', [first, buy, approve], 150000000n],
  ['copied installment', [...independent, first], 150000000n, 'Duplicate'],
  ['copied purchase', [...independent, buy], 150000000n, 'Duplicate'],
  ['copied approval', [...independent, approve], 150000000n, 'Duplicate'],
  [
    'different position same installment',
    [...independent, { ...first, event: 9 }],
    150000000n,
    'Duplicate',
  ],
  ['other destination', [...independent, wrong], 150000000n, 'Wrong wallet'],
  ['unlinked right wallet', [...independent, { ...wrong, to: o.buyer }], 150000000n, 'Unlinked'],
  ['wrong token', [...independent, { ...wrong, asset: USDC }], 150000000n, 'Wrong asset'],
  ['missing purchase', [approve, first], null],
  ['missing approval', [buy, first], null],
  ['receipt aged out', [buy, approve], null],
  ['empty reset', [], null],
  ['wrong sender', [buy, approve, { ...first, from: other }], null, 'Wrong wallet'],
  ['wrong recipient', [buy, approve, { ...first, to: other }], null, 'Wrong wallet'],
  ['wrong deployment', [buy, approve, { ...first, contract: XLM }], null, 'Unlinked'],
  ['wrong network', [buy, approve, { ...first, network: 'other' }], null, 'Wrong network'],
  ['wrong order', [buy, approve, { ...first, id: otherId }], null, 'Wrong order'],
  ['wrong installment', [buy, approve, { ...first, part: otherId }], null, 'Needs review'],
  ['wrong issuer', [buy, approve, { ...first, asset: counterfeit }], null, 'Wrong asset'],
  ['wrong ledger', [buy, approve, { ...first, ledger: 1 }], null, 'Needs review'],
  ['wrong amount', [buy, approve, { ...first, amount: o.approved }], null, 'Needs review'],
  ['inconsistent total', [buy, approve, { ...first, paid: o.approved }], null, 'Needs review'],
  ['reused ID different hash', [...independent, { ...first, hash: otherId }], null, 'Duplicate'],
  ['mismatched promise', [buy, { ...approve, amount: 100n }, first], null],
  ['mismatched purchase', [{ ...buy, amount: 25n }, approve, first], null],
  ['wrong direction', [buy, approve, { ...first, to: o.merchant, from: o.buyer }], null],
  ['direct only', [buy, approve, wrong], null],
]
describe('synthetic variations of public facts', () => {
  for (const [name, proofs, gap, status] of scenarios)
    it(name, () => {
      const r = good(...proofs)
      expect(r.remaining).toBe(gap)
      if (status) expect(r.rows.at(-1)?.status).toBe(status)
      if (gap === null) expect(r.errors.length).toBeGreaterThan(0)
    })
  it('official USDC and same-symbol synthetic issuer remain distinct', () => {
    const receipts = independent.map((p) => ({ ...p, asset: USDC }))
    expect(reconcile({ ...o, asset: USDC }, receipts).remaining).toBe(150000000n)
    receipts[2].asset = counterfeit
    expect(reconcile({ ...o, asset: USDC }, receipts).remaining).toBeNull()
  })
  it('generated unique equal installments count twice in any order even with repeats', () => {
    for (let n = 1n; n < 301n; n++) {
      const double = {
        ...o,
        paid: n * 2n,
        count: 2,
        parts: [
          { id: first.part, amount: n, paid: n, ledger: first.ledger },
          { id: otherId, amount: n, paid: n * 2n, ledger: first.ledger + 1 },
        ],
      }
      const a = { ...first, amount: n, paid: n },
        z = { ...a, part: otherId, hash: otherId, paid: 2n * n, ledger: first.ledger + 1 }
      for (const xs of [
        [a, z],
        [z, a, z],
        [a, a, z, z],
      ])
        expect(reconcile(double, [...xs, buy, approve]).remaining).toBe(o.approved - 2n * n)
    }
  })
  it('stale or overpaid state withholds conclusions', () => {
    for (const paid of [0n, 400000000n, 400000001n])
      expect(reconcile({ ...o, paid }, independent).returned).toBeNull()
  })
})
describe('precision and identity', () => {
  it('one stroop through classic maximum', () => {
    expect(parseAmount('0.0000001')).toBe(1n)
    expect(parseAmount('922337203685.4775807')).toBe(MAX)
    for (let i = 0n; i <= 1000n; i++)
      expect(parseAmount(formatAmount((i * MAX) / 1000n))).toBe((i * MAX) / 1000n)
    for (const x of [
      '1e2',
      '+2',
      '-1',
      '1,0',
      '1.00000001',
      '100.',
      '1.2.3',
      '.1',
      ' 9',
      '1 ',
      'NaN',
      '922337203685.4775808',
    ])
      expect(() => parseAmount(x)).toThrow()
  })
  it('only ordinary nonissuer G parties', () => {
    expect(validParty(o.buyer)).toBe(true)
    for (const s of [ISSUER, XLM, 'M' + o.buyer, o.buyer.slice(0, -2), '', o.merchant.toLowerCase()])
      expect(validParty(s)).toBe(false)
  })
})
describe('transport faults', () => {
  const mock = (fn: (method: string, params?: unknown) => unknown) =>
    (async (method, params) => fn(method, params)) as Transport
  it('wrong network before lookup', async () => {
    await expect(
      network(
        undefined,
        mock(() => ({ passphrase: 'other' })),
      ),
    ).rejects.toThrow('Wrong network')
  })
  it('reset and timeout cannot become zero', async () => {
    await expect(
      readState(
        DEMO,
        undefined,
        mock((m) => (m === 'getNetwork' ? { passphrase: NETWORK } : { entries: [] })),
      ),
    ).rejects.toThrow('reset')
    await expect(
      live(
        DEMO,
        [],
        undefined,
        mock(() => {
          throw Error('timeout')
        }),
      ),
    ).rejects.toThrow('timeout')
    for (const status of ['FAILED', 'PENDING', 'NOT_FOUND'])
      await expect(
        receipt(
          first.hash,
          undefined,
          mock(() => ({ status }) as Capture),
        ),
      ).rejects.toThrow()
  })
  it('paginated, deduplicated contract events', async () => {
    let i = 0
    const result = await findEvents(
      o.id,
      1,
      undefined,
      mock(() =>
        ++i === 1
          ? { events: Array(40).fill({ txHash: first.hash, ledger: 1 }), cursor: 'next' }
          : { events: [{ txHash: otherId, ledger: 1 }] },
      ),
    )
    expect(result).toEqual([first.hash, otherId])
    expect(i).toBe(2)
  })
})

it('reported transfer must match both balance changes apart from fees', () => {
  const { changes } = assertSuccess(b.transactions[2])
  checkTransfer(changes, first.from, first.to, first.amount)
  expect(() => checkTransfer(changes, first.from, first.to, first.amount + 1n)).toThrow()
  expect(() => checkTransfer(changes, first.to, first.from, first.amount)).toThrow()
  expect(() => checkTransfer([], first.from, first.to, first.amount)).toThrow()
  expect(() => checkTransfer([...changes, ...changes], first.from, first.to, first.amount)).toThrow()
})

it('pins the deployed instance key and executable', () => {
  const entry = JSON.parse(readFileSync('evidence/testnet/deployment.json', 'utf8')).inst.entries[0]
  checkInstance(entry)
  expect(() => checkInstance(entry, otherId)).toThrow()
  expect(() => checkInstance({ ...entry, key: 'forged' })).toThrow()
  expect(() => checkInstance(entry, undefined, XLM)).toThrow()
})
it('withholds incomplete event pages without a cursor', async () => {
  const truncated = (async () => ({
    events: Array(40).fill({ ledger: 1, txHash: first.hash }),
  })) as Transport
  await expect(findEvents(o.id, 1, undefined, truncated)).rejects.toThrow('page unavailable')
})
