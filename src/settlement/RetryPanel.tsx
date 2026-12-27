import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Download, FileSpreadsheet, RefreshCw, RotateCcw } from 'lucide-react'
import { formatAmount } from '../chain'
import { short } from '../pack'
import { recipient } from './accounts'
import PayoutHeader from './PayoutHeader'
import { readExport } from './witness'
import { downloadCSV } from './save'
import { maxExport, plainAccount, retryRows, type RetryEntry } from './sdpInput'
import { retryExample } from './retryExample'
import { advice, maskedRetries, retryReferences, reviewRetries } from './retry'
import './settlement.css'
import './pilot.css'
import './retry.css'

type Findings = ReturnType<typeof reviewRetries>
type Report = { source: 'Testnet replay' | 'Horizon + RPC Testnet'; findings: Findings }
function routeLabel(to: string) {
  const address = recipient(to)
  return address?.id !== undefined
    ? 'Routing ID ' + address.id
    : address
      ? 'Base account ' + short(to)
      : 'Check address'
}

function Queue({ source, findings }: Report) {
  const [current, select] = useState(0)
  const focus = useRef<HTMLElement>(null)
  if (!findings.length)
    return (
      <p role="status">
        There are no open or flagged records in this file. Check completed records in the{' '}
        <a href="#/pilot">export review</a>.
      </p>
    )
  const item = findings[current]
  const { entry, reason, candidates, alternate } = item
  const same = findings.filter((row) => row.candidates.length).length
  return (
    <div className="retry-results">
      <div className="batch-line">
        <h2>Review before retrying</h2>
        <button
          onClick={() =>
            downloadCSV(maskedRetries(findings, source === 'Horizon + RPC Testnet'), 'retry-review.csv')
          }
        >
          <Download />
          Masked review
        </button>
      </div>
      <p className="retry-status" role="status">
        {source} · {same} of {findings.length} records under review have matching payment details.
      </p>
      <div className="retry-panes">
        <div role="group" aria-label="Records to review" className="retry-list">
          {findings.map((r, i) => (
            <button
              key={r.entry.row}
              aria-pressed={i === current}
              onClick={() => {
                select(i)
                if (matchMedia('(max-width:760px)').matches)
                  requestAnimationFrame(() => focus.current?.focus())
              }}
            >
              <span>
                <small>
                  Record {r.entry.row} · {r.entry.status}
                </small>
                {r.reason}
              </span>
              <ArrowRight size={17} />
            </button>
          ))}
        </div>
        <section className="panel retry-proof" ref={focus} tabIndex={-1} aria-label="Retry evidence">
          <div className="kicker">
            Record {entry.row} · {entry.status}
          </div>
          <h3 aria-live="polite">{reason}</h3>
          {reason !== 'Check input' && (
            <div className="retry-compare">
              <div>
                <small>Export instruction</small>
                <b>
                  {formatAmount(entry.amount!)} {entry.code}
                </b>
                <span>{routeLabel(entry.to)}</span>
              </div>
              <ArrowRight aria-hidden="true" />
              <div>
                <small>
                  {alternate.length && !candidates.length ? 'Different route' : 'Same fields'}
                </small>
                <b>
                  {candidates.length
                    ? candidates.length + ' matching'
                    : alternate.length
                      ? 'Check route'
                      : 'No match'}
                </b>
                <span>
                  {candidates.length
                    ? routeLabel(entry.to)
                    : alternate.length === 1
                      ? routeLabel(alternate[0].to)
                      : 'In this history'}
                </span>
              </div>
            </div>
          )}
          <p className="retry-action">{advice[reason]}</p>
          {entry.related.length > 0 && (
            <p>
              Same external code on {entry.related.length === 1 ? 'record' : 'records'}{' '}
              {entry.related.join(', ')}.{' '}
              {item.linked.length > 0 && 'Payment fields also agree on ' + item.linked.join(', ') + '.'}{' '}
              Codes can be reused for different purposes.
            </p>
          )}
          {alternate.length > 0 && (
            <p>
              Another routing ID or base address under the same wallet appears in related payments. It
              cannot stand in for this recipient.
            </p>
          )}
          <details key={entry.row}>
            <summary>Inspect Stellar references</summary>
            <p>
              Requested destination <code>{entry.to || 'Missing'}</code>
            </p>
            {entry.issuer && (
              <p>
                Asset issuer <code>{entry.issuer}</code>
              </p>
            )}
            <p>
              Export hash <code>{entry.hash || 'Missing or invalid'}</code>
            </p>
            {[...candidates, ...alternate].map((p) => (
              <div className="retry-op" key={p.operation}>
                <b>
                  {p.to === entry.to ? 'Matching fields' : 'Different route'} · {formatAmount(p.amount)}{' '}
                  {p.code}
                </b>
                <p>
                  Operation <code>{p.operation}</code> · Ledger {p.ledger}
                </p>
                <p>
                  Destination <code>{p.to}</code>
                </p>
                <p>
                  Transaction <code>{p.hash}</code>
                </p>
                <a
                  className="outside"
                  href={'https://stellar.expert/explorer/testnet/tx/' + p.hash}
                  target="_blank"
                  rel="noreferrer"
                >
                  Inspect transaction ↗
                </a>
              </div>
            ))}
          </details>
        </section>
      </div>
      <p>
        Record 1 is the header. A payment can flag several records. This check never assigns money to a
        ticket or clears a retry. The masked file omits IDs, addresses and amounts.
      </p>
    </div>
  )
}

