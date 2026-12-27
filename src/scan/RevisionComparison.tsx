import { useState } from 'react'
import { DEMO, ISSUER } from '../chain'
import type { Ledger } from './claims'
import { compareVersions, reportLimit } from './provider'

type Result = ReturnType<typeof compareVersions>

const fields = [
  ['Reported refund', 'claimed'],
  ['Fees listed separately', 'fees'],
  ['Matched to checked payouts', 'linked'],
  ['Unmatched amount', 'unlinked'],
] as const

function Summary({ result, ledger }: { result: Result; ledger: Ledger }) {
  if (!result.ok) return <p role="alert">{result.error}</p>
  return (
    <section aria-label="Refund version comparison" data-testid="revision-result">
      <strong role="status">
        {result.repeated ? 'Repeated notification · same payment details' : 'Refund report changed'}
      </strong>
      <p>
        This order shows {ledger.returned} {ledger.asset} returned. Each column describes the same order.
        A revised amount or fee cannot establish a second payout.
      </p>
      <table aria-label={'Refund versions in ' + ledger.asset}>
        <thead>
          <tr>
            <th scope="col">In {ledger.asset}</th>
            <th scope="col">Earlier</th>
            <th scope="col">Later</th>
          </tr>
        </thead>
        <tbody>
          {fields.map(([label, key]) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              <td>{result.earlier[key]}</td>
              <td>{result.later[key]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {result.changes.length > 0 && (
        <ol aria-label="Changed payment references" tabIndex={0}>
          {result.changes.map(({ kind, from, to }, i) => (
            <li key={i}>
              <b>{kind}</b>
              {[from, to].map((line, side) =>
                line ? (
                  <small key={side}>
                    {side ? 'Later' : 'Earlier'} row {line.row} ·{' '}
                    {line.rail === 'stellar' ? 'Stellar' : 'External'} · {line.amount} {ledger.asset} ·
                    fee {line.fee} {ledger.asset} · {line.support}
                  </small>
                ) : null,
              )}
            </li>
          ))}
        </ol>
      )}
      <small>
        Unchanged payment rows · {result.unchanged}.{' '}
        {result.later.unlinked !== '0'
          ? 'Ask the provider for settlement evidence for unmatched payments.'
          : 'The later report’s payment references agree with checked payouts. Check the approved amount before closing the case.'}
        {result.changes.some((change) => !change.to) &&
          ' Ask why a reference disappeared. A missing row alone cannot establish a reversal.'}
      </small>
    </section>
  )
}

function example(id: string, amount: string, fee: string) {
  return JSON.stringify(
    { amount_refunded: amount, amount_fee: fee, payments: [{ id_type: 'stellar', id, amount, fee }] },
    null,
    2,
  )
}

function Versions({ ledger }: { ledger: Ledger }) {
  const [inputs, setInputs] = useState(['', ''])
  const [sample, setSample] = useState(false)
  const [confirmed, setConfirmed] = useState(false)
  const [result, setResult] = useState<Result>()
  const payout =
    ledger.orderId === DEMO && ledger.asset === 'XLM' && ledger.payouts?.length === 1
      ? ledger.payouts[0]
      : undefined
  const empty = inputs.every((raw) => !raw)
  const tooLong = inputs.some((raw) => raw.length > reportLimit)

  function edit(next: string[]) {
    setInputs(next)
    setConfirmed(false)
    setSample(false)
    setResult(undefined)
  }

  function tryExample(id: string, repeat: boolean) {
    const later = example(id, '25', '0.5')
    const earlier = repeat ? later : example(id, '20', '0.5')
    edit([earlier, later])
    setSample(true)
    setResult(compareVersions(earlier, later, ledger))
  }

  return (
    <>
      <p>
        Did the anchor correct a payment or list another one? Check two complete reports locally. The
        order stays unchanged.
      </p>
      {payout?.amount === '25' && (empty || sample) && (
        <div className="scan-controls">
          <button type="button" onClick={() => tryExample(payout.hash, false)}>
            Try a correction
          </button>
          <button type="button" onClick={() => tryExample(payout.hash, true)}>
            Try a repeat
          </button>
        </div>
      )}
      {sample && result && (
        <>
          <p>Fictional reports refer to one checked Testnet payout. The fee is reported separately.</p>
          <Summary result={result} ledger={ledger} />
        </>
      )}
      <div className="revision-inputs">
        {['Earlier refunds object', 'Later refunds object'].map((label, i) => (
          <label key={label}>
            {label}
            <textarea
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              placeholder="Paste sanitized refunds JSON"
              rows={4}
              value={inputs[i]}
              onChange={(e) => edit(inputs.map((raw, j) => (i === j ? e.currentTarget.value : raw)))}
            />
          </label>
        ))}
      </div>
      <small>
        Use complete snapshots in time order, up to 100 payments and{' '}
        {reportLimit.toLocaleString('en-US')} characters each. Remove personal data and tokens. Replace
        external IDs with distinct codes, using the same code for the same payment in both versions.
        Closing this panel clears both inputs.
      </small>
      {!sample && (
        <label className="provider-confirm">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => {
              setConfirmed(e.currentTarget.checked)
              setResult(undefined)
            }}
          />
          <span>
            I checked both complete versions against the same buyer, order and Testnet input asset (
            {ledger.asset}
            {ledger.asset === 'USDC' ? ' · ' + ISSUER : ''}) and confirmed their sequence.
          </span>
        </label>
      )}
      <div className="scan-controls">
        {!sample && (
          <button
            type="button"
            disabled={!confirmed || tooLong || inputs.some((raw) => !raw.trim())}
            onClick={() => setResult(compareVersions(inputs[0], inputs[1], ledger))}
          >
            Compare versions
          </button>
        )}
        {!empty && (
          <button type="button" onClick={() => edit(['', ''])}>
            Clear both versions
          </button>
        )}
      </div>
      {tooLong && <p role="alert">A version exceeds the character limit. Check both reports.</p>}
      {!sample && result && <Summary result={result} ledger={ledger} />}
    </>
  )
}

export default function RevisionComparison({ ledger }: { ledger: Ledger }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="revisions" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        Compare two refund versions <span>SEP-24</span>
      </summary>
      {open &&
        (ledger.returned === null ? (
          <p role="status">
            Recheck the order before comparing versions. Its returned total is unavailable.
          </p>
        ) : (
          <Versions ledger={ledger} />
        ))}
    </details>
  )
}
