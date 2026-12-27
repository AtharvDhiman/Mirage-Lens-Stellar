import type { PropsWithChildren } from 'react'
import './payout-header.css'

export default function PayoutHeader({ children, busy }: PropsWithChildren<{ busy: boolean }>) {
  return (
    <div className="payout-header">
      <div>{children}</div>
      <svg aria-hidden="true" viewBox="0 0 404 158" className="payout-art" data-busy={busy} fill="none">
        <defs>
          <linearGradient id="payout-edge">
            <stop stopColor="#ffd4a1" />
            <stop offset=".4" stopColor="#a37b67" />
            <stop offset=".75" stopColor="#98c7e6" />
            <stop offset="1" stopColor="#eefbff" />
          </linearGradient>
          <linearGradient id="payout-chip" x2=".86" y2=".5">
            <stop stopColor="#a8e6ff" />
            <stop offset=".32" stopColor="#395e82" />
            <stop offset=".8" stopColor="#172839" />
            <stop offset="1" stopColor="#a35f32" />
          </linearGradient>
        </defs>
        <g stroke="url(#payout-edge)">
          {[-1, 0, 1].map((line, i) => (
            <path
              key={line}
              strokeWidth={i === 1 ? 2 : 1}
              opacity=".67"
              d={`M0 ${81 + line * 29} C40 ${81 + line * 29} 57 81 90 81`}
            />
          ))}
          {Array.from({ length: 6 }, (_, i) => {
            const y = 16 + i * 25,
              x = 376 - Math.abs(2.5 - i) * 20
            const d = `M141 80C219 80 223 ${y} ${x} ${y}`
            return (
              <g key={i}>
                <path d={d} opacity=".6" strokeWidth="1" />
                <path
                  className="payout-flow"
                  pathLength="100"
                  d={d}
                  stroke="#e1f8ff"
                  strokeLinecap="round"
                  strokeDasharray="10 115"
                  strokeWidth="2.5"
                  style={{ animationDelay: i * -0.59 + 's' }}
                />
                <circle cx={x} cy={y} r="9" fill="#0e1c2b" />
                <circle cx={x} cy={y} r="5" fill="url(#payout-edge)" />
              </g>
            )
          })}
          <g transform="translate(117 65)">
            <ellipse rx="96" ry="49" cy="23" opacity=".54" strokeDasharray="1 5" />
            {[32, 16, 0].map((offset) => (
              <g key={offset} transform={`translate(0 ${offset})`}>
                <path d="M-63 0L0 -34 63 0V7L0 41 -63 7Z" fill="#14293d" />
                <path d="M-63 0L0 -34 63 0L0 34Z" fill="url(#payout-chip)" />
                <path d="M-52 0L0 -28 52 0 0 28Z" strokeWidth=".7" />
              </g>
            ))}
            <g transform="scale(1 .56)" stroke="#f1faff" strokeWidth="3.6">
              <path d="M-25 10 23-14M-23 16 25-8M-19 2A20 20 0 0 1 13-15M19-2A20 20 0 0 1-13 15" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  )
}
