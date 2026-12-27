import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Menu, X, Pause, Play } from 'lucide-react'
import '@fontsource-variable/exo-2/wght.css'
import { Stack, Matrix } from './Objects'
import { Weave, Grain } from './Weave'
import { Sound } from './Sound'
import Celestials from './Celestials'
import './mirage.css'

const chapters = ['The receipt', 'Approval', 'Transfers', 'The gap']
const links = [
  ['Open app', 'demo/partial'],
  ['Check a refund', 'verify'],
  ['Scan receipt', 'scan'],
  ['Customer', 'customer'],
  ['Merchant', 'merchant'],
  ['Payouts', 'settlement'],
  ['Merchant pilot', 'pilot'],
]
function Chart() {
  return (
    <svg
      className="story-chart"
      viewBox="0 0 800 344"
      role="img"
      aria-label="The merchant approved 40 XLM. The buyer received 25 XLM. A transfer to a different wallet does not count."
    >
      <defs>
        <linearGradient id="floor-fade" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#a3c4e2" stopOpacity=".5" />
          <stop offset="1" stopColor="#c4d7e8" stopOpacity=".04" />
        </linearGradient>
        <filter id="transfer-glow" x="-40%" y="-50%" height="200%" width="180%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <g stroke="url(#floor-fade)" strokeWidth=".8">
        {Array.from({ length: 21 }, (_, i) => (
          <path key={i} d={`M${105 + i * 27} ${229 - i * 4.6} l${-78 + i * 10} 105`} />
        ))}
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d={`M${105 - (i * 78) / 9} ${229 + (i * 105) / 9} l${540 + (i * 200) / 9} -92`}
          />
        ))}
      </g>
      {[
        [40, '#f4c597', 'Approved'],
        [25, '#b9defb', 'Returned'],
      ].map(([value, color, caption], index) => {
        const x = index === 0 ? 185 : 242,
          y = index === 0 ? 58 : 169,
          d = 310
        const line = `M${x - 59} ${y + 162 - 61 * index} L${x} ${y + 162 - 61 * index} V${y} l${d} -43`
        return (
          <g key={value} fill={String(color)} stroke={String(color)}>
            {Array.from({ length: 11 }, (_, i) => (
              <path
                key={i}
                strokeWidth="1"
                opacity=".45"
                d={`M${x + (i * d) / 10} ${y - i * 4.3} v${index === 0 ? 162 : 101}`}
              />
            ))}
            <path d={line} strokeWidth="11" opacity=".45" fill="none" filter="url(#transfer-glow)" />
            <path className="story-line" d={line} strokeWidth="3.5" strokeLinejoin="round" fill="none" />
            <path
              className="transfer-pulse"
              d={line}
              pathLength="100"
              strokeWidth="4"
              strokeLinecap="round"
              stroke="#fff"
              fill="none"
            />
            {Array.from({ length: 11 }, (_, i) => (
              <circle key={i} cx={x + (i * d) / 10} cy={y - i * 4.3} r={i === 10 ? 5 : 3.2} />
            ))}
            <text stroke="none" x={x + d + 22} y={y - 36} fontSize="21" fontWeight="500">
              {caption} · {value} XLM
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export default function Mirage({
  paused,
  reduced,
  toggleMotion,
}: {
  paused: boolean
  reduced: boolean
  toggleMotion: () => void
}) {
  const sections = useRef<HTMLElement[]>([])
  const modal = useRef<HTMLDialogElement>(null)
  const [active, setActive] = useState(0)
  const still = paused || reduced
  const ref = (i: number) => (el: HTMLElement | null) => {
    if (el) sections.current[i] = el
  }
  function go(i: number) {
    modal.current?.close()
    const el = sections.current[i]
    el.focus({ preventScroll: true })
    el.scrollIntoView({ behavior: still ? 'instant' : 'smooth', block: 'start' })
  }
  useEffect(() => {
    function update() {
      const mid = innerHeight * 0.5
      sections.current.forEach((el, i) => {
        const bounds = el.getBoundingClientRect()
        const visible = bounds.top <= mid && bounds.bottom > mid
        if (bounds.top < innerHeight && bounds.bottom > 0) {
          // Keep native scrolling, with a small depth shift as the next scene enters.
          const distance = Math.max(-1, Math.min(1, bounds.top / innerHeight))
          el.style.setProperty('--position', distance.toFixed(3))
          el.style.setProperty('--edge', Math.abs(distance).toFixed(3))
        }
        el.classList.toggle('story-live', visible)
        if (visible) setActive(i)
      })
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])
  const chapterButtons = chapters.map((label, i) => (
    <button
      key={label}
      type="button"
      aria-current={Math.min(active, 3) === i ? 'step' : undefined}
      onClick={() => go(i)}
    >
      {label}
    </button>
  ))
  return (
    <main className={'mirage-story' + (still ? ' story-still' : '')} aria-label="Mirage Lens on Stellar">
      <Grain />
      <header className="orbit-bar">
        <button className="orbit-brand" aria-label="Mirage home" onClick={() => go(0)}>
          <img src="./lens.svg" alt="" />
          Mirage
        </button>
        <span className="orbit-rule" />
        <a href="#/demo/partial">
          Open app <ArrowUpRight />
        </a>
        <a className="orbit-scan" href="#/scan" aria-label="Scan receipt">
          Scan<span>receipt</span> <ArrowUpRight />
        </a>
        <button
          className="orbit-menu"
          aria-label="Open menu"
          aria-haspopup="dialog"
          onClick={() => modal.current?.showModal()}
        >
          <Menu />
        </button>
      </header>
      <div role="navigation" aria-label="Story chapters" className="orbit-nav">
        {chapterButtons}
      </div>
      <section tabIndex={-1} ref={ref(0)} className="orbit-panel orbit-first">
        <Weave paused={still} />
        <Celestials />
        <div className="orbit-center">
          <span className="orbit-eyebrow">Stellar Testnet replay</span>
          <h1>
            One refund.
            <br />
            What arrived?
          </h1>
          <a className="orbit-cta" href="#/verify">
            Check a refund <ArrowUpRight />
          </a>
        </div>
        <button className="orbit-scroll" onClick={() => go(1)}>
          Scroll to explore
        </button>
      </section>
      <section tabIndex={-1} ref={ref(1)} className="orbit-panel orbit-pair">
        <div className="orbit-caption">
          <h2>
            One order.
            <br />
            Four figures.
          </h2>
          <span className="orbit-instruction">Drag to rotate the layers</span>
          <p>
            On a 100 XLM purchase, the merchant approved a 40 XLM refund. The receipt says it was paid.
            What does Stellar show?
          </p>
          <button className="orbit-cta outline" onClick={() => go(2)}>
            Follow the transfers
          </button>
        </div>
        <div className="orbit-art">
          <Stack />
        </div>
      </section>
      <section tabIndex={-1} ref={ref(2)} className="orbit-panel orbit-plot">
        <h2>
          40 XLM approved.
          <br />
          25 reached the buyer.
        </h2>
        <Chart />
        <p>Another 15 XLM went to a different wallet.</p>
        <button className="orbit-cta outline" onClick={() => go(3)}>
          See what’s missing
        </button>
      </section>
      <section tabIndex={-1} ref={ref(3)} className="orbit-panel orbit-pair orbit-gap">
        <div className="orbit-art">
          <Matrix />
        </div>
        <div className="orbit-caption">
          <h2>
            15 XLM
            <br />
            still due.
          </h2>
          <p>
            Each tile is one XLM. Only the 25 blue tiles match a payment to this buyer. Open the replay
            to inspect the transfers.
          </p>
          <a className="orbit-cta outline" href="#/demo/partial">
            Inspect evidence <ArrowUpRight />
          </a>
        </div>
      </section>
      <section tabIndex={-1} ref={ref(4)} className="orbit-panel orbit-last">
        <Weave paused={still} outro />
        <div className="orbit-close">
          <h2>
            Did your refund
            <br />
            reach your wallet?
          </h2>
          <div className="orbit-links">
            <a className="orbit-cta" href="#/verify">
              Check a refund <ArrowUpRight />
            </a>
            <a className="orbit-cta outline" href="#/scan">
              Scan receipt
            </a>
            <a className="orbit-cta outline" href="#/merchant">
              Merchant
            </a>
          </div>
        </div>
      </section>
      <a className="orbit-totals" href="#/demo/partial">
        <span>Testnet replay · XLM</span>
        <strong>Approved 40</strong>
        <strong>Returned 25</strong>
      </a>
      <div className="orbit-controls">
        {!reduced && (
          <button aria-label={paused ? 'Resume motion' : 'Pause motion'} onClick={toggleMotion}>
            {paused ? <Play /> : <Pause />}
          </button>
        )}
        <Sound active={active} />
      </div>
      <dialog className="orbit-dialog" aria-label="Mirage menu" ref={modal}>
        <button className="orbit-menu" aria-label="Close menu" onClick={() => modal.current?.close()}>
          <X />
        </button>
        <div className="orbit-contents">
          {chapterButtons}
          <div>
            {links.map(([text, hash]) => (
              <a key={hash} href={'#/' + hash}>
                {text}
              </a>
            ))}
          </div>
        </div>
      </dialog>
    </main>
  )
}
