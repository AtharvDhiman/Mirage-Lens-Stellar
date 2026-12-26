import { useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Copy,
  Download,
  FileText,
  ShieldCheck,
  Printer,
  RotateCcw,
  CircleAlert,
} from 'lucide-react'
import { formatAmount as fmt, XLM, CONTRACT } from './chain'
import { explorer, type Bundle, type Decision, type Report } from './verify'
import { short, pack, download } from './pack'
export const utc = (s: string) => new Date(s).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
export const Link = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="outside" href={href} target="_blank" rel="noreferrer">
    {children} <ArrowUpRight size={15} />
  </a>
)
function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [status, set] = useState('')
  return (
    <button
      className="copy"
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          set('Copied')
        } catch {
          set('Select text to copy')
        }
        setTimeout(() => set(''), 2000)
      }}
    >
      <Copy size={15} />
      {status || label}
    </button>
  )
}
export function Ref({ name, id }: { name: string; id: string }) {
  return (
    <div className="ref">
      <span>{name}</span>
      <code>{id}</code>
      <CopyButton label={'Copy ' + name} text={id} />
    </div>
  )
}
export const titles: Record<string, string> = {
  Purchase: 'Original purchase',
  Approved: 'Refund approved',
  Included: 'Refund installment',
  'Wrong wallet': 'Transfer to another wallet',
  Duplicate: 'Repeated receipt',
  Pending: 'Refund initiated',
  Claim: 'Screenshot claims 40 XLM',
}
export function Detail({
  row,
  amount,
  unit,
  order,
  archived,
}: {
  row: Decision
  amount: string
  unit: string
  order: Report['order']
  archived: boolean
}) {
  const p = row.proof,
    ok = ['Included', 'Purchase', 'Approved'].includes(row.status)
  return (
    <aside tabIndex={-1} id="detail" className="panel proof" aria-live="polite">
      <div className="sectionhead">
        <div className="kicker">
          {ok ? <ShieldCheck /> : <CircleAlert />} {ok ? 'EVIDENCE DETAIL' : 'EXCLUDED EVIDENCE'}
        </div>
        <span className={ok ? 'positive' : 'warning'}>{row.status}</span>
      </div>
      <h2>
        {ok
          ? row.status === 'Included'
            ? amount + ' ' + unit + ' returned'
            : titles[row.status]
          : 'Why was this excluded?'}
      </h2>
      <p>{row.reason}</p>
      {p ? (
        <>
          <dl>
            <dt>Source</dt>
            <dd>
              {archived ? 'Archived' : 'Live'} · Ledger {p.ledger}
            </dd>
            <dt>Operation / event</dt>
            <dd>
              {p.op} / {p.event}
            </dd>
            <dt>Token movement</dt>
            <dd>
              {p.transfer === undefined ? 'None' : 'Event ' + p.transfer + ' · ' + amount + ' ' + unit}
            </dd>
            <dt>From</dt>
            <dd>{short(p.from)}</dd>
            <dt>To</dt>
            <dd>{short(p.to)}</dd>
            {!ok && (
              <>
                <dt>Expected buyer</dt>
                <dd>{short(order.buyer)}</dd>
              </>
            )}
          </dl>
          <details>
            <summary>Full transaction details</summary>
            <Ref name="Transaction" id={p.hash} />
            <Ref name="From" id={p.from} />
            <Ref name="To" id={p.to} />
            {p.kind === 'refund' && <Ref name="Installment" id={p.part} />}
            {p.transfer !== undefined && (
              <p>
                Balance changes in this operation · sender −{amount} {unit}, recipient +{amount} {unit}.
              </p>
            )}
            <p>Network fee {fmt(p.fee)} XLM excluded. Indexes start at 0.</p>
          </details>
          <Link href={explorer(p.hash)}>View transaction on Stellar Expert</Link>
        </>
      ) : (
        <div className="claim">
          <FileText />
          Synthetic receipt · {amount} {unit} <br />
          No matching installment
        </div>
      )}
    </aside>
  )
}
export function ReportPanel({ report, at, archive }: { report: Report; at: string; archive?: Bundle }) {
  const data = pack(report, utc(at), archive ? 'Archived replay' : 'Testnet lookup')
  return (
    <section tabIndex={-1} className="panel report" id="report">
      <div className="kicker">
        <FileText /> SUPPORT REPORT
      </div>
      <h2>Dispute pack</h2>
      <p>{data.message}</p>
      <small>When saving a PDF, turn off browser headers and footers to omit the page URL.</small>
      <div className="actions">
        <CopyButton label="Copy support message" text={data.message} />
        <button onClick={() => window.print()}>
          <Printer />
          Print / PDF
        </button>
        <button onClick={() => download(data, 'masked-refund.json')}>
          <Download />
          Masked JSON
        </button>
      </div>
      <details>
        <summary>Share full public proof</summary>
        <p>
          Contains full public addresses, order IDs and transaction references. Anyone can link this
          activity. Images and OCR text stay private.
        </p>
        <button
          onClick={() =>
            download(
              archive ?? {
                version: 1,
                contract: CONTRACT,
                order: report.order.id,
                hashes: report.rows.map((r) => r.proof?.hash),
              },
              'public-proof.json',
            )
          }
        >
          {archive
            ? report.order.asset === XLM
              ? 'Export both replay cases'
              : 'Export USDC replay'
            : 'Export live references'}
        </button>
      </details>
      <a
        className="reset"
        href="#/demo/partial"
        onClick={(e) => {
          if (location.hash === '#/demo/partial') {
            e.preventDefault()
            location.reload()
          }
        }}
      >
        <RotateCcw />
        Reset investigation
      </a>
    </section>
  )
}
