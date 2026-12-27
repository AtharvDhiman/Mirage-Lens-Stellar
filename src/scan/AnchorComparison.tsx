import { useState } from 'react'
import type { Ledger } from './claims'
import { DEMO, ISSUER } from '../chain'
import { exampleReport, providerReport, reportLimit } from './provider'
import RevisionComparison from './RevisionComparison'
import './provider.css'

export default function Provider({ ledger }: { ledger: Ledger }) {
  return (
    <>
      <SingleReport ledger={ledger} />
      <RevisionComparison ledger={ledger} />
    </>
  )
}

function SingleReport({ ledger }: { ledger: Ledger }) {
  const [source, setSource] = useState('')
  const [example, setExample] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [result, setResult] = useState<ReturnType<typeof providerReport>>()
  const [error, setError] = useState(false)
  function reset(text = '') {
    setSource(text)
    setExample(false)
    setConfirm(false)
    setError(false)
    setResult(undefined)
  }
  function compare(input: string) {
    try {
      setResult(providerReport(input, ledger))
      setError(false)
    } catch {
      setResult(undefined)
      setError(true)
    }
  }
  const asset = ledger.asset
  return (
    <details
      className="provider"
      onToggle={(e) => {
        if (!e.currentTarget.open) reset()
      }}
    >
      <summary>
        Compare an anchor refund report <span>SEP-24</span>
      </summary>
      <p>
        Check the payments an anchor lists against this order’s Testnet payouts. This comparison runs on
        your device and never changes the order.
      </p>
      {ledger.returned === null ? (
        <p role="status">
          Recheck the order before comparing references. Its returned total is unavailable.
        </p>
      ) : (
        <>
          {ledger.orderId === DEMO && (
            <button
              type="button"
              onClick={() => {
                const data = exampleReport(ledger)
                reset(data)
                setExample(true)
                compare(data)
              }}
            >
              Try a mixed refund
            </button>
          )}
          <label>
            Refunds object only
            <textarea
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              rows={5}
              placeholder="Paste just the JSON inside “refunds”"
              value={source}
              onChange={(e) => reset(e.currentTarget.value)}
            />
          </label>
          <small>
            Up to 100 payments and {reportLimit.toLocaleString('en-US')} characters. Leave out customer
            data, tokens and account details. Replace external IDs with short codes.
          </small>
          {example ? (
            <p>Fictional anchor report · one checked payment and one outside reference.</p>
          ) : (
            <label className="provider-confirm">
              <input
                type="checkbox"
                checked={confirm}
                onChange={(e) => {
                  setConfirm(e.currentTarget.checked)
                  setResult(undefined)
                  setError(false)
                }}
              />
              <span>
                I checked the original buyer, order and Testnet input asset ({asset}
                {asset === 'USDC' ? ' · ' + ISSUER : ''}) against my records.
              </span>
            </label>
          )}
          <div className="scan-controls">
            {!example && (
              <button
                type="button"
                disabled={!confirm || !source.trim() || source.length > reportLimit}
                onClick={() => compare(source)}
              >
                Compare references
              </button>
            )}
            {source && (
              <button type="button" onClick={() => reset()}>
                Clear report
              </button>
            )}
          </div>
          {source.length > reportLimit && (
            <p role="alert">Report is too large. Check the character limit.</p>
          )}
          {error && (
            <p role="alert">
              Could not read this report. Check amount_refunded, amount_fee and each payment’s id,
              id_type, amount and fee. Use decimal strings and complete Stellar hashes.
            </p>
          )}
          {result && (
            <section data-testid="anchor-result" aria-label="Provider comparison">
              <strong role="status">
                {!result.consistent
                  ? 'Totals disagree · pairing paused'
                  : result.complete
                    ? 'All references agree'
                    : 'Review unmatched payments'}
              </strong>
              <dl>
                <div>
                  <dt>Reported refund</dt>
                  <dd>
                    {result.claimed} {asset}
                  </dd>
                </div>
                <div>
                  <dt>Fees listed separately</dt>
                  <dd>
                    {result.fees} {asset}
                  </dd>
                </div>
                {result.consistent ? (
                  <>
                    <div>
                      <dt>Matched to checked payouts</dt>
                      <dd>
                        {result.linked} {asset}
                      </dd>
                    </div>
                    <div>
                      <dt>Unmatched report rows</dt>
                      <dd>
                        {result.unlinked} {asset}
                      </dd>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <dt>Sum of payment rows</dt>
                      <dd>
                        {result.rowsTotal} {asset}
                      </dd>
                    </div>
                    <div>
                      <dt>Sum of fee rows</dt>
                      <dd>
                        {result.rowsFees} {asset}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
              <ol>
                {result.rows.map((r, i) => (
                  <li key={i}>
                    {r.amount} {asset} · {r.reason}
                    {r.ledgerNumber ? ' · ledger ' + r.ledgerNumber : ''}
                  </li>
                ))}
              </ol>
              {result.consistent && result.omitted > 0 && (
                <p>Checked payouts without a matching report row · {result.omitted}</p>
              )}
              <small>
                Ask the provider for the destination and settlement reference of any unmatched payment. A
                fee, a repeated hash or an external ID cannot establish another wallet credit. Unmatched
                amounts are not a balance due.
              </small>
            </section>
          )}
        </>
      )}
    </details>
  )
}
