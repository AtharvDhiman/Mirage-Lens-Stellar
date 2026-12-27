import './wallet-art.css'

// Shared tooling for the struck metal faces. The side wall is a half-ellipse
// with flutes spaced by angle so the ridges tighten towards both edges.
const ridges = Array.from({ length: 52 }, (_, i) => {
  const a = ((i + 0.5) * Math.PI) / 52
  return 'M' + (45 * Math.cos(a)).toFixed(1) + ' ' + (16 * Math.sin(a)).toFixed(1) + 'v8'
}).join('')
const mark = 'M-25 10 23-14M-23 16 25-8M-19 2A20 20 0 0 1 13-15M19-2A20 20 0 0 1-13 15'

function ramp(id: string, colors: string, angle = 0) {
  const stops = colors.split(' ')
  return (
    <linearGradient id={'wa-' + id} gradientTransform={`rotate(${angle} .5 .5)`}>
      {stops.map((color, i) => (
        <stop key={i} offset={i / (stops.length - 1)} stopColor={'#' + color} />
      ))}
    </linearGradient>
  )
}

function Metal({ warm }: { warm: boolean }) {
  const metal = warm ? 'bronze' : 'ice'
  const rim = warm ? '#fff6ed' : '#f5f7fa'
  const low = warm ? '#3f3129' : '#23252b'
  return (
    <>
      {ramp(
        metal,
        warm
          ? '625145 fff5e8 edc8a7 917059 392e28 8b705e fff0e0 987e69 42332a'
          : '30333a f6f8fc c2d8ea 748494 323945 717b88 ededef 97aabd 2a3038',
      )}
      {ramp(
        metal + '-face',
        warm ? '836858 f6e7d9 c59f82 846655 ffe5ce edc8a7' : '69798b eaeef2 aac1d4 536272 cddfeb 8f9daf',
        42,
      )}
      <g id={'wa-' + metal + '-piece'}>
        <path
          d="M-45 0H45V8A45 16 0 0 1-45 8Z"
          fill={'url(#wa-' + metal + ')'}
          stroke={low}
          strokeWidth=".65"
        />
        <path d={ridges} stroke={low} strokeWidth=".85" opacity=".6" />
        <path d={ridges} stroke={rim} strokeWidth=".5" opacity=".42" transform="translate(.79 0)" />
        <path d="M-45 6.5A45 16 0 0 0 45 6.5" stroke={rim} fill="none" opacity=".53" strokeWidth=".62" />
        <ellipse rx="45" ry="16" fill={'url(#wa-' + metal + '-face)'} stroke={rim} strokeWidth=".9" />
      </g>
      <g id={'wa-' + metal + '-seal'}>
        <circle r="41" stroke={low} strokeWidth="1.6" opacity=".63" fill="none" />
        <circle r="39.2" stroke={rim} strokeWidth="1.1" opacity=".9" fill="none" />
        <circle
          r="36"
          stroke={low}
          opacity=".74"
          strokeDasharray=".8 2.1"
          strokeWidth="2.8"
          fill="none"
        />
        <circle r="33" stroke={rim} strokeWidth=".75" opacity=".85" fill="none" />
        <g fill="none" strokeLinecap="round">
          <path d={mark} stroke={rim} strokeWidth="4.4" transform="translate(0 1.25)" />
          <path d={mark} stroke={low} strokeWidth="4.4" />
          <path d={mark} stroke={'url(#wa-' + metal + ')'} strokeWidth="2" />
        </g>
      </g>
    </>
  )
}

function Stacks() {
  return (
    <>
      {[
        [261, 39, 9],
        [93, 83, 4],
        [176, 63, 7],
      ].map(([x, y, count], i) => {
        const metal = i === 2 ? 'bronze' : 'ice'
        return (
          <g key={x} transform={`translate(${x} ${y})`}>
            <g className={'wa-hover wa-pile-' + i}>
              {Array.from({ length: count }, (_, j) => (
                <use
                  key={j}
                  href={'#wa-' + metal + '-piece'}
                  x={j % 3 === 1 ? 1 : 0}
                  y={(count - 1 - j) * 8.75}
                />
              ))}
              <use href={'#wa-' + metal + '-seal'} transform="scale(1 .355) rotate(-8)" />
              <use href="#wa-flare" x={i === 1 ? 20 : -25} y="-13" className="wa-spark" />
            </g>
          </g>
        )
      })}
      <g fill="none" stroke="url(#wa-blue)">
        <path d="M331 76C246-1 111-24 29 73" strokeWidth=".9" opacity=".8" />
        <path d="M333 69C236-9 93-16 26 82" strokeWidth=".5" opacity=".38" strokeDasharray="3 4" />
        <path
          className="wa-stream"
          d="M331 76C246-1 111-24 29 73"
          pathLength="100"
          strokeDasharray=".1 99.9"
          stroke="#c2d8ea"
          strokeWidth="6"
          strokeLinecap="round"
          strokeOpacity=".55"
        />
        <path
          className="wa-stream"
          d="M331 76C246-1 111-24 29 73"
          pathLength="100"
          strokeDasharray="9 91"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path d="M41 72 28 76 29 63" strokeWidth="1.7" strokeLinecap="round" />
      </g>
      <use href="#wa-flare" x="106" y="19" className="wa-spark" />
    </>
  )
}

