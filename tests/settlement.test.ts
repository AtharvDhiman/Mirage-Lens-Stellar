import { describe, expect, it } from 'vitest'
import { archivedPayments, example, sampleHash } from '../src/settlement/example'
import { fileLimit, headers, parseBatch } from '../src/settlement/input'
import { masked, review } from '../src/settlement/review'
import { MAX, SCALE } from '../src/chain'

const payments = archivedPayments()
const [first, second, third, same] = payments
const { from, to, operation } = first
const issuer = third.to
const anotherHash = 'a'.repeat(64)
const ticket = (id = 'Sale_1', amount = '7', asset = 'XLM', bank = '') =>
  [id, from, to, asset, bank, amount].join(',')
const payout = (id = 'Sale_1', op = operation, hash = sampleHash) => [id, hash, op].join(',')
const batch = (tickets = [ticket()], payouts = [payout()]) =>
  parseBatch([headers[0], ...tickets].join('\n'), [headers[1], ...payouts].join('\n'))

describe('independent tickets and payout manifest', () => {
  it('preserves the exact 17-digit operation identifiers across quoted cells and Windows CSV exports', () => {
    const quote = (s: string) =>
      s
        .split(',')
        .map((v) => '"' + v + '"')
        .join(',')
    const input = parseBatch(
      '\uFEFF' + quote(headers[0]) + '\r\n' + quote(ticket('Sale_1', '10.0000000')) + '\r\n',
      [headers[1], payout('Sale_1', 'op_' + operation), payout('Sale_1', second.operation)]
        .map(quote)
        .join('\r\n') + '\r\n',
    )
    expect(input.links.map((l) => l.operation)).toEqual(['27725474184568833', '27725474184568834'])
    expect(review(input, payments)[0]).toMatchObject({
      state: 'Amount matched',
      counted: 10n * SCALE,
      difference: 0n,
    })
  })
  it('supports one stroop and the signed int64 ceiling exactly', () => {
    const data = batch(
      [ticket('Tiny', '0.0000001'), ticket('Max', '922337203685.4775807')],
      [payout('Max', '9223372036854775807')],
    )
    expect(data.tickets.map((t) => t.expected)).toEqual([1n, MAX])
    expect(data.links[0].operation).toBe('9223372036854775807')
  })
  it('rejects malformed or out-of-range money rather than rounding', () => {
    for (const raw of [
      '',
      '0',
      '-1',
      '1e4',
      '01',
      '0.00000001',
      '922337203685.4775808',
      '1,000',
      '1.',
      '+2',
      '=7',
    ])
      expect(() => batch([ticket('Sale_1', raw)])).toThrow()
  })
  it('requires a known ticket, full lowercase hash and positive exact decimal operation reference', () => {
    for (const op of [
      '',
      '0',
      '01',
      'op_0',
      'op_op_2',
      '2E16',
      '1.00',
      '-1',
      '9223372036854775808',
      '1'.repeat(20),
    ])
      expect(() => batch(undefined, [payout('Sale_1', op)])).toThrow()
    for (const link of [
      payout('unknown'),
      payout().toUpperCase(),
      payout('Sale_1', operation, sampleHash.slice(1)),
      payout('Sale_1', operation, sampleHash.toUpperCase()),
      payout() + ',note',
      payout().replace(',', ';'),
    ])
      expect(() => batch(undefined, [link])).toThrow()
  })
  it('rejects unknown columns, empty ticket input, duplicate aliases and text outside the limited CSV schema', () => {
    expect(() => parseBatch(headers[0] + ',note\n' + ticket() + ',x', headers[1])).toThrow()
    expect(() => parseBatch(headers[0] + '\n' + ticket(), 'ticket,operation,transaction')).toThrow()
    expect(() => batch([])).toThrow()
    expect(() => batch([ticket(), ticket()])).toThrow()
    for (const id of [
      '',
      'x'.repeat(25),
      '=123',
      '+cmd',
      '@user',
      '-line',
      'with space',
      'X,Y',
      'X\nY',
      'X"Y',
    ])
      expect(() => batch([ticket(id)], [])).toThrow()
  })
  it('requires distinct public accounts, a credit issuer and a consistent native asset', () => {
    for (const row of [
      ticket().replace(from, to),
      ticket().replace(to, 'S' + to.slice(1)),
      ticket().replace(to, to.slice(1)),
      ticket('Sale_1', '7', 'XLM', issuer),
      ticket('Sale_1', '7', 'USDC'),
      ticket('Sale_1', '7', 'USD', to),
      ticket('Sale_1', '7', 'TOOLONGASSET1', issuer),
      ticket('Sale_1', '7', 'USD$', issuer),
    ])
      expect(() => batch([row])).toThrow()
  })
  it('enforces input and lookup budgets independently of duplicate claims', () => {
    const tickets = Array.from({ length: 100 }, (_, i) => ticket('T' + i))
    const links = Array.from({ length: 100 }, (_, i) => payout('T' + i, String(1 + (i % 30))))
    expect(batch(tickets, links).links).toHaveLength(100)
    expect(() => batch([...tickets, ticket()], [])).toThrow()
    expect(() => batch(tickets, [...links, links[0]])).toThrow()
    expect(() => batch(tickets, [...links.slice(0, 30), payout('T0', '1', anotherHash)])).toThrow()
    expect(() => parseBatch(headers[0] + '\n' + ticket() + ' '.repeat(fileLimit), headers[1])).toThrow()
    expect(() => parseBatch(headers[0] + '\n' + ticket(), headers[1] + ' '.repeat(fileLimit))).toThrow()
  })
})

