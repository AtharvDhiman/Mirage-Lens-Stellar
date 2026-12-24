import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  ChevronLeft,
  Clock3,
  Copy,
  Download,
  FileText,
  ScanLine,
  RefreshCw,
  Search,
  ArrowDownLeft,
  ArrowUpRight as Purchase,
  ShieldCheck,
  BookOpen,
  Layers2,
  Printer,
  Activity,
  RotateCcw,
  X,
  CircleAlert,
  Ban,
} from 'lucide-react'
import '@fontsource-variable/manrope/wght.css'
import '@fontsource-variable/ibm-plex-sans/wght.css'
import { CONTRACT, DEMO, XLM, ISSUER, formatAmount as fmt, validParty, isId } from './chain'
import {
  byHash,
  contractLink,
  explorer,
  live,
  replay,
  validateBundle,
  type Decision,
  type Report,
} from './verify'
import { download, short, pack } from './pack'
import raw from '../evidence/testnet/bundle.json'
import './style.css'

const Scan = lazy(() => import('./scan/Scan')),
  Desk = lazy(() => import('./wallet/Desk'))
const bundle = validateBundle(JSON.stringify(raw))
const reports = bundle.cases.map((_, i) => replay(bundle, i))
const to = (route: string) => {
  location.hash = '/' + route
}
const utc = (s: string) => new Date(s).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
const Link = ({ href, children }: { href: string; children: ReactNode }) => (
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
function Ref({ name, id }: { name: string; id: string }) {
  return (
    <div className="ref">
      <span>{name}</span>
      <code>{id}</code>
      <CopyButton label={'Copy ' + name} text={id} />
    </div>
  )
}
function App() {
  const [route, setRoute] = useState(location.hash)
  useEffect(() => {
    const change = () => {
      setRoute(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const [, page, arg] = route.split('/')
  const active = ['customer', 'merchant', 'verify', 'scan'].includes(page) ? page : 'demo'
  return (
    <>
      <header className="site">
        <div className="frame bar">
          <a href="#/demo/partial" className="brand">
            <img src="./lens.svg" alt="" />
            Mirage Lens <small>Stellar Edition</small>
          </a>
          <nav aria-label="Workspace">
            {[
              ['demo', 'Replay'],
              ['verify', 'Verify on Testnet'],
              ['customer', 'Create an order'],
              ['merchant', 'Merchant'],
            ].map(([key, label]) => (
              <a key={key} aria-current={key === active ? 'page' : undefined} href={'#/' + key}>
                {label}
              </a>
            ))}
          </nav>
          <span className="net">
            <i />
            Stellar Testnet
          </span>
        </div>
      </header>
      <main className="frame" key={route}>
        <Suspense fallback={<p role="status">Opening tools…</p>}>
          {active === 'customer' || active === 'merchant' ? (
            <Desk
              mode={active}
              orderId={arg}
              examples={[reports[0].order, reports[3].order]}
              onOpen={(id) => to('verify/' + id)}
            />
          ) : active === 'verify' ? (
            <Lookup initial={arg} />
          ) : active === 'scan' ? (
            <>
              <h1>Scan a receipt</h1>
              <Scan asset="XLM" returned="25" orderId={DEMO} buyer={reports[0].order.buyer} />
            </>
          ) : (
            <Demo arg={arg} />
          )}
        </Suspense>
      </main>
      <footer className="frame foot">
        <span>Testnet only · No real funds</span>
        <Link href={contractLink}>Contract on Stellar Expert</Link>
        <Link href="https://github.com/AtharvDhiman/Mirage-Lens-Stellar">
          Source &amp; verification guide
        </Link>
      </footer>
    </>
  )
}
function Demo({ arg }: { arg?: string }) {
  const step = arg === 'complete' ? 3 : arg === 'approved' ? 1 : arg === 'interim' ? 2 : 0
  const c = bundle.cases[step]
  return (
    <>
      <div className="casebar">
        <div className="toggle">
          <a href="#/demo/partial" aria-current={step === 0}>
            Partial case
          </a>
          <a href="#/demo/complete" aria-current={step > 0}>
            Completed case
          </a>
        </div>
        <span className="stamp">
          <Clock3 size={15} />
          Replay · order state {utc(c.at)}
        </span>
        <a className="mine" href="#/verify">
          <Search size={17} />
          Check my refund
        </a>
      </div>
      {step > 0 && (
        <section className="steps">
          <strong>Completed order history</strong>
          {['Approval', 'First payout', 'Final payout'].map((s, i) => (
            <a
              key={s}
              aria-current={step === i + 1}
              href={'#/demo/' + ['approved', 'interim', 'complete'][i]}
            >
              {i + 1}. {s}
            </a>
          ))}
        </section>
      )}
      <Case report={reports[step]} at={c.at} ledger={c.state.latestLedger} step={step} />
    </>
  )
}
type Live = Awaited<ReturnType<typeof live>>
function Lookup({ initial }: { initial?: string }) {
  const [ref, setRef] = useState(initial && isId(initial) ? initial : ''),
    [kind, setKind] = useState('Order ID'),
    [account, setAccount] = useState(''),
    [anchor, setAnchor] = useState(false)
  const [result, setResult] = useState<Live>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [imported, setImported] = useState(false)
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  function clear() {
    job.current?.abort()
    setBusy(false)
    setError('')
    setResult(undefined)
    setImported(false)
  }
  async function lookup(input: string, hash = false) {
    clear()
    const controller = new AbortController()
    job.current = controller
    setBusy(true)
    try {
      let id = input.trim()
      if (id.includes('#/verify/')) {
        const url = new URL(id, location.href)
        if (url.origin !== location.origin || url.pathname !== location.pathname || url.search)
          throw Error('Use a receipt link from this app.')
        id = url.hash.slice('#/verify/'.length)
        hash = false
      }
      if (!isId(id)) throw Error('Enter a 64-character lowercase hexadecimal reference.')
      const refs: string[] = []
      if (hash) {
        const p = await byHash(id, controller.signal)
        refs.push(id)
        if (!p.id)
          throw Error(
            'Unlinked transfer · ' +
              fmt(p.amount) +
              ' to ' +
              p.to +
              '. No Mirage Lens order invocation.',
          )
        id = p.id
      }
      const r = await live(id, refs, controller.signal)
      if (!controller.signal.aborted) setResult(r)
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Testnet unavailable')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  return (
    <>
      <section className="panel lookup">
        <div className="kicker">
          <Activity /> PUBLIC LOOKUP
        </div>
        <h1>Check my refund</h1>
        <p>
          Only payments routed through this Testnet contract can be linked. A lookup sends the reviewed
          public reference to Stellar RPC. Images stay here.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void lookup(ref, kind === 'Transaction hash')
          }}
        >
          <div className="line">
            <select
              aria-label="Reference type"
              value={kind}
              onChange={(e) => {
                clear()
                setKind(e.target.value)
              }}
            >
              <option>Order ID</option>
              <option>Transaction hash</option>
            </select>
            <input
              aria-label="Public reference"
              placeholder="Order ID, receipt link or transaction hash"
              value={ref}
              onChange={(e) => {
                clear()
                setRef(e.target.value)
                setAnchor(false)
              }}
            />
            <button className="primary" disabled={busy}>
              Check on Testnet <ArrowRight />
            </button>
          </div>
          <details>
            <summary>Confirm the recipient against my purchase receipt</summary>
            <input
              aria-label="Expected customer"
              placeholder="Original G account · stays local"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
            />
            <label>
              <input type="checkbox" checked={anchor} onChange={(e) => setAnchor(e.target.checked)} /> I
              checked the order ID against an independent purchase reference.
            </label>
          </details>
        </form>
        <div className="quick">
          {[0, 3].map((i) => (
            <button
              key={i}
              onClick={() => {
                const id = bundle.cases[i].id
                setRef(id)
                setAnchor(false)
                setKind('Order ID')
                void lookup(id)
              }}
            >
              Recheck {i ? 'completed' : 'partial'} case
            </button>
          ))}
          <label className="import">
            Import replay JSON
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                clear()
                const f = e.target.files?.[0]
                if (!f) return
                try {
                  if (f.size > 1500000) throw Error()
                  validateBundle(await f.text())
                  setImported(true)
                } catch {
                  setError('Invalid or altered proof bundle. No network lookup was made.')
                }
              }}
            />
          </label>
        </div>
        {busy && (
          <p role="status">
            Checking ledger entries and transaction events… <button onClick={clear}>Cancel</button>
          </p>
        )}
        {error && <p role="alert">{error} · Needs review. No refund conclusion.</p>}
        {result && (
          <strong role="status">
            {anchor && validParty(account) && account === result.report.order.buyer
              ? 'Recipient matches the confirmed purchase.'
              : account && account !== result.report.order.buyer
                ? 'Recipient mismatch. Do not attribute this payment to your wallet.'
                : 'Order evidence only · recipient ownership unconfirmed.'}
          </strong>
        )}
      </section>
      {result && <Case {...result} recheck={() => lookup(ref, kind === 'Transaction hash')} />}
      {imported && (
        <>
          <p>Published replay checksum matches. Recomputed from archived XDR.</p>
          <Demo />
        </>
      )}
      {!result && !imported && (
        <a className="action" href="#/scan">
          Scan a receipt against the partial replay <ScanLine />
        </a>
      )}
    </>
  )
}
const titles: Record<string, string> = {
  Purchase: 'Original purchase',
  Approved: 'Refund approved',
  Included: 'Refund installment',
  'Wrong wallet': 'Transfer to another wallet',
  Duplicate: 'Repeated receipt',
  Pending: 'Refund initiated',
  Claim: 'Screenshot claims full refund',
}
function Case({
  report: r,
  at,
  ledger,
  step,
  recheck,
}: {
  report: Report
  at: string
  ledger: number
  step?: number
  recheck?: () => void
}) {
  const [fresh, setFresh] = useState<Live>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [scan, setScan] = useState(false)
  const ctrl = useRef<AbortController | null>(null)
  useEffect(() => () => ctrl.current?.abort(), [])
  async function refresh() {
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    setError('')
    setBusy(true)
    try {
      const res = await live(r.order.id, [], c.signal)
      if (!c.signal.aborted) setFresh(res)
    } catch {
      if (!c.signal.aborted) setError('Testnet could not be checked. This replay is unchanged.')
    } finally {
      if (!c.signal.aborted) setBusy(false)
    }
  }
  if (fresh)
    return (
      <>
        <div className="livebar">
          <button
            onClick={() => {
              ctrl.current?.abort()
              setBusy(false)
              setFresh(undefined)
              setError('')
            }}
          >
            <ChevronLeft />
            Return to replay
          </button>
          <strong>{busy ? 'Rechecking Testnet…' : 'Testnet lookup · order only'}</strong>
          {error && <p role="alert">Recheck unavailable. Earlier observation shown.</p>}
        </div>
        <Case
          key={fresh.at}
          {...fresh}
          recheck={() => {
            void refresh()
          }}
        />
      </>
    )
  return (
    <>
      <Investigation
        report={r}
        at={at}
        ledger={ledger}
        step={step}
        check={recheck ?? refresh}
        busy={busy}
        error={error}
        toggleScan={() => setScan(!scan)}
      />
      {scan && (
        <section className="panel" id="scanner">
          <div className="sectionhead">
            <h2>Local receipt review</h2>
            <button onClick={() => setScan(false)}>
              <X />
              Clear & close
            </button>
          </div>
          <Suspense fallback={<p>Loading local tools…</p>}>
            <Scan
              asset={r.order.asset === XLM ? 'XLM' : 'USDC'}
              returned={r.returned === null ? null : fmt(r.returned)}
              orderId={r.order.id}
              buyer={r.order.buyer}
            />
          </Suspense>
        </section>
      )}
      <ReportPanel report={r} at={at} archived={step !== undefined} />
    </>
  )
}
function Investigation({
  report: r,
  at,
  ledger,
  step,
  check,
  busy,
  error,
  toggleScan,
}: {
  report: Report
  at: string
  ledger: number
  step?: number
  check: () => void
  busy: boolean
  error: string
  toggleScan: () => void
}) {
  const o = r.order,
    unit = o.asset === XLM ? 'XLM' : 'USDC',
    archived = step !== undefined
  const rows: Decision[] = [...r.rows]
  if (step === 0)
    rows.push(
      {
        status: 'Pending',
        reason: 'The synthetic receipt says initiated. No second payout is recorded.',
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
  return (
    <>
      <section className="summary">
        <div className="lead">
          <div className="kicker">
            <BookOpen /> {archived ? 'EXAMPLE ORDER' : 'TESTNET LOOKUP'} <span> / </span>
            {short(o.id)}
          </div>
          <h1>
            {r.remaining === null ? (
              o.approved === 0n && !r.errors.length ? (
                'Awaiting approval'
              ) : (
                'Needs review'
              )
            ) : resolved ? (
              'Fully refunded'
            ) : (
              <>
                <em>
                  {fmt(r.remaining)} {unit}
                </em>{' '}
                still outstanding
              </>
            )}
          </h1>
          <p>
            Original purchase{' '}
            <b>
              {fmt(o.amount)} {unit}
            </b>{' '}
            <span>·</span> {archived ? 'Archived Testnet evidence' : utc(at)} <span>·</span> Ledger{' '}
            {ledger.toLocaleString('en-US')}
          </p>
          <div className="actions">
            <button className="primary" disabled={busy} onClick={check}>
              <RefreshCw />
              {busy ? 'Checking Testnet…' : archived ? 'Check on Testnet' : 'Recheck on Testnet'}
            </button>
            {step === 0 ? (
              <a href="#/demo/complete">
                Try the completed case <ArrowRight />
              </a>
            ) : (
              <a href="#/demo/partial">
                Partial replay <ArrowRight />
              </a>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="slip">
          <div className="sliphead">
            Refund ledger <small>{unit}</small>
          </div>
          {['Approved', 'Returned', 'Remaining'].map((label, i) => {
            const n = [o.approved, r.returned, r.remaining][i]
            return (
              <div className={'amount a' + i} key={label}>
                <span>{label}</span>
                <b>{n === null ? '—' : fmt(n)}</b>
              </div>
            )
          })}
          {r.remaining !== null && (
            <div className="track">
              <div style={{ width: String(Number((r.checked * 10000n) / o.approved) / 100) + '%' }} />
            </div>
          )}
        </div>
      </section>
      {r.errors.length > 0 && (
        <div role="alert">
          Contract reports {fmt(o.paid)} {unit} paid. Receipts checked for {fmt(r.checked)} {unit}.{' '}
          {r.errors.join(' · ')}. Missing history does not mean a payment failed.
        </div>
      )}
      <div className="tools">
        <h2>Evidence timeline</h2>
        <div>
          <button
            onClick={() => {
              toggleScan()
              setTimeout(
                () => document.getElementById('scanner')?.scrollIntoView({ block: 'start' }),
                200,
              )
            }}
          >
            <ScanLine />
            Scan receipt
          </button>
          <a
            className="action"
            href="#report"
            onClick={(e) => {
              e.preventDefault()
              document.getElementById('report')?.scrollIntoView()
            }}
          >
            <FileText />
            Dispute pack
          </a>
        </div>
      </div>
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
                  if (matchMedia('(max-width: 800px)').matches)
                    document.getElementById('detail')?.scrollIntoView()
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
      <details className="panel more">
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
          <section className="panel difference">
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
            {bundle.simulations.map((s) => (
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
function Detail({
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
    <aside id="detail" className="panel proof" aria-live="polite">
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
            {p.asset === XLM && p.transfer !== undefined && (
              <p>
                Balance changes in this operation · sender −{amount} XLM, recipient +{amount} XLM.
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
function ReportPanel({ report, at, archived }: { report: Report; at: string; archived: boolean }) {
  const data = pack(report, utc(at), archived ? 'Archived replay' : 'Testnet lookup')
  return (
    <section className="panel report" id="report">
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
              archived
                ? bundle
                : {
                    version: 1,
                    contract: CONTRACT,
                    order: report.order.id,
                    hashes: report.rows.map((r) => r.proof?.hash),
                  },
              'public-proof.json',
            )
          }
        >
          {archived ? 'Export both replay cases' : 'Export live references'}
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
createRoot(document.getElementById('root')!).render(<App />)
