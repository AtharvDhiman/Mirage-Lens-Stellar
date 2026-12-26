import { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope/wght.css'
import '@fontsource-variable/inter/wght.css'
import { contractLink } from './verify'
import { Link } from './Evidence'
import { Demo, ReceiptScan } from './Case'
import Lookup from './Lookup'
import { xlmReplay, usdcReplay } from './replays'
import './style.css'
import './mobile.css'

const { cases: reports } = xlmReplay
const Pilot = lazy(() => import('./settlement/Pilot')),
  Settlement = lazy(() => import('./settlement/Settlement')),
  Device = lazy(() => import('./study/Device')),
  Study = lazy(() => import('./study/Study')),
  Desk = lazy(() => import('./wallet/Desk'))
const to = (route: string) => {
  location.hash = '/' + route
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
        </div>
      </header>
      <main className="frame" key={route}>
        <Suspense fallback={<p role="status">Opening tools…</p>}>
          {active === 'pilot' ? (
            <Pilot pooled={arg === 'pooled'} />
          ) : active === 'settlement' ? (
            <Settlement demo={arg !== 'import'} />
          ) : active === 'device' ? (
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
              <ReceiptScan report={reports[0]} />
            </>
          ) : (
            <Demo arg={arg} />
          )}
        </Suspense>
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
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
