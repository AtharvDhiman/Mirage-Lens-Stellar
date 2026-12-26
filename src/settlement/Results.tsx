import { useState } from 'react'
import { ChevronRight, Download, ShieldCheck, TriangleAlert } from 'lucide-react'
import { formatAmount as fmt } from '../chain'
import { short } from '../pack'
import { masked, type Decision, type Source } from './review'
import { downloadCSV } from './save'

function Evidence({ row }: { row: Decision }) {
  const { ticket, state, difference, findings } = row
  const ok = state === 'Amount matched'
  return (
    <section id="ticket-evidence" tabIndex={-1} className="panel ticket-proof" aria-live="polite">
      <div className="kicker">
        Ticket line {row.line} · {ticket.ticket}
      </div>
      <h2>{state}</h2>
      <p>{row.action}</p>
      <dl className="ticket-figures">
        <dt>Expected</dt>
        <dd>
          {fmt(ticket.expected)} {ticket.code}
        </dd>
        <dt>Accepted evidence</dt>
        <dd>
          {fmt(row.counted)} {ticket.code}
        </dd>
        <dt>{difference !== null && difference < 0n ? 'Above target' : 'Unaccounted for'}</dt>
        <dd className={ok ? 'batch-ok' : 'batch-warn'}>
          {difference === null
            ? 'Unknown'
            : fmt(difference < 0n ? -difference : difference) + ' ' + ticket.code}
        </dd>
      </dl>
      <details>
        <summary>Expected accounts &amp; asset</summary>
        <p>
          Sender <code>{ticket.from}</code>
        </p>
        <p>
          Recipient <code>{ticket.to}</code>
        </p>
        <p>
          {ticket.issuer ? 'Issuer' : 'Native XLM'} <code>{ticket.issuer}</code>
        </p>
      </details>
      {findings.map(({ link, payment, problem, related }, i) => (
        <div className="ticket-op" key={i}>
          <div className="batch-line">
            <b className={problem ? 'batch-warn' : 'batch-ok'}>{problem ?? 'Included'}</b>
            <strong>{payment ? fmt(payment.amount) + ' ' + payment.code : 'Unverified'}</strong>
          </div>
          <p>
            Operation <code>{link.operation}</code>
          </p>
          {related.length > 0 && (
            <p>
              Also claimed on ticket CSV {related.length === 1 ? 'line' : 'lines'} {related.join(', ')}.
              All uses are excluded.
            </p>
          )}
          {payment && (
            <p>
              To {short(payment.to)} · Ledger {payment.ledger}
            </p>
          )}
          <details>
            <summary>Compare full reference</summary>
            <p>
              Submitted transaction <code>{link.hash}</code>
            </p>
            {payment && (
              <>
                <p>
                  Sender <code>{payment.from}</code>
                </p>
                <p>
                  Recipient <code>{payment.to}</code>
                </p>
                {payment.issuer && (
                  <p>
                    Issuer <code>{payment.issuer}</code>
                  </p>
                )}
                <a
                  className="outside"
                  href={'https://stellar.expert/explorer/testnet/tx/' + payment.hash}
                  rel="noreferrer"
                  target="_blank"
                >
                  Open Stellar Expert ↗
                </a>
              </>
            )}
          </details>
        </div>
      ))}
    </section>
  )
}

export default function Results({ rows, source }: { rows: Decision[]; source: Source }) {
  const issues = rows.filter((r) => r.state !== 'Amount matched')
  const [focus, setFocus] = useState(issues[0] ?? rows[0])
  const [only, setOnly] = useState(false)
  const verified = new Set(
    rows.flatMap((r) => r.findings.flatMap((f) => (f.payment ? [f.payment.operation] : []))),
  ).size
  const requested = new Set(rows.flatMap((r) => r.findings.map((f) => f.link.operation))).size
  return (
    <>
      <section className="batch-summary" aria-label="Review totals">
        <div>
          <span>Tickets</span>
          <strong>{rows.length}</strong>
        </div>
        <div>
          <span>Matched</span>
          <strong className="batch-ok">{rows.length - issues.length}</strong>
        </div>
        <div>
          <span>Review</span>
          <strong className="batch-warn">{issues.length}</strong>
        </div>
        <div>
          <span>Operations verified</span>
          <strong>
            {verified} / {requested}
          </strong>
        </div>
      </section>
      {verified < requested && (
        <p role="alert">
          Some operations could not be verified. A missing or unsupported result cannot establish that a
          payment failed.
        </p>
      )}
      <div className="batch-line">
        <h2>Ticket review</h2>
        <div className="batch-tools">
          {issues.length > 0 && issues.length !== rows.length && (
            <button
              aria-pressed={only}
              onClick={() => {
                setOnly(!only)
                if (!only && !issues.includes(focus)) setFocus(issues[0])
              }}
            >
              {only ? 'All tickets' : 'Exceptions only'}
            </button>
          )}
          <button onClick={() => downloadCSV(masked(rows, source), 'masked-ticket-review.csv')}>
            <Download />
            Masked results
          </button>
        </div>
      </div>
      <p className="batch-hint">
        Export uses CSV line numbers and asset groups. Amounts remain visible. Review before sharing.
      </p>
      <div className="ticket-grid">
        <div className="ticket-list" aria-label="Choose a ticket" role="group">
          {(only ? issues : rows).map((row) => {
            const ok = row.state === 'Amount matched'
            const Icon = ok ? ShieldCheck : TriangleAlert
            return (
              <button
                key={row.line}
                aria-pressed={row === focus}
                onClick={() => {
                  setFocus(row)
                  if (matchMedia('(max-width: 780px)').matches)
                    document.getElementById('ticket-evidence')?.focus()
                }}
              >
                <Icon className={ok ? 'batch-ok' : 'batch-warn'} />
                <span>
                  <strong>{row.ticket.ticket}</strong>
                  <small>{row.state}</small>
                </span>
                <span>
                  {fmt(row.ticket.expected)} {row.ticket.code}
                  <small>Expected</small>
                </span>
                <ChevronRight />
              </button>
            )
          })}
        </div>
        <Evidence key={focus.line} row={focus} />
      </div>
      <p className="batch-hint">
        The ticket file defines expectations. Matching a payment cannot prove its purpose, ownership or
        entitlement. Check your original records and other batches before acting. No ticket closes
        automatically.
      </p>
    </>
  )
}