function CustomerCard() {
  return (
    <>
      {ramp('glass', 'a5b2be 464851 26272d 67727f 33333b 88766b', 37)}
      {ramp('foil', 'e6edf3 a1b9ce bcbcc6 edc8a7 fbefe2 c2d8ea', -12)}
      <clipPath id="wa-card-mask">
        <rect width="185" height="104" rx="12" />
      </clipPath>
      <g className="wa-hover">
        <g transform="matrix(.98 -.135 .23 .91 56 38)">
          <rect
            x="-2"
            y="4"
            width="185"
            height="104"
            rx="12"
            stroke="#d7dce4"
            strokeWidth=".6"
            fill="url(#wa-ice)"
          />
          <rect
            width="185"
            height="104"
            rx="12"
            fill="url(#wa-glass)"
            stroke="url(#wa-blue)"
            strokeWidth="1.5"
          />
          <g clipPath="url(#wa-card-mask)">
            {Array.from({ length: 33 }, (_, j) => (
              <path
                key={j}
                d={`M-8 ${55 + j * 1.5} C 72 ${138 - j} 92 ${-58 + 4.2 * j} 205 ${35 + j * 1.67}`}
                fill="none"
                stroke="url(#wa-foil)"
                strokeWidth={j % 6 === 0 ? 1 : 0.5}
                opacity={0.38 + 0.33 * Math.sin(j * 0.37) ** 2}
              />
            ))}
            <path d="M-13 0H107L50 114H-13Z" fill="#dbe4ed" opacity=".07" />
            <rect x="-75" y="-8" width="78" height="133" fill="url(#wa-light)" className="wa-light" />
          </g>
          <rect
            x="3"
            y="3"
            width="179"
            height="98"
            rx="10"
            fill="none"
            stroke="#ededef"
            strokeWidth=".65"
            opacity=".32"
          />
          <g transform="translate(19 25)">
            <rect width="31" height="24" rx="4.4" fill="url(#wa-bronze-face)" stroke="#fcf0e3" />
            <path
              d="M0 8H10M0 16H10M21 8H31M21 16H31M7 0L11 6V18L7 24M24 0L20 6V18L24 24M11 6H20M11 18H20"
              stroke="#513d31"
              fill="none"
              strokeWidth="1.1"
            />
          </g>
          <path
            d="M62 33q2 4 0 8M66 30q4 7 0 14M70 27q6 10 0 20"
            stroke="#ededef"
            fill="none"
            strokeLinecap="round"
            strokeWidth="1.6"
          />
          <path
            d="M134 32l9-16 6 11 6-11 9 16m-23 1 3-6 5 9 5-9 3 6"
            stroke="#f5f5f6"
            fill="none"
            strokeWidth="1.6"
          />
          <path
            d="M18 87H32M40 87H54M62 87H76"
            stroke="#e3e8ee"
            strokeWidth="3"
            strokeLinecap="round"
            opacity=".67"
          />
          <use href="#wa-flare" x="112" className="wa-spark" />
        </g>
      </g>
      <g className="wa-hover wa-pile-2">
        <g transform="translate(251 85) rotate(17) scale(.81 1)">
          <g transform="translate(-5 0) rotate(-90) scale(1 2.81)">
            <use href="#wa-ice-piece" />
          </g>
          <circle cx="-6" r="45" fill="url(#wa-ice-face)" stroke="#ededef" strokeWidth="1.3" />
          <g transform="translate(-6 0)">
            <use href="#wa-ice-seal" />
            <use href="#wa-flare" x="-31" y="-32" className="wa-spark" />
          </g>
        </g>
      </g>
    </>
  )
}

export default function WalletArt({ buying, busy }: { buying: boolean; busy: boolean }) {
  return (
    <svg
      className="wallet-art"
      viewBox="0 0 360 146"
      aria-hidden="true"
      focusable="false"
      data-busy={busy}
    >
      <defs>
        <Metal warm={false} />
        <Metal warm />
        {ramp('blue', '89949e ededef c2d8ea ffffff dfe8ef 929eaa', 10)}
        <radialGradient id="wa-mist">
          <stop stopColor="#bac9d7" stopOpacity=".22" />
          <stop offset="1" stopColor="#a7b7c7" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="wa-light">
          <stop stopColor="#fbfbfc" stopOpacity=".44" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <g id="wa-flare">
          <circle r="14" fill="url(#wa-light)" />
          <path d="M0-7 1-1 13 0 1 1 0 7-1 1-13 0-1-1Z" fill="#fafafb" />
        </g>
      </defs>
      <ellipse cx="182" cy="76" rx="174" ry="70" fill="url(#wa-mist)" />
      <g transform="rotate(-10 180 75)" fill="none" stroke="url(#wa-blue)">
        <ellipse cx="180" cy="75" rx="173" ry="41" strokeWidth=".6" opacity=".43" />
        <ellipse
          className="wa-track"
          cx="180"
          cy="75"
          rx="161"
          ry="48"
          strokeWidth="1.8"
          opacity=".38"
          strokeDasharray=".7 7"
        />
        <circle cx="20" cy="59" r="2.4" fill="#edc8a7" />
        <circle cx="337" cy="92" r="2.5" fill="#c2d8ea" />
      </g>
      {buying ? <CustomerCard /> : <Stacks />}
    </svg>
  )
}
