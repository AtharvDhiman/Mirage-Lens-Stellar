import './celestials.css'

// Both objects sit on the outer wave, outside the reading area of the first scene.
export default function Celestials() {
  return (
    <div className="celestials" aria-hidden="true">
      <div className="lumens">
        <svg viewBox="-132 -125 264 250" fill="none">
          <defs>
            <linearGradient id="lumen-edge" x1="0" x2=".38" y1="0" y2="1">
              <stop stopColor="#ebfaff" />
              <stop offset=".09" stopColor="#8faac7" />
              <stop offset=".29" stopColor="#344055" />
              <stop offset=".5" stopColor="#effbff" />
              <stop offset=".58" stopColor="#738ea9" />
              <stop offset=".82" stopColor="#152438" />
              <stop offset="1" stopColor="#b4d9fa" />
            </linearGradient>
            <linearGradient id="lumen-face" x1=".16" y1="1" x2=".81" y2="0">
              <stop stopColor="#b3cfdf" />
              <stop offset=".16" stopColor="#4d687d" />
              <stop offset=".47" stopColor="#172434" />
              <stop offset=".85" stopColor="#4b667d" />
              <stop offset="1" stopColor="#d8f4ff" />
            </linearGradient>
            <linearGradient id="lumen-mark" x1=".5" y1=".03" x2=".7" y2="1">
              <stop stopColor="white" />
              <stop offset=".46" stopColor="#b2dae9" />
              <stop offset=".77" stopColor="#fff" />
              <stop offset="1" stopColor="#90aec4" />
            </linearGradient>
            <linearGradient id="lumen-gloss">
              <stop stopColor="#def6ff" stopOpacity="0" />
              <stop offset=".47" stopColor="#def6ff" stopOpacity=".46" />
              <stop offset=".53" stopColor="#fff" stopOpacity=".52" />
              <stop offset="1" stopColor="#def6ff" stopOpacity="0" />
            </linearGradient>
            <clipPath id="lumen-disc">
              <circle r="72" />
            </clipPath>
          </defs>
          <g className="token-ring" transform="rotate(-24)" stroke="#bde6f9">
            <ellipse rx="125" ry="55" strokeWidth=".75" opacity=".52" />
            <ellipse
              className="tick-ring"
              rx="131"
              ry="61"
              strokeWidth="3"
              opacity=".43"
              strokeDasharray=".6 8"
            />
            <circle cx="125" r="3" fill="white" />
            <circle cx="-125" r="5" strokeWidth="1" fill="#25323e" />
          </g>
          <g className="token-body">
            <g transform="rotate(23) scale(.79 1)">
              <circle cx="7" cy="2" r="74" fill="url(#lumen-edge)" stroke="#1d3247" />
              {[7, 5, 3].map((x) => (
                <circle key={x} cx={x} cy="1" r="73" stroke="#102132" opacity=".55" strokeWidth="1" />
              ))}
              <circle r="73" fill="url(#lumen-face)" stroke="url(#lumen-mark)" strokeWidth="2" />
              <circle r="69" stroke="url(#lumen-edge)" strokeWidth="3" />
              <circle r="63" stroke="#e0f7ff" strokeWidth="5" strokeDasharray="1 3.125" opacity=".72" />
              <circle r="58" stroke="#1d3041" strokeWidth="3" />
              <circle r="57" stroke="#ebfaff" strokeWidth="1" opacity=".69" />
              <g transform="rotate(-17)" stroke="url(#lumen-mark)" strokeWidth="7.4">
                <path d="M-36 9 A37 37 0 0 1 23 -29 M36 -9 A37 37 0 0 1 -23 29 M-49 16L49 -32 M-49 32L49 -16" />
              </g>
              <g clipPath="url(#lumen-disc)">
                <g transform="rotate(19)">
                  <rect
                    className="sheen"
                    x="-160"
                    y="-90"
                    width="68"
                    height="180"
                    fill="url(#lumen-gloss)"
                  />
                </g>
              </g>
            </g>
          </g>
          <path
            className="glint"
            transform="translate(39 -61)"
            d="M0 -20 Q1 -1 19 0 Q1 1 0 20 Q-1 1 -19 0 Q-1 -1 0 -20"
            fill="white"
          />
        </svg>
      </div>
      <div className="prism">
        <svg viewBox="-111 -113 222 226" fill="none">
          <defs>
            <linearGradient id="prism-flare" x1=".17" y1=".03" x2=".83" y2="1">
              <stop stopColor="#fffde9" />
              <stop offset=".39" stopColor="#ffcf98" />
              <stop offset=".51" stopColor="#f4ac7e" />
              <stop offset=".65" stopColor="#af7d60" />
              <stop offset="1" stopColor="#fff8e2" />
            </linearGradient>
            <radialGradient id="prism-core" cx=".32" cy=".24" r=".81">
              <stop stopColor="white" />
              <stop offset=".16" stopColor="#fde9c6" />
              <stop offset=".42" stopColor="#b87a4d" />
              <stop offset=".8" stopColor="#403028" />
              <stop offset="1" stopColor="#f9b477" />
            </radialGradient>
          </defs>
          <g transform="rotate(16)">
            <ellipse rx="102" ry="41" stroke="#ffdaaa" strokeWidth=".85" opacity=".58" />
            <circle cx="-101" r="4" fill="#ffeed7" />
            <g stroke="url(#prism-flare)" fill="#302620" fillOpacity=".66">
              <path d="M0 -91L-63 1 0 91 63 1Z" />
              <path d="M0 -91L14 -24 63 1 14 -24 -63 1 14 -24 0 91" fill="none" opacity=".62" />
              <path d="M0 -91L-21 25 0 91 63 1Z" fill="url(#prism-flare)" fillOpacity=".22" />
              <path d="M-63 1L-21 25 0 -91Z" fill="url(#prism-flare)" fillOpacity=".36" />
            </g>
            <circle className="core" r="19" fill="url(#prism-core)" />
            <path d="M-63 1L-21 25 63 1 -21 25 0 91" stroke="url(#prism-flare)" strokeWidth="2.2" />
            <path d="M-101 1A102 41 0 0 0 102 1" stroke="url(#prism-flare)" />
            <circle cx="83" cy="24" r="3" fill="white" />
          </g>
        </svg>
      </div>
    </div>
  )
}
