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
  ImageUp,
  TriangleAlert,
  Maximize2,
  ScanEye,
  FileSearch,
  ChartNoAxesColumn,
  Scan as FocusFrame,
  CircleCheck,
  Layers2,
  Printer,
  Activity,
  RotateCcw,
  X,
  CircleAlert,
  Ban,
} from 'lucide-react'
import '@fontsource-variable/manrope/wght.css'
import '@fontsource-variable/inter/wght.css'
import { CONTRACT, XLM, ISSUER, formatAmount as fmt, validParty, isId } from './chain'
import {
  byHash,
  contractLink,
  explorer,
  live,
  replay,
  validateBundle,
  type Bundle,
  type Decision,
  type Report,
} from './verify'
import { download, short, pack } from './pack'
import { publicTransaction } from './scan/reference'
import type { Ledger } from './scan/claims'
import raw from '../evidence/testnet/bundle.json'
import circle from '../evidence/testnet/usdc.json'
import varial from '../evidence/varial/manifest.json'
import TracePanel from './TracePanel'
import OpticalStack from './OpticalStack'
import './style.css'
import './mobile.css'

const Scan = lazy(() => import('./scan/Scan')),
  Device = lazy(() => import('./study/Device')),
  Study = lazy(() => import('./study/Study')),
  Desk = lazy(() => import('./wallet/Desk'))
