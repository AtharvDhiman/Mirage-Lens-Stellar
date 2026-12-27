import {
  Component,
  lazy,
  type ReactElement,
  Suspense,
  useEffect,
  useState,
  type PropsWithChildren,
} from 'react'
import { createRoot } from 'react-dom/client'
import { Pause, Play } from 'lucide-react'
import '@fontsource-variable/manrope/wght.css'
import '@fontsource-variable/inter/wght.css'
import { contractLink } from './explorer'
import { Link } from './Link'
import { Grain } from './Grain'
import './style.css'
import './mobile.css'
import './workspace.css'

// Fetch the selected archive and the review UI concurrently. A replay module
// resolves only after every included transaction passes local verification.
const xlm = () => import('./xlmReplay')
const usdc = () => import('./usdcReplay')
const Mirage = lazy(() => import('./mirage/Mirage'))

const verifyOrder = (id: string) => {
  location.hash = '/verify/' + id
}

// Resolve the first view outside Suspense. The navigation can paint immediately
// while the selected screen loads, without delaying fast cached transitions.
async function openView(page: string, arg?: string) {
  switch (page) {
    case 'pilot': {
      if (arg === 'retry') {
        const { default: Retry } = await import('./settlement/RetryPanel')
        return <Retry />
      }
      const { default: Pilot } = await import('./settlement/Pilot')
      return <Pilot pooled={arg === 'pooled' || arg === 'balance'} balanced={arg === 'balance'} />
    }
    case 'settlement': {
      const { default: Settlement } = await import('./settlement/Settlement')
      return <Settlement demo={arg !== 'import'} />
    }
    case 'device': {
      const { default: Device } = await import('./study/Device')
      return <Device />
    }
    case 'study': {
      const { default: Study } = await import('./study/Study')
      return <Study initial={arg} />
    }
    case 'merchant': {
      const [{ default: Desk }, { default: native }, { default: circle }] = await Promise.all([
        import('./wallet/Desk'),
        xlm(),
        usdc(),
      ])
      return (
        <Desk
          mode="merchant"
          orderId={arg}
          examples={[native.cases[0].order, native.cases[3].order, circle.cases[2].order]}
          onOpen={verifyOrder}
        />
      )
    }
    case 'customer': {
      const { default: Desk } = await import('./wallet/Desk')
      return <Desk mode="customer" orderId={arg} onOpen={verifyOrder} />
    }
    case 'verify': {
      const { default: Lookup } = await import('./Lookup')
      return <Lookup initial={arg} />
    }
    case 'scan': {
      const [{ ReceiptScan }, { default: sample }, { default: VerifyArt }] = await Promise.all([
        import('./Case'),
        xlm(),
        import('./VerifyArt'),
      ])
      return (
        <>
          <div className="instrument">
            <div>
              <div className="kicker">Receipt analysis</div>
              <h1>Scan a receipt</h1>
            </div>
            <div className="art-stage">
              <VerifyArt busy={false} />
            </div>
          </div>
          <ReceiptScan report={sample.cases[0]} />
        </>
      )
    }
    default: {
      const [{ Demo }, { default: sample }] = await Promise.all([
        import('./Case'),
        arg?.startsWith('usdc') ? usdc() : xlm(),
      ])
      return <Demo sample={sample} arg={arg} />
    }
  }
}

function Screen({ page, arg }: { page: string; arg?: string }) {
  const [view, setView] = useState<ReactElement | Error>()
  useEffect(() => {
    let cancelled = false
    openView(page, arg).then(
      (element) => {
        if (!cancelled) setView(element)
      },
      () => {
        if (!cancelled) setView(Error('View unavailable'))
      },
    )
    return () => {
      cancelled = true
    }
  }, [page, arg])
  if (view instanceof Error) throw view
  return view ?? <p role="status">Opening tools…</p>
}

// An interrupted module request or unreadable archive leaves navigation
// available. Never reload automatically during wallet or evidence review.
class RouteBoundary extends Component<PropsWithChildren> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section className="panel">
        <h1>Unable to open this view</h1>
        <p role="alert">
          Check your connection and reload. If you recently signed a transaction, check its status before
          trying again. Reloading clears local work.
        </p>
        <button onClick={() => location.reload()}>Reload page</button>
      </section>
    )
  }
}

function App() {
  const [route, setRoute] = useState(location.hash)
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const toggleMotion = () => setPaused(!paused)
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setReduced(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    const change = () => {
      setRoute(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  const [, page, arg] = route.split('/')
  if (!page || page === 'mirage') {
    return (
      <RouteBoundary key={route}>
        <Suspense
          fallback={
            <p className="frame" role="status">
              Opening Mirage…
            </p>
          }
        >
          <Mirage paused={paused} reduced={reduced} toggleMotion={toggleMotion} />
        </Suspense>
      </RouteBoundary>
    )
  }
  const active = [
    'customer',
    'merchant',
    'verify',
    'scan',
    'study',
    'device',
    'pilot',
    'settlement',
  ].includes(page)
    ? page
    : 'demo'
  return (
    <div className={'workspace' + (paused || reduced ? ' motion-off' : '')}>
      <Grain />
      <header className="site">
        <div className="frame bar">
          <a href="#/mirage" className="brand" aria-label="Mirage Lens">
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
                aria-current={
                  key ===
                  (active === 'scan'
                    ? 'demo'
                    : active === 'settlement' || active === 'pilot'
                      ? 'merchant'
                      : active)
                    ? 'page'
                    : undefined
                }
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
          {!reduced && (
            <button
              type="button"
              className="motion-switch"
              onClick={toggleMotion}
              aria-label={paused ? 'Resume motion' : 'Pause motion'}
              title={paused ? 'Resume motion' : 'Pause motion'}
            >
              {paused ? <Play /> : <Pause />}
            </button>
          )}
        </div>
      </header>
      <main className="frame" key={route}>
        <RouteBoundary>
          <Suspense fallback={<p role="status">Opening tools…</p>}>
            <Screen page={active} arg={arg} />
          </Suspense>
        </RouteBoundary>
      </main>
      <footer className="frame foot">
        <span>Testnet only · No real funds</span>
        <a href="#/settlement">Check a payout batch</a>
        <a href="#/pilot">Merchant pilot</a>
        <a href="#/study">Volunteer study</a>
        <Link href={contractLink}>Contract on Stellar Expert</Link>
        <Link href="https://github.com/AtharvDhiman/Mirage-Lens-Stellar">
          Source &amp; verification guide
        </Link>
      </footer>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
