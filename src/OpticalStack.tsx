import { useEffect, useRef } from 'react'

// Each element has two curved surfaces. The three cool elements focus the
// light from the warm pair onto a single point just inside the final glass.
const elements = [
  [125, 126, 36, 71, 5],
  [184, 117, 41, 81, 18],
  [251, 105, 33, 68, 5],
  [313, 95, 42, 82, 14],
  [375, 86, 35, 69, 5],
]
function draw(ctx: CanvasRenderingContext2D, shift: number) {
  ctx.clearRect(0, 0, 500, 210)
  function stroke(x: number, y: number, endX: number, endY: number) {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(endX, endY)
    ctx.stroke()
  }
  function rays(intensity: number) {
    const beam = ctx.createLinearGradient(0, 0, 490, 0)
    beam.addColorStop(0, '#edc8a7')
    beam.addColorStop(0.4, '#f2dbbf')
    beam.addColorStop(0.63, '#e4e7ef')
    beam.addColorStop(1, '#c2d8ea')
    ctx.strokeStyle = beam
    const focalX = 366 + shift
    const focalY = 87 - shift * 0.16
    for (let i = -10; i <= 10; i++) {
      ctx.globalAlpha = intensity * (i === 0 ? 2.5 : 1)
      ctx.lineWidth = i === 0 ? 0.95 : 0.68
      ctx.beginPath()
      ctx.moveTo(12 + i * 0.9, 145 + i * 5.55)
      ctx.lineTo(120 + i * 0.9, 127 + i * 5.55)
      ctx.lineTo(190 + i * 0.75, 116 + i * 4.1)
      ctx.lineTo(focalX, focalY)
      ctx.lineTo(488 + i * 0.48, 67 + i * 3)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    // The cone brightens as the rays meet, then opens up beyond the last lens.
    const glow = ctx.createLinearGradient(190, 0, 488, 0)
    glow.addColorStop(0, '#edc8a700')
    glow.addColorStop((focalX - 190) / 298, '#efeff145')
    glow.addColorStop(1, '#c2d8ea00')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.moveTo(190, 75)
    ctx.lineTo(focalX, focalY)
    ctx.lineTo(488, 97)
    ctx.lineTo(488, 37)
    ctx.lineTo(focalX, focalY)
    ctx.lineTo(190, 157)
    ctx.fill()
  }
  rays(0.19)
  elements.forEach(([origin, y, w, h, gap], index) => {
    const warm = index < 2
    const offset = (index - 2) * shift * 0.35
    ctx.save()
    ctx.translate(origin + offset, y - offset * 0.16)
    ctx.rotate(-0.16)
    const edge = warm ? '#edc8a7' : '#c2d8ea'
    const rim = ctx.createLinearGradient(-w, -h, w, h)
    for (const [stop, color] of [
      [0, edge],
      [0.13, '#ffffff'],
      [0.37, edge + '58'],
      [0.58, '#dee8ef28'],
      [0.82, edge],
      [1, '#ffffff'],
    ] as const)
      rim.addColorStop(stop, color)
    function lens(x: number, r: number, front: boolean) {
      ctx.save()
      ctx.translate(x, 0)
      ctx.scale(w * r, h * r)
      const glass = ctx.createRadialGradient(-0.43, -0.27, 0.01, -0.03, 0.01, 1.01)
      const colors = warm
        ? ['#f9e3cd88', '#a77d5e5e', '#201c1bd6', '#deb48d92']
        : ['#dfecf480', '#8295aa6b', '#191a1edd', '#a9c2d7b3']
      for (const [i, a] of [0, 0.46, 0.8, 1].entries()) glass.addColorStop(a, colors[i])
      ctx.globalAlpha = front ? 0.88 : 0.52
      ctx.fillStyle = glass
      ctx.beginPath()
      ctx.arc(0, 0, 1, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
      ctx.beginPath()
      ctx.ellipse(x, 0, w * r, h * r, 0, 0, Math.PI * 2)
      ctx.strokeStyle = rim
      ctx.lineWidth = front ? 1.25 : 0.85
      ctx.stroke()
    }
    lens(-gap / 2, 1, false)
    lens(gap / 2, 1, true)
    ctx.lineWidth = 0.5
    for (const dx of [-gap / 2 + 2, gap / 2 - 1.8, gap / 2 - 4.5]) {
      ctx.beginPath()
      ctx.ellipse(dx, 0, w - 1, h - 3, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.strokeStyle = edge + '99'
    if (index === 1 || index >= 3) {
      for (let tick = -32; tick <= 32; tick++) {
        const a = (tick * Math.PI) / 64,
          x = Math.cos(a),
          t = Math.sin(a)
        const length = tick % 8 === 0 ? 10 : 5
        stroke(gap / 2 + x * (w + 1), t * (h + 1), gap / 2 + x * (w + length), t * (h + length))
      }
    }
    ctx.lineWidth = 1.3
    ctx.strokeStyle = '#ffffffe0'
    ctx.beginPath()
    ctx.ellipse(gap / 2, 0, w - 1, h - 1, 0, 3.65, 4.94)
    ctx.stroke()
    ctx.restore()
  })
  rays(0.16)
  ctx.lineWidth = 0.65
  ctx.strokeStyle = '#edc8a7ab'
  stroke(9, 145.5, 496, 66)
  for (let j = 0; j < 83; j++) {
    const x = 14 + j * 5.75
    stroke(x, 146 - 0.163 * (x - 9), x - 0.45, 145 - 0.163 * (x - 9) - (j % 5 === 0 ? 4 : 1.8))
  }
}

export default function OpticalStack() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const hero = canvas.closest<HTMLElement>('.intro')!
    let frame = 0,
      current = 0,
      target = 0
    // Limit downsampling on small screens so the fine rays stay continuous.
    const resize = new ResizeObserver(() => {
      const width = Math.round(canvas.clientWidth * Math.max(2, window.devicePixelRatio))
      if (!width) return
      canvas.width = width
      canvas.height = Math.round(width * 0.42)
      ctx.setTransform(width / 500, 0, 0, canvas.height / 210, 0, 0)
      draw(ctx, current)
    })
    resize.observe(canvas)
    function paint() {
      frame = 0
      if (hero.closest('.motion-off')) return
      current += (target - current) * 0.13
      if (Math.abs(target - current) > 0.04) frame = requestAnimationFrame(paint)
      else current = target
      draw(ctx!, current)
    }
    function move(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || hero.closest('.motion-off')) return
      const bounds = hero.getBoundingClientRect()
      target =
        event.type === 'pointerleave' ? 0 : ((event.clientX - bounds.left) / bounds.width - 0.5) * 22
      if (!frame) frame = requestAnimationFrame(paint)
    }
    hero.addEventListener('pointermove', move)
    hero.addEventListener('pointerleave', move)
    return () => {
      resize.disconnect()
      cancelAnimationFrame(frame)
      hero.removeEventListener('pointermove', move)
      hero.removeEventListener('pointerleave', move)
    }
  }, [])
  return (
    <span className="optics" aria-hidden="true">
      <canvas width={1500} height={630} ref={ref} />
      <svg viewBox="0 0 500 210" fill="none">
        <g transform="rotate(-9.27 250 106)" strokeWidth=".65">
          <ellipse
            className="calibration"
            cx="250"
            cy="106"
            rx="236"
            ry="93"
            stroke="var(--ice)"
            strokeDasharray=".85 7"
          />
          <path d="M14 95V117 M2 106H25 M485 95V117 M475 106H496" stroke="var(--pearl)" />
          <path
            className="laser"
            d="M8 106H499"
            stroke="white"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeDasharray="19 490"
          />
          <path
            className="laser"
            d="M8 106H499"
            stroke="white"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeDasharray=".1 509"
          />
          <circle className="aperture" cx="366" cy="106" r="7" fill="var(--pearl)" />
        </g>
      </svg>
    </span>
  )
}