function scanInfo(report: Report): Ledger {
  const { order, returned } = report
  return {
    asset: order.asset === XLM ? 'XLM' : 'USDC',
    returned: returned === null ? null : fmt(returned),
    orderId: order.id,
    buyer: order.buyer,
    receipts: report.rows.flatMap(({ status, proof }) => {
      if (!proof || proof.id !== order.id || !['Purchase', 'Approved', 'Included'].includes(status))
        return []
      const { kind, hash, ledger, amount } = proof
      if (kind !== 'purchase' && kind !== 'approval' && kind !== 'refund') return []
      return [{ kind, hash, ledger, amount: fmt(amount) }]
    }),
    payouts: report.rows.flatMap(({ status, proof }) =>
      status === 'Included' && proof
        ? [{ hash: proof.hash, part: proof.part, ledger: proof.ledger, amount: fmt(proof.amount) }]
        : [],
    ),
  }
}
function prepareReplay(text: string) {
  const source = validateBundle(text)
  const cases = source.cases.map((_, i) => replay(source, i))
  if (cases.some((c) => c.errors.length)) throw Error('Replay evidence is inconsistent')
  return { source, cases }
}
const xlmReplay = prepareReplay(JSON.stringify(raw))
const usdcReplay = prepareReplay(JSON.stringify(circle))
const { source: bundle, cases: reports } = xlmReplay
const lookups = [
  ['Recheck partial case', bundle.cases[0].id],
  ['Recheck completed case', bundle.cases[3].id],
  ['Circle USDC', usdcReplay.source.cases[0].id],
  ['Varial purchase', varial.orderId],
] as const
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
  const active = ['customer', 'merchant', 'verify', 'scan', 'study', 'device'].includes(page)
    ? page
    : 'demo'
  return (
    <>
      <header className="site">
        <div className="frame bar">
          <a href="#/demo/partial" className="brand" aria-label="Mirage Lens">
            <img src="./lens.svg" alt="" />
            Mirage
          </a>
          <nav aria-label="Workspace">
            {[
              ['demo', 'Lens', 'Lens replay'],
              ['verify', 'Verify', 'Verify on Testnet'],
              ['customer', 'Customer', 'Customer · Create an order'],
              ['merchant', 'Merchant', 'Merchant'],
            ].map(([key, label, name]) => (
              <a
                key={key}
                aria-label={name}
                aria-current={key === (active === 'scan' ? 'demo' : active) ? 'page' : undefined}
                href={'#/' + key}
              >
                {label}
              </a>
            ))}
            <a
              className="github"
              href="https://github.com/AtharvDhiman/Mirage-Lens-Stellar"
              target="_blank"
              rel="noreferrer"
              aria-label="View Stellar source on GitHub"
            >
              <svg
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.45"
                fill="none"
                aria-hidden="true"
              >
                <path d="M9 22v-4.5q.1-1.6 1-2C4 15 2 11 4 6Q3.3 4 4.1 2q2 .2 4 1.6a17 17 0 0 1 7.8 0Q18 2.2 20 2q.7 2 0 4c2 5 0 9-6 9.5q1 .5 1 2V22M9 19c-5 1.5-4-3-7-3" />
              </svg>
            </a>
          </nav>
        </div>
      </header>
      <main className="frame" key={route}>
        <Suspense fallback={<p role="status">Opening tools…</p>}>
          {active === 'device' ? (
            <Device />
          ) : active === 'study' ? (
            <Study initial={arg} />
          ) : active === 'customer' || active === 'merchant' ? (
            <Desk
              mode={active}
              orderId={arg}
              examples={[reports[0].order, reports[3].order, usdcReplay.cases[2].order]}
              onOpen={(id) => to('verify/' + id)}
            />
          ) : active === 'verify' ? (
            <Lookup initial={arg} />
          ) : active === 'scan' ? (
            <>
              <h1>Scan a receipt</h1>
              <Scan {...scanInfo(reports[0])} />
            </>
          ) : (
            <Demo arg={arg} />
          )}
        </Suspense>
      </main>
      <footer className="frame foot">
        <span>Testnet only · No real funds</span>
        <a href="#/study">Volunteer study</a>
        <Link href={contractLink}>Contract on Stellar Expert</Link>
        <Link href="https://github.com/AtharvDhiman/Mirage-Lens-Stellar">
          Source &amp; verification guide
        </Link>
      </footer>
    </>
  )
}
function Demo({ arg, imported }: { arg?: string; imported?: ReturnType<typeof prepareReplay> }) {
  const sample = imported ?? (arg?.startsWith('usdc') ? usdcReplay : xlmReplay)
  const isCircle = sample.cases[0].order.asset !== XLM
  const step =
    arg === 'approved' || arg === 'usdc-approved'
      ? 1
      : arg === 'interim' || arg === 'usdc-interim'
        ? 2
        : arg === 'complete' || isCircle
          ? 3
          : 0
  const index = isCircle ? step - 1 : step
  const c = sample.source.cases[index]
  return (
    <>
      <section className="intro">
        <div>
          <div className="kicker">
            <ScanLine /> Refund review <i /> Stellar Testnet
          </div>
          <h1>
            Mirage <em>Lens</em>
          </h1>
          <p>
            Did the approved refund reach your wallet? Compare a receipt with the payments on Stellar and
            trace each amount to its transaction.
          </p>
        </div>
        <OpticalStack />
      </section>
      <Case
        report={sample.cases[index]}
        archive={sample.source}
        at={c.at}
        ledger={c.state.latestLedger}
        step={step}
      />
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
    [imported, setImported] = useState<ReturnType<typeof prepareReplay>>()
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  function clear() {
    job.current?.abort()
    setBusy(false)
    setError('')
    setResult(undefined)
    setImported(undefined)
  }
  async function lookup(input: string, hash = false) {
    clear()
    const controller = new AbortController()
    job.current = controller
    setBusy(true)
    try {
      let id = input.trim()
      const tx = publicTransaction(id)
      if (tx && (hash || id.startsWith('https://'))) {
        id = tx
        hash = true
      }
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
              (p.asset === XLM ? ' XLM to ' : ' USDC to ') +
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
          Paste an order ID, a receipt link or a Stellar Expert Testnet transaction link. A lookup sends
          the reviewed public reference to Stellar RPC. Images stay here.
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
                setAnchor(false)
              }}
            >
              <option>Order ID</option>
              <option>Transaction hash</option>
            </select>
            <input
              aria-label="Public reference"
              placeholder={kind === 'Order ID' ? 'Order ID or receipt link' : 'Transaction hash or link'}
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
          {lookups.map(([label, id]) => (
            <button
              key={id}
              onClick={() => {
                setRef(id)
                setAnchor(false)
                setKind('Order ID')
                void lookup(id)
              }}
            >
              {label}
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
                e.currentTarget.value = ''
                const controller = new AbortController()
                job.current = controller
                try {
                  if (f.size > 1500000) throw Error()
                  const text = await f.text()
                  if (!controller.signal.aborted) setImported(prepareReplay(text))
                } catch {
                  if (!controller.signal.aborted)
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
          <Demo imported={imported} />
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
  Claim: 'Screenshot claims 40 XLM',
}
function Case({
  report: r,
  at,
  ledger,
  step,
  archive,
  recheck,
}: {
  archive?: Bundle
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
  useEffect(() => {
    if (scan) document.getElementById('scanner')?.focus()
  }, [scan])
  useEffect(() => {
    if (fresh) document.querySelector<HTMLElement>('.livebar')?.focus()
  }, [fresh])
  if (fresh)
    return (
      <>
        <div className="livebar" tabIndex={-1} role="status">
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
        openScan={() => (scan ? document.getElementById('scanner')?.focus() : setScan(true))}
      />
      {scan && (
        <section className="panel" id="scanner" tabIndex={-1}>
          <div className="sectionhead">
            <h2>Local receipt review</h2>
            <button onClick={() => setScan(false)}>
              <X />
              Clear & close
            </button>
          </div>
          <Suspense fallback={<p>Loading local tools…</p>}>
            <Scan {...scanInfo(r)} />
          </Suspense>
        </section>
      )}
      <ReportPanel report={r} at={at} archive={archive} />
    </>
  )
}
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
function Investigation({
  report: r,
  at,
  ledger,
  step,
  check,
  busy,
  error,
  openScan,
}: {
  report: Report
  at: string
  ledger: number
  step?: number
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
            <a href="#/demo/complete" aria-current={step > 0 && unit === 'XLM'}>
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
            <a className="action" href="#/verify">
              <Search /> Check my refund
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
function ReportPanel({ report, at, archive }: { report: Report; at: string; archive?: Bundle }) {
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
createRoot(document.getElementById('root')!).render(<App />)