describe('allocation review', () => {
  it('reproduces the real six-operation capture and its fictional ticket decisions', () => {
    const { tickets, payouts, rows } = example()
    expect(payments).toHaveLength(6)
    expect(payments.every((p) => p.hash === sampleHash && p.ledger === 6455340)).toBe(true)
    expect(rows.map((r) => r.state)).toEqual([
      'Amount matched',
      'Shared operation',
      'Shared operation',
      'Below expected',
      'Wrong recipient',
      'Amount matched',
    ])
    expect(rows.map((r) => r.difference)).toEqual([0n, null, null, 2n * SCALE, null, 0n])
    expect(review(parseBatch(tickets, payouts), [...payments].reverse())).toEqual(rows)
  })
  it('keeps identical payouts distinct when the manifest assigns distinct operations', () => {
    const input = batch([ticket('T1'), ticket('T2')], [payout('T1'), payout('T2', same.operation)])
    expect(first.amount).toBe(same.amount)
    expect(first.to).toBe(same.to)
    expect(review(input, payments).map((r) => r.state)).toEqual(['Amount matched', 'Amount matched'])
  })
  it('blocks every use of the same operation across tickets regardless of order, prefix or hash', () => {
    for (const hash of [sampleHash, anotherHash]) {
      const input = batch(
        [ticket('T1'), ticket('T2')],
        [payout('T1'), payout('T2', 'op_' + operation, hash)],
      )
      for (const item of [
        input,
        { tickets: [...input.tickets].reverse(), links: [...input.links].reverse() },
      ]) {
        const rows = review(item, payments)
        expect(rows.map((r) => r.findings[0].related)).toEqual([[3], [2]])
        for (const row of rows)
          expect(row).toMatchObject({ state: 'Shared operation', counted: 0n, difference: null })
      }
    }
  })
  it('keeps a repeated reference on the same ticket from doubling the amount', () => {
    const input = batch([ticket('Sale_1', '14')], [payout(), payout()])
    expect(review(input, payments)[0]).toMatchObject({
      state: 'Shared operation',
      counted: 0n,
      difference: null,
    })
  })
  it('reports missing, mismatched, conflicting or nonpositive evidence as unresolved', () => {
    expect(review(batch(undefined, []), payments)[0]).toMatchObject({
      state: 'No reference',
      counted: 0n,
      difference: null,
    })
    for (const rows of [
      [],
      [second],
      [{ ...first, hash: anotherHash }],
      [{ ...first, amount: 0n }],
      [{ ...first, amount: -1n }],
      [first, { ...first, hash: anotherHash }],
    ]) {
      expect(review(batch(), rows)[0]).toMatchObject({
        state: 'Unverified',
        counted: 0n,
        difference: null,
      })
    }
  })
  it('retains valid partial evidence but never reports a known difference with an unresolved row', () => {
    const input = batch(undefined, [payout(), payout('Sale_1', second.operation)])
    expect(review(input, [first])[0]).toMatchObject({
      state: 'Unverified',
      counted: 7n * SCALE,
      difference: null,
    })
    expect(review(input, payments)[0]).toMatchObject({
      state: 'Above expected',
      counted: 10n * SCALE,
      difference: -3n * SCALE,
    })
  })
  it('prioritizes shared references even when other evidence is missing', () => {
    const data = batch(
      [ticket('T1'), ticket('T2')],
      [payout('T1', second.operation), payout('T1'), payout('T2')],
    )
    const row = review(data, [first])[0]
    expect(row.findings.map((f) => f.problem)).toEqual(['Unverified', 'Shared operation'])
    expect(row.state).toBe('Shared operation')
  })
  it('checks payment direction and exact issued asset against independent ticket terms', () => {
    const input = batch([ticket('Sale_1', '7', 'USDC', issuer)])
    const credit = { ...first, code: 'USDC', issuer }
    expect(review(input, [credit])[0].state).toBe('Amount matched')
    for (const [change, state] of [
      [{ from: issuer }, 'Wrong sender'],
      [{ to: issuer }, 'Wrong recipient'],
      [{ issuer: from }, 'Wrong asset'],
      [{ code: 'usdc' }, 'Wrong asset'],
      [{ issuer: '', code: 'XLM' }, 'Wrong asset'],
    ] as const)
      expect(review(input, [{ ...credit, ...change }])[0]).toMatchObject({
        state,
        counted: 0n,
        difference: null,
      })
  })
})