export default function Retry() {
  const [demo] = useState(retryExample)
  const [sample, toggle] = useState(true)
  const [rows, assign] = useState<RetryEntry[]>(demo.entries)
  const [sender, setSender] = useState(demo.sender)
  const [result, show] = useState<Report | undefined>(() => ({
    source: 'Testnet replay',
    findings: reviewRetries(demo.entries, demo.sender, demo.data),
  }))
  const [busy, setBusy] = useState('')
  const [error, notify] = useState('')
  const task = useRef<AbortController | null>(null)
  useEffect(() => () => task.current?.abort(), [])
  function clear() {
    task.current?.abort()
    show(undefined)
    notify('')
    setBusy('')
  }
  function start(example: boolean) {
    clear()
    toggle(example)
    setSender(example ? demo.sender : '')
    assign(example ? demo.entries : [])
    if (example)
      show({ source: 'Testnet replay', findings: reviewRetries(demo.entries, demo.sender, demo.data) })
  }
  async function open(file: File) {
    clear()
    assign([])
    const ctrl = (task.current = new AbortController())
    setBusy('Reading file on device…')
    try {
      if (file.size > maxExport) throw Error('Use a file up to 256 KiB.')
      const raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      if (!ctrl.signal.aborted) assign(retryRows(raw))
    } catch (e) {
      if (!ctrl.signal.aborted)
        notify(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Use UTF-8 CSV.')
    } finally {
      if (!ctrl.signal.aborted) setBusy('')
    }
  }
  const refs = retryReferences(rows)
  async function lookup() {
    clear()
    const ctrl = (task.current = new AbortController())
    setBusy('Comparing Horizon with Stellar RPC…')
    try {
      const { data, verified, skipped } = await readExport(refs, ctrl.signal, true)
      if (!verified) throw Error()
      const findings = reviewRetries(rows, sender, data, skipped)
      if (!ctrl.signal.aborted) show({ source: 'Horizon + RPC Testnet', findings })
    } catch {
      if (!ctrl.signal.aborted)
        notify(
          'Could not confirm the full reference set with both services. Results withheld. Check the export and Testnet history before taking action.',
        )
    } finally {
      if (!ctrl.signal.aborted) setBusy('')
    }
  }
  return (
    <div className="settlement pilot retry">
      <div className="batch-line">
        <a className="kicker" href="#/pilot">
          <ArrowLeft /> Merchant pilot
        </a>
        <a href="#/pilot" className="batch-link">
          Review completed payments <ArrowRight />
        </a>
      </div>
      <PayoutHeader busy={!!busy}>
        <h1>Before you retry a payout</h1>
        <p className="batch-deck">
          A failed status can hide a transfer. Compare open records with payments already on Stellar
          Testnet before sending anything again.
        </p>
      </PayoutHeader>
      {sample ? (
        <section className="batch-local">
          <div>
            <h3>Record 3 says failed. Did 1 XLM move?</h3>
            <p>
              Six fictional records share a history with three real Testnet payments. Compare record 3
              with the new instructions on record 5.
            </p>
          </div>
          <div className="batch-tools">
            <button onClick={() => downloadCSV(demo.csv, 'retry-example.csv')}>
              <Download />
              Sample CSV
            </button>
            <button className="primary" onClick={() => start(false)}>
              <FileSpreadsheet />
              Use your export
            </button>
          </div>
        </section>
      ) : (
        <section className="panel">
          <div className="batch-line">
            <h2>Payments history</h2>
            <button onClick={() => start(true)}>
              <RotateCcw />
              Return to sample
            </button>
          </div>
          <p>
            Use a sanitized SDP Payments CSV for one distribution account. Include prior payments and
            proposed retries together. Remove personal fields. Replace external payment IDs with
            consistent short codes or omit them.
          </p>
          <label>
            Distribution account at the time
            <input
              value={sender}
              onChange={(e) => {
                clear()
                setSender(e.target.value.trim())
              }}
              autoComplete="off"
              spellCheck={false}
              placeholder="G… public Testnet sender"
            />
          </label>
          {sender && !plainAccount(sender) && <p role="alert">Check the public G address.</p>}
          <div className="batch-tools">
            <label className="import">
              <FileSpreadsheet />
              Choose history CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void open(file)
                }}
              />
            </label>
            <button onClick={() => start(false)}>Clear history</button>
          </div>
          <p>
            Up to 100 rows and 12 transaction hashes. Include ID, Amount, StellarTransactionID, Status,
            Asset.Code, Asset.Issuer and ReceiverWallet.Address. ExternalPaymentID is optional.
          </p>
        </section>
      )}
      <div className="batch-control">
        <div>
          <b>
            {rows.length} records · {refs.length} distinct{' '}
            {refs.length === 1 ? 'transaction' : 'transactions'}
          </b>
          <p>
            A live check sends public hashes across all valid statuses to Horizon and Stellar RPC. No CSV
            upload or wallet access.
          </p>
        </div>
        {busy ? (
          <button onClick={clear}>Cancel</button>
        ) : (
          <button disabled={!refs.length || !plainAccount(sender)} onClick={lookup}>
            <RefreshCw />
            Check on Testnet
          </button>
        )}
      </div>
      {busy && <p role="status">{busy}</p>}
      {error && <p role="alert">{error}</p>}
      {!!rows.length && !refs.length && (
        <p role="alert">No usable transaction hash. Include original payments in the export.</p>
      )}
      {result && <Queue key={result.source} {...result} />}
      <details className="panel pilot-audit">
        <summary>Evidence and limits</summary>
        {sample && (
          <p>
            Sample distribution account <code>{demo.sender}</code>
          </p>
        )}
        <p>
          Only classic payments from the specified account in the supplied transactions are compared. A
          missing or expired transaction can prevent a live check. A route change requires a shared code,
          equal amount and asset, and the same underlying wallet. Verify account ownership, timing and
          allocations with the operator.
        </p>
        <p>
          Contact fields and business IDs stay out of the results. Clear the file or leave this page to
          discard the comparison.
        </p>
      </details>
    </div>
  )
}
