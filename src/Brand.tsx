import { useId } from 'react'

export function Brand() {
  const id = useId()
  return (
    <>
      <svg className="brand-optics" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id={id + '-rim'} x1="7" y1="56" x2="58" y2="7" gradientUnits="userSpaceOnUse">
            <stop stopColor="#b0cee8" />
            <stop offset=".19" stopColor="#fff1de" />
            <stop offset=".44" stopColor="#fbfbff" />
            <stop offset=".66" stopColor="#aac7df" />
            <stop offset="1" stopColor="#f2f5fc" />
          </linearGradient>
          <linearGradient
            id={id + '-glass'}
            x1="4"
            y1="8"
            x2="62"
            y2="55"
            gradientUnits="userSpaceOnUse"
          >
            <stop stopColor="#f8faff" stopOpacity=".83" />
            <stop offset=".25" stopColor="#b4c3de" stopOpacity=".1" />
            <stop offset=".55" stopColor="#dcecff" stopOpacity=".32" />
            <stop offset=".77" stopColor="#b1cee6" stopOpacity=".06" />
            <stop offset="1" stopColor="#faf0da" stopOpacity=".83" />
          </linearGradient>
          <linearGradient id={id + '-light'}>
            <stop stopColor="#f6d2aa" stopOpacity="0" />
            <stop offset=".36" stopColor="#ffdfc0" stopOpacity=".17" />
            <stop offset=".52" stopColor="#f7fbff" stopOpacity=".55" />
            <stop offset=".67" stopColor="#c2dcff" stopOpacity=".25" />
            <stop offset="1" stopColor="#c2dcff" stopOpacity="0" />
          </linearGradient>
          <clipPath id={id + '-surface'}>
            <ellipse cx="0" cy="0" rx="15" ry="26" />
          </clipPath>
        </defs>
        {[22, 32, 42].map((x, i) => (
          <g key={x} transform={`translate(${x} 32)`}>
            <g className="brand-lens">
              <g transform="rotate(26)">
                <ellipse
                  cx={x}
                  cy="32"
                  rx="15"
                  ry="26"
                  transform={`translate(${-x} -32)`}
                  fill={`url(#${id}-glass)`}
                  stroke={`url(#${id}-rim)`}
                  strokeWidth={[2.2, 2.8, 3.4][i]}
                />
                <g clipPath={`url(#${id}-surface)`}>
                  <rect
                    className="brand-glint"
                    x="-15"
                    y="-26"
                    width="30"
                    height="52"
                    fill={`url(#${id}-light)`}
                  />
                </g>
              </g>
            </g>
          </g>
        ))}
      </svg>
      <span className="brand-name">
        Mirage <span>Lens</span>
      </span>
    </>
  )
}
