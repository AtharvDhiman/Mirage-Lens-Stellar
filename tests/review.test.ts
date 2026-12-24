import { scValToNative } from '@stellar/stellar-sdk'
import { expect, it } from 'vitest'
import xlm from '../evidence/testnet/bundle.json'
import circle from '../evidence/testnet/usdc.json'
import varial from '../evidence/varial/archive.json'
import { hex, SCALE, USDC, XLM } from '../src/chain'
import { pack } from '../src/pack'
import { assertSuccess, inspect, reconcile, replay, validateBundle } from '../src/verify'
import { validateAuth, verifySignature, type Intent } from '../src/wallet/flow'
import { maskedQueueCsv, observed, varialExample } from '../src/wallet/queue'

// The expected schedules come from the public case descriptions. Exclude the
// separate direct transfer at index 3 from the partial order's contract calls.
const native = validateBundle(JSON.stringify(xlm))
const credit = validateBundle(JSON.stringify(circle))
const examples = [
  {
    name: 'Partial XLM',
    report: replay(native, 0),
    calls: native.transactions.slice(0, 3),
    unit: 'XLM',
    schedule: [100, 40, 25],
  },
  {
    name: 'Completed XLM approval',
    report: replay(native, 3),
    calls: native.transactions.slice(4),
    unit: 'XLM',
    schedule: [100, 40, 25, 15],
  },
  {
    name: 'Circle USDC',
    report: replay(credit, 2),
    calls: credit.transactions,
    unit: 'USDC',
    schedule: [3, 2, 1, 1],
  },
  {
    name: 'Varial XLM',
    report: reconcile(varialExample(), varial.transactions.map(inspect)),
    calls: varial.transactions,
    unit: 'XLM',
    schedule: [100, 100, 25, 75],
  },
]

it.each(examples)(
  '$name matches the wallet authorization for every recorded step',
  ({ report, calls, unit, schedule }) => {
    const { order } = report
    expect(report.errors).toEqual([])
    expect(calls).toHaveLength(schedule.length)
    expect(order.asset).toBe(unit === 'XLM' ? XLM : USDC)
    let paid = 0n
    for (const [index, capture] of calls.entries()) {
      const { tx } = assertSuccess(capture)
      const op = tx.operations[0]
      if (op.type !== 'invokeHostFunction' || op.func.type !== 'hostFunctionTypeInvokeContract')
        throw Error('Expected a contract invocation')
      const buy = index === 0
      const approve = index === 1
      const count = Math.max(0, index - 2)
      const amount = BigInt(schedule[index]) * SCALE
      const sender = buy ? order.buyer : order.merchant
      const intent: Intent = {
        action: buy ? 'buy' : approve ? 'approve_refund' : 'pay_part',
        sender,
        target: buy ? order.merchant : order.buyer,
        amount,
        asset: order.asset,
        key: buy
          ? hex(scValToNative(op.func.invokeContract.args[2]))
          : approve
            ? order.id
            : order.parts[count].id,
        order: buy
          ? undefined
          : {
              ...order,
              approved: approve ? 0n : order.approved,
              approval_ledger: approve ? 0 : order.approval_ledger,
              count,
              paid,
              parts: order.parts.slice(0, count),
            },
      }
      expect(op.source ?? tx.source).toBe(sender)
      // Read the existing public envelope only. Never request a wallet signature.
      verifySignature(tx, capture.envelopeXdr, sender)
      validateAuth(intent, op.auth ?? [])
      if (index >= 2) paid += amount
    }
    expect(report.returned).toBe(paid)
    expect(report.remaining).toBe(BigInt(schedule[1]) * SCALE - paid)
  },
)

it.each(examples)(
  '$name preserves amounts and shortens references in both exports',
  ({ report, calls, unit, schedule }) => {
    const { order } = report
    const [price, approved, ...parts] = schedule
    const paid = parts.reduce((sum, amount) => sum + amount, 0)
    const at = observed({ order })
    const data = pack(report, at, 'Archived replay')
    const csv = maskedQueueCsv([{ order }])
    expect(data.order).toBe(order.id.slice(0, 6) + '…' + order.id.slice(-5))
    expect(data.approved).toBe(approved + ' ' + unit)
    expect(data.returned).toBe(paid + ' ' + unit)
    expect(data.remaining).toBe(approved - paid + ' ' + unit)
    expect(data.installments).toEqual(
      calls.slice(2).map(({ hash }, i) => ({
        amount: parts[i] + ' ' + unit,
        reference: hash.slice(0, 6) + '…' + hash.slice(-5),
      })),
    )
    const fields = csv.trim().split('\r\n')[1].split(',')
    expect(fields.slice(0, 5)).toEqual([
      'Stellar Testnet',
      'Archived example',
      at,
      'Order ' + order.id.slice(0, 8) + '...' + order.id.slice(-6),
      'Merchant ' + order.merchant.slice(0, 5) + '...' + order.merchant.slice(-5),
    ])
    expect(fields.slice(6)).toEqual(
      [unit, price, approved, paid, approved - paid, parts.length].map(String),
    )
    const exports = csv + JSON.stringify(data)
    for (const ref of [
      order.id,
      order.buyer,
      order.merchant,
      ...order.parts.map((p) => p.id),
      ...calls.map((c) => c.hash),
    ])
      expect(exports).not.toContain(ref)
  },
)