describe('prior shift allocation history', () => {
  it('excludes a supplied earlier operation while allowing distinct payments of the same amount', () => {
    const data = batch(
      [ticket(), ticket('Sale_2')],
      [
        payout(),
        payout('Sale_2', same.operation),
        payout('PRIOR', operation, anotherHash),
        payout('PRIOR', third.operation),
      ],
    )
    expect(data.links.map((l) => l.operation)).toEqual([operation, same.operation])
    expect(data.prior?.size).toBe(2)
    const rows = review(data, payments)
    expect(rows[0]).toMatchObject({ state: 'Already allocated', counted: 0n, difference: null })
    expect(rows[1]).toMatchObject({ state: 'Amount matched', counted: 7n * SCALE, difference: 0n })
    expect(review(batch(), payments)[0].state).toBe('Amount matched')
  })
  it('never uses a prior listing as current evidence', () => {
    expect(() => batch([ticket('Prior')], [])).toThrow(/reserved/)
    const data = batch([ticket()], [payout('PRIOR')])
    expect(data.links).toEqual([])
    expect(review(data, payments)[0].state).toBe('No reference')
  })
  it('returns the same reason when a ticket has several types of exceptions in reversed order', () => {
    const links = [payout(), payout('Sale_1', third.operation), payout('Sale_1', second.operation)]
    for (const order of [links, links.slice().reverse()]) {
      const row = review(batch([ticket()], order), [first, third])[0]
      expect(row).toMatchObject({ state: 'Unverified', counted: 7n * SCALE, difference: null })
    }
  })
})

describe('support export', () => {
  it('retains row numbers and asset groups without identifiers or pasted text', () => {
    const rows = review(
      batch(
        [
          ticket('PrivA', '6', 'SecretUSD', issuer),
          ticket('PrivB', '2', 'SecretUSD', from),
          ticket('PrivC', '1', 'SecretUSD', issuer),
        ],
        [payout('PrivA')],
      ),
      [{ ...first, code: 'SecretUSD', issuer }],
    )
    const csv = masked(rows, 'Horizon Testnet')
    for (const privateValue of [
      'PrivA',
      'PrivB',
      'PrivC',
      'SecretUSD',
      from,
      to,
      issuer,
      sampleHash,
      operation,
    ])
      expect(csv).not.toContain(privateValue)
    const lines = csv
      .trim()
      .split('\r\n')
      .map((s) => s.split(','))
    expect(lines.slice(1).map((c) => c.slice(0, 6))).toEqual([
      ['Horizon Testnet', '2', 'Asset-1', '6', '7', '-1'],
      ['Horizon Testnet', '3', 'Asset-2', '2', '0', 'unknown'],
      ['Horizon Testnet', '4', 'Asset-1', '1', '0', 'unknown'],
    ])
    expect(lines.every((c) => c.length === 8)).toBe(true)
  })
  it('marks replay evidence separately and preserves all decision columns', () => {
    const { rows } = example()
    const csv = masked(rows, 'Testnet replay').trim().split('\r\n')
    expect(csv).toHaveLength(rows.length + 1)
    rows.forEach((row, i) => {
      const fields = csv[i + 1].split(',')
      expect(fields[0]).toBe('Testnet replay')
      expect(fields.slice(6)).toEqual([row.state, row.action])
    })
  })
})
