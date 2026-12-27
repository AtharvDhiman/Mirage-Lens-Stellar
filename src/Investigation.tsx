import { useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Clock3,
  Download,
  FileText,
  RefreshCw,
  ArrowDownLeft,
  ArrowUpRight as Purchase,
  ImageUp,
  TriangleAlert,
  Maximize2,
  ScanEye,
  FileSearch,
  ChartNoAxesColumn,
  Scan as FocusFrame,
  CircleCheck,
  Layers2,
  X,
  Ban,
} from 'lucide-react'
import { CONTRACT, XLM, ISSUER, formatAmount as fmt } from './chain'
import type { Decision, Report, Bundle } from './verify'
import { short } from './pack'
import { Detail, Ref, titles, utc } from './Evidence'
import TracePanel from './TracePanel'

function Sample() {
  const viewer = useRef<HTMLDialogElement>(null)
  const open = () => viewer.current?.showModal()
  const description = 'Fictional Clay & Pine receipt claiming 40 XLM refunded for a 100 XLM purchase'
  return (
    <div className="source">
      <div className="sectionhead">
        <div className="kicker">
          <ScanEye />
          Fictional example
        </div>
        <a href="./receipt.png" download>
          Save image <Download />
        </a>
      </div>
      <button className="matte" onClick={open} aria-label="Open example receipt">
        <img alt={description} src="./receipt.png" width="1220" height="1000" />
      </button>
      <div className="sectionhead">
        <button className="flat" onClick={open}>
          <Maximize2 />
          Enlarge
        </button>
        <button className="flat" onClick={() => document.getElementById('claim')?.focus()}>
          <FocusFrame />
          Compare claim
        </button>
      </div>
      <dialog ref={viewer} aria-label="Example receipt">
        <div className="sectionhead">
          <span>Fictional example</span>
          <button onClick={() => viewer.current?.close()}>
            <X />
            Close
          </button>
        </div>
        <small className="pan-hint">Scroll across the receipt to inspect the fine print.</small>
        <div
          className="receipt-viewport"
          tabIndex={0}
          role="region"
          aria-label="Receipt image, scroll to inspect details"
        >
          <img alt={description} src="./receipt.png" />
        </div>
      </dialog>
    </div>
  )
}
function LedgerSlip({ report: r, unit, archived }: { report: Report; unit: string; archived: boolean }) {
  const o = r.order
  return (
    <div className="source">
      <div className="sectionhead">
        <div className="kicker">
          <ScanEye />
          Order record
        </div>
        <span>{archived ? 'Replay' : 'Testnet lookup'}</span>
      </div>
      <div className="matte">
        <div className="paper">
          <div className="sectionhead">
            Stellar Testnet <span>{short(o.id)}</span>
          </div>
          <h2>Refund history</h2>
          <div>
            Purchase{' '}
            <b>
              {fmt(o.amount)} {unit}
            </b>
          </div>
          <div>
            Approved{' '}
            <b>
              {fmt(o.approved)} {unit}
            </b>
          </div>
          {r.rows
            .filter((d) => d.status === 'Included' && d.proof)
            .map((d, i) => (
              <div key={i}>
                Payout {i + 1}
                <b>
                  {fmt(d.proof!.amount)} {unit}
                </b>
              </div>
            ))}
          <div>
            Returned <b>{r.returned === null ? 'Needs review' : fmt(r.returned) + ' ' + unit}</b>
          </div>
        </div>
      </div>
    </div>
  )
}
export default function Investigation({
  report: r,
  at,
  ledger,
  step,
  simulations = [],
  check,
  busy,
  error,
  openScan,
}: {
  report: Report
  at: string
  ledger: number
  step?: number
  simulations?: Bundle['simulations']
  check: () => void
  busy: boolean
  error: string
  openScan: () => void
}) {
  const o = r.order,
    unit = o.asset === XLM ? 'XLM' : 'USDC',
    archived = step !== undefined
  const rows: Decision[] = [...r.rows]
  if (step === 0)
    rows.push(
      {
        status: 'Pending',
        reason: 'A separate synthetic example says initiated. No second payout is recorded.',
      },
      {
        status: 'Claim',
        reason:
          'Synthetic screenshot claims 40 XLM. The checked installments total ' +
          fmt(r.checked) +
          ' XLM. Editing this claim cannot move funds.',
      },
    )
  const [selected, setSelected] = useState(
    Math.max(
      0,
      rows.findIndex((x) => x.status === 'Included'),
    ),
  )
  const row = rows[selected] ?? rows[0]
  const value = (d: Decision) => (d.proof ? fmt(d.proof.amount) : d.status === 'Claim' ? '40' : '15')
  const resolved = r.remaining === 0n
  const status =
    r.remaining === null
      ? o.approved === 0n && !r.errors.length
        ? 'Awaiting approval'
        : 'Needs review'
      : resolved
        ? r.returned === o.amount
          ? 'Fully refunded'
          : 'Approved refund paid'
        : fmt(r.remaining) + ' ' + unit + ' still outstanding'
  const jump = (id: string) => document.getElementById(id)?.focus()
  const Verdict = resolved ? CircleCheck : TriangleAlert
  return (
    <>
      <div className="casebar">
        {archived && (
          <div className="toggle">
            <a href="#/demo/partial" aria-current={step === 0}>
              Partial case
            </a>
            <a href="#/demo/approved" aria-current={step === 1 && unit === 'XLM'}>
              Approval only
            </a>
            <a href="#/demo/complete" aria-current={step >= 2 && unit === 'XLM'}>
              Completed case
            </a>
            <a href="#/demo/usdc" aria-current={unit === 'USDC'}>
              USDC
            </a>
          </div>
        )}
        <div className="shortcuts">
          {step === 0 ? (
            <a href="#/demo/complete">
              <ArrowRight />
              Try the completed case
            </a>
          ) : (
            <a href="#/demo/partial">
              <ArrowRight />
              Partial replay
            </a>
          )}
          {archived && (
            <a className="action" href="#/settlement">
              <Layers2 aria-hidden="true" /> Check payouts
            </a>
          )}
          <button className="upload" onClick={openScan}>
            <ImageUp /> Scan receipt
          </button>
        </div>
      </div>
      {archived && step > 0 && (
        <section className="steps">
          <strong>{unit === 'USDC' ? 'Circle Testnet USDC' : 'Completed order history'}</strong>
          {['Approval', 'First payout', 'Final payout'].map((s, i) => (
            <a
              key={s}
              aria-current={step === i + 1}
              href={
                '#/demo/' +
                (unit === 'USDC'
                  ? ['usdc-approved', 'usdc-interim', 'usdc']
                  : ['approved', 'interim', 'complete'])[i]
              }
            >
              {i + 1}. {s}
            </a>
          ))}
        </section>
      )}
      <div className="context">
        <span className="stamp">
          <Clock3 />
          {archived ? 'Replay' : 'Testnet lookup'} · {utc(at)}
        </span>
        <div className="jumps">
          <button className="flat" onClick={() => jump('evidence')}>
            <ChartNoAxesColumn />
            Evidence timeline
          </button>
          <button className="pill" onClick={() => jump('report')}>
            <FileText />
            Dispute pack
          </button>
        </div>
      </div>
      <button className="mobile-result" onClick={() => jump('review')}>
        <span>{archived ? 'Testnet replay' : 'Order only'}</span>
        <strong>{status}</strong>
        <ChevronRight />
      </button>
      <section className="summary">
        {step === 0 ? <Sample /> : <LedgerSlip report={r} unit={unit} archived={archived} />}
        <div className="lead" id="review" tabIndex={-1}>
          <div className="sectionhead">
            <div className="kicker">
              <FileSearch />
              {archived ? 'Testnet · Replay' : 'Testnet · Lookup'}
            </div>
            <button
              className="order-link"
              onClick={() => {
                const details = document.querySelector<HTMLDetailsElement>('#parties')
                if (details) {
                  details.open = true
                  details.querySelector('summary')?.focus()
                }
              }}
            >
              Order · {short(o.id)} <ChevronRight />
            </button>
          </div>
          <div className={resolved ? 'verdict resolved' : 'verdict'}>
            <h2>
              <Verdict />
              {status}
            </h2>
            <p>
              <strong>
                Original purchase · {fmt(o.amount)} {unit}
              </strong>
            </p>
            <p>
              {r.returned === null ? (
                'A complete payout history could not be confirmed.'
              ) : (
                <>
                  The merchant approved {fmt(o.approved)} {unit}. The buyer received {fmt(r.returned)}{' '}
                  {unit} through this order.{step === 0 && ' The receipt says 40 XLM was returned.'}
                  {resolved && o.approved < o.amount && (
                    <>
                      {' '}
                      Net purchase cost before fees · {fmt(o.amount - o.approved)} {unit}.
                    </>
                  )}
                </>
              )}
            </p>
          </div>
          <div className="actions">
            <button className="primary" disabled={busy} onClick={check}>
              <RefreshCw />
              {busy ? 'Checking Testnet…' : archived ? 'Check on Testnet' : 'Recheck on Testnet'}
            </button>
            <button className="flat" onClick={() => jump('detail')}>
              <ScanEye />
              Inspect evidence
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="ledger">
            <h3>Review the figures</h3>
            <p>
              {archived ? 'Archived Testnet evidence' : 'Stellar Testnet'} · Ledger{' '}
              {ledger.toLocaleString('en-US')}
            </p>
            {['Approved', 'Returned', 'Remaining'].map((label, i) => {
              const n = [o.approved, r.returned, r.remaining][i]
              return (
                <div className={'amount a' + i} key={label}>
                  <span>
                    <FocusFrame />
                    {label}
                  </span>
                  <b>{n === null ? '—' : fmt(n)}</b>
                  <span>{unit}</span>
                </div>
              )
            })}
            {r.remaining !== null && o.approved > 0n && (
              <div className="track">
                <div style={{ width: String(Number((r.checked * 10000n) / o.approved) / 100) + '%' }} />
              </div>
            )}
          </div>
        </div>
      </section>
      {r.errors.length > 0 && (
        <div role="alert">
          Contract reports {fmt(o.paid)} {unit} paid.{' '}
          {r.checked > 0n ? (
            <>
              Independently checked payouts total {fmt(r.checked)} {unit}.
            </>
          ) : (
            'No independently checked payouts.'
          )}{' '}
          {r.errors.join(' · ')}. Missing history does not mean a payment failed.
        </div>
      )}
      <h2 id="evidence" tabIndex={-1}>
        Evidence timeline
      </h2>
      <div className="split">
        <div className="timeline panel">
          {rows.map((d, i) => {
            const exclude = !['Approved', 'Purchase', 'Included'].includes(d.status)
            const Icon = exclude
              ? d.status === 'Pending'
                ? Clock3
                : Ban
              : d.status === 'Included'
                ? ArrowDownLeft
                : d.status === 'Purchase'
                  ? Purchase
                  : Check
            return (
              <button
                key={i}
                className={'row ' + (exclude ? 'excluded ' : '') + (selected === i ? 'selected' : '')}
                aria-pressed={selected === i}
                onClick={() => {
                  setSelected(i)
                  if (matchMedia('(max-width: 859px)').matches) {
                    const detail = document.getElementById('detail')
                    detail?.focus({ preventScroll: true })
                    detail?.scrollIntoView()
                  }
                }}
              >
                <span className="disc">
                  <Icon />
                </span>
                <span className="description">
                  <strong>{titles[d.status] ?? d.status}</strong>
                  <small>
                    {exclude
                      ? 'Excluded · ' + d.status
                      : d.status === 'Included'
                        ? 'Included · Matching transfer'
                        : d.status === 'Purchase'
                          ? 'Payment to merchant'
                          : 'Promise only · No transfer'}
                  </small>
                </span>
                <b>
                  {value(d)} <small>{unit}</small>
                </b>
                <ChevronRight />
              </button>
            )
          })}
          {!rows.length && <p>No independently checked receipts available.</p>}
        </div>
        {row && <Detail row={row} amount={value(row)} unit={unit} order={o} archived={archived} />}
      </div>
      <TracePanel
        report={r}
        inspect={(index) => {
          setSelected(index)
          const detail = document.getElementById('detail')
          detail?.focus({ preventScroll: true })
          detail?.scrollIntoView({ block: 'center' })
        }}
      />
      <details id="parties" className="panel more">
        <summary>Order, parties &amp; asset details</summary>
        <Ref name="Order" id={o.id} />
        <Ref name="Buyer" id={o.buyer} />
        <Ref name="Merchant" id={o.merchant} />
        <Ref name="Contract" id={CONTRACT} />
        <Ref name="Asset contract" id={o.asset} />
        {o.asset !== XLM && <Ref name="Circle issuer" id={ISSUER} />}
        <p>Approval does not reserve funds. Only payments through this contract are checked.</p>
      </details>
      {step === 0 && (
        <>
          <section className="panel difference" tabIndex={-1} id="claim">
            <div>
              <div className="kicker">
                <Layers2 /> CLAIM COMPARISON
              </div>
              <h2>Screenshot says 40 XLM</h2>
              <p>
                Only {fmt(r.checked)} XLM reached the buyer through this order. The synthetic claim
                differs by {fmt(o.approved - r.checked)} XLM.
              </p>
            </div>
            <a className="action" href="./receipt.png" download>
              <Download />
              Sample receipt
            </a>
          </section>
          <details className="panel more">
            <summary>What happens on a retry or overpayment?</summary>
            {simulations.map((s) => (
              <p key={s.code}>
                <strong>
                  {s.type} · Contract error #{s.code}
                </strong>{' '}
                — Testnet simulation at ledger {s.ledger}.{' '}
                {s.code === 8
                  ? 'Repeated the 25 XLM installment ID.'
                  : 'Tried 16 XLM with only 15 remaining.'}{' '}
                Read-back at {s.observed} stayed {fmt(BigInt(s.paid))} XLM. No rejected call was
                submitted.
              </p>
            ))}
          </details>
        </>
      )}
    </>
  )
}
