import './verify-art.css'

// All geometry is local to the artwork. The scan responds to activity only,
// never to a receipt, wallet address or verification outcome.
export default function VerifyArt({ busy }: { busy: boolean }) {
  const slip =
    'M-43 -57 Q-43 -61 -38 -61 H38 Q43 -61 43 -56 V55 l-8 -4 -9 6 -9 -4 -8 6 -9 -4 -9 6 -8 -4 -9 6 -9 -4 -8 5 Z'
  return (
    <svg aria-hidden="true" viewBox="0 0 420 156" className="verify-art" data-busy={busy}>
      <defs>
        <linearGradient id="va-foil" x1="0" y1="0" x2="1" y2=".75">
          <stop stopColor="#f3ddc6" />
          <stop offset=".22" stopColor="#826655" />
          <stop offset=".44" stopColor="#29272b" />
          <stop offset=".8" stopColor="#1a191c" />
          <stop offset="1" stopColor="#c2d8ea" />
        </linearGradient>
        <linearGradient id="va-edge">
          <stop stopColor="#edc8a7" />
          <stop offset=".34" stopColor="#fff" />
          <stop offset=".75" stopColor="#b6cde1" />
          <stop offset="1" stopColor="#f7f7f9" />
        </linearGradient>
        <linearGradient id="va-glass" x1="0" y1=".15" x2=".83" y2=".89">
          <stop stopColor="#ededef" stopOpacity=".6" />
          <stop offset=".2" stopColor="#78838c" stopOpacity=".27" />
          <stop offset=".44" stopColor="#d2dfea" stopOpacity=".34" />
          <stop offset=".45" stopColor="#535e69" stopOpacity=".17" />
          <stop offset=".88" stopColor="#a6bdce" stopOpacity=".33" />
          <stop offset="1" stopColor="#e6ebf0" stopOpacity=".7" />
        </linearGradient>
        <radialGradient id="va-glow">
          <stop stopColor="#fafafa" />
          <stop offset=".24" stopColor="#c2d8ea" stopOpacity=".74" />
          <stop offset="1" stopColor="#a9bed2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="va-ray">
          <stop stopColor="#afc7dc" stopOpacity="0" />
          <stop offset=".33" stopColor="#e8f0f6" />
          <stop offset=".66" stopColor="#fff" />
          <stop offset="1" stopColor="#c2d8ea" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g transform="translate(210 77)">
        <ellipse rx="192" ry="52" fill="url(#va-glow)" opacity=".17" />
        <g transform="rotate(-10)" fill="none" stroke="url(#va-edge)" strokeWidth=".6">
          <ellipse rx="184" ry="49" opacity=".36" />
          <ellipse rx="173" ry="45" opacity=".54" strokeDasharray="1 4" className="va-orbit" />
          <ellipse rx="156" ry="41" opacity=".75" strokeDasharray="65 150 12 78" className="va-orbit" />
          <ellipse rx="133" ry="38" opacity=".3" />
          <ellipse rx="128" ry="36" opacity=".46" strokeDasharray="1 4" />
          <path d="M-195 0h22 M-184 -7v14 M173 0h22 M184 -7v14" />
          {[-156, 156].map((x) => (
            <g key={x} transform={'translate(' + x + ' 0)'}>
              <ellipse rx="17" ry="17" stroke="none" fill="url(#va-glow)" opacity=".48" />
              <circle r="3.2" fill="white" strokeWidth="1.5" />
            </g>
          ))}
        </g>
        <g className="va-float">
          <g transform="matrix(1 -.07 -.17 1 0 0)">
            <g stroke="url(#va-edge)" fill="url(#va-foil)">
              <path d={slip} transform="translate(-16 -4)" opacity=".46" strokeWidth=".6" />
              <path d={slip} transform="translate(-8 -2)" opacity=".71" strokeWidth=".85" />
              <path d={slip} transform="translate(-2 1)" strokeWidth="1.25" />
              <path d={slip} fill="url(#va-glass)" strokeWidth="1" />
            </g>
            <g stroke="#ededef" fill="none">
              <path d="M-37 -55h73 M-37 -52v104" strokeWidth=".6" opacity=".6" />
              <circle cx="-23" cy="-39" r="8" strokeWidth="1.4" />
              <path d="M-30 -34l14 -10 M-29 -31l14 -10" strokeWidth="1.3" />
              <path
                d="M-6 -42h37M-6 -37h23M-30 -17h35 M16 -17h15 M-30 -7h26 M18 -7h13 M-30 3h31 M14 3h17 M-30 21h19 M10 21h21"
                strokeWidth="2.4"
              />
              <path d="M-30 -26h61 M-30 12h61" strokeDasharray="2 2" strokeWidth=".8" />
              <path d="M-29 38h59" strokeDasharray="2 1 3 2 1 2 1 2" strokeWidth="10" opacity=".7" />
            </g>
            <g className="va-beam">
              <path d="M-90 -13H72l22 23H-72Z" fill="url(#va-ray)" opacity=".2" />
              <ellipse rx="126" ry="13" fill="url(#va-glow)" />
              <rect x="-156" y="-1" width="312" height="1.8" fill="url(#va-ray)" />
              {[-43, 43].map((x) => (
                <g key={x}>
                  <circle cx={x} r="16" fill="url(#va-glow)" />
                  <circle cx={x} r="2.4" fill="white" />
                </g>
              ))}
            </g>
          </g>
        </g>
      </g>
    </svg>
  )
}
