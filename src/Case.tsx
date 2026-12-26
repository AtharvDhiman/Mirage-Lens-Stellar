import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ScanLine, X } from 'lucide-react'
import { XLM, formatAmount as fmt } from './chain'
import { live, type Report, type Bundle } from './verify'
import { ReportPanel } from './Evidence'
import { xlmReplay, usdcReplay, type prepareReplay } from './replays'
import type { Ledger } from './scan/claims'
import Investigation from './Investigation'
import OpticalStack from './OpticalStack'

const Scan = lazy(() => import('./scan/Scan'))
type Live = Awaited<ReturnType<typeof live>>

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

export function ReceiptScan({ report }: { report: Report }) {
  return <Scan {...scanInfo(report)} />
}

export function Demo({ arg, imported }: { arg?: string; imported?: ReturnType<typeof prepareReplay> }) {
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
          <a className="batch-link" href="#/settlement">
            Check a merchant payout batch <ArrowRight />
          </a>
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

export function Case({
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
            <ReceiptScan report={r} />
          </Suspense>
        </section>
      )}
      <ReportPanel report={r} at={at} archive={archive} />
    </>
  )
}
