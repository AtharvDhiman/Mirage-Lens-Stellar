import { useState } from 'react'
import { ArrowUpRight, Search } from 'lucide-react'
import { formatAmount as fmt, parseAmount, XLM } from './chain'
import { checkedParts, combinations } from './trace'
import { short } from './pack'
import type { Report } from './verify'

export default function TracePanel({
  report,
  inspect,
}: {
  report: Report
  inspect: (row: number) => void
}) {
  const parts = checkedParts(report)
  const [raw, setRaw] = useState('')
  const [limit, setLimit] = useState('')
  const [result, setResult] = useState<
    ReturnType<typeof combinations> & { target: bigint; total: bigint }
  >()
  const [error, setError] = useState(false)
  if (!parts?.length) return null
  const unit = report.order.asset === XLM ? 'XLM' : 'USDC'
  const money = (n: bigint) => fmt(n) + ' ' + unit
  const end = limit ? Number(limit) : parts.length
  function clear() {
    setError(false)
    setResult(undefined)
  }
  function reset() {
    clear()
    setRaw('')
    setLimit('')
  }
  function compare() {
    if (!parts) return
    clear()
    try {
      const target = parseAmount(raw.trim())
      const values = parts.slice(0, end).map(({ proof }) => proof.amount)
      setResult({ target, total: values.reduce((a, b) => a + b, 0n), ...combinations(values, target) })
    } catch {
      setError(true)
    }
  }
  return (
    <details
      className="panel more trace"
      onToggle={(e) => {
        if (!e.currentTarget.open) reset()
      }}
    >
      <summary>Which payouts add up to my receipt?</summary>
      <p>
        Compare a single total with any combination of checked installments. Each payout counts once.
        Choose an earlier cutoff to check what had arrived then.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          compare()
        }}
        autoComplete="off"
      >
        <label>
          Receipt total in {unit}
          <input
            inputMode="decimal"
            maxLength={20}
            value={raw}
            placeholder={fmt(report.order.approved)}
            onChange={(e) => {
              clear()
              setRaw(e.target.value)
            }}
          />
        </label>
        <label>
          Include payouts through
          <select
            value={limit}
            onChange={(e) => {
              clear()
              setLimit(e.target.value)
            }}
          >
            <option value="">Latest checked payout</option>
            {parts.slice(0, -1).map(({ proof }, i) => (
              <option value={i + 1} key={proof.hash}>
                #{i + 1} · Ledger {proof.ledger}
              </option>
            ))}
          </select>
        </label>
        <button className="primary" type="submit">
          <Search /> Find combinations
        </button>
      </form>
      {error && <p role="alert">Enter a positive Stellar amount with up to seven decimal places.</p>}
      {result && (
        <div className="trace-output">
          <div role="status">
            <strong>
              {!result.count
                ? 'No exact combination'
                : result.count === 1
                  ? 'One possible combination'
                  : result.count.toLocaleString('en-US') + ' possible combinations'}
            </strong>
            <p>
              Receipt {money(result.target)} · Checked through payout {end} of {parts.length} ·{' '}
              {money(result.total)} in total.
            </p>
            {result.total < result.target && (
              <p>The receipt exceeds these payouts by {money(result.target - result.total)}.</p>
            )}
            {end < parts.length && (
              <p>Later payouts excluded · {money(report.checked - result.total)}.</p>
            )}
            {result.count > 2 && <p>Showing two examples.</p>}
          </div>
          {result.paths.map((path, i) => (
            <div className="trace-path" key={i}>
              <b>{result.count === 1 ? 'Inspect' : 'Option ' + (i + 1)}</b>
              {path.map((index, j) => {
                const { proof, row } = parts[index]
                return (
                  <span key={proof.hash}>
                    {j > 0 && '+ '}
                    <button
                      onClick={() => inspect(row)}
                      aria-label={'Inspect payout ' + (index + 1) + ', ' + money(proof.amount)}
                    >
                      #{index + 1} · {money(proof.amount)} <small>{short(proof.hash)}</small>
                      <ArrowUpRight />
                    </button>
                  </span>
                )
              })}
            </div>
          ))}
          <p>
            {result.count
              ? 'Amounts alone cannot identify a payment. Check the full transaction references and recipient before linking the receipt.'
              : 'Ask for the original transaction references and check the currency and payout dates.'}{' '}
            This comparison leaves the order unchanged.
          </p>
          <button onClick={reset}>Clear comparison</button>
        </div>
      )}
    </details>
  )
}
