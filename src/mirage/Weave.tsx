import { useEffect, useRef } from 'react'

const { sin, cos, PI, abs, exp } = Math
const TAU = 2 * PI

// A bundle of fine strands follows a twisted elliptical track. The projection
// of the cross section reverses as each fold passes the viewer.
function paint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  outro: boolean,
  drift: number,
) {
  const portrait = w / h < 0.93
  const rx = portrait ? w * 0.575 : Math.min(w * 0.365, h * 0.72)
  const ry = portrait ? h * 0.395 : h * 0.409
  const cx = w * 0.5 + drift * rx * 0.018,
    cy = h * (portrait ? 0.469 : 0.47)
  const step = portrait ? 216 : 320
  const t = time * 0.49 + 0.9 + drift * 0.28
  const width = Math.min(1.22, Math.max(0.63, w / 1250))
  ctx.clearRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'source-over'
  const colors = ctx.createLinearGradient(0, h * 0.74, w, h * 0.1)
  colors.addColorStop(0, '#adc7e9')
  colors.addColorStop(0.22, '#ffd4ad')
  colors.addColorStop(0.45, '#c5d7ed')
  colors.addColorStop(0.69, '#aac5e8')
  colors.addColorStop(0.87, '#edcfb5')
  colors.addColorStop(1, '#ffe2c0')
  ctx.strokeStyle = colors
  const path = []
  for (let i = 0; i <= step; i++) {
    const u = i / step,
      a = u * TAU
    if (outro) {
      const wave = sin(1.98 * a - t * 0.6 + 0.5),
        twist = cos(a * 2 + t * 0.43)
      path.push({
        x: w * (u * 1.21 - 0.105),
        y: h * (0.249 + wave * 0.049 + 0.057 * sin(a - t)),
        dx: w * 0.041 * wave,
        dy: h * 0.122 * twist,
        bx: 0,
        by: h * 0.036 * sin(3.2 * a + t * 0.45),
        phase: a * 2.5 - t * 0.62,
      })
    } else {
      const wave = 3 * a - t * 0.65 - 1.53
      const twist = 0.63 + 0.387 * cos(wave + 0.75 * sin(2 * a + t * 0.43))
      const shape =
        1 + 0.096 * cos(wave + 0.2) + 0.067 * sin(2 * a + t * 0.51) + 0.022 * sin(5 * a - t * 0.34)
      const x = cos(a),
        y = sin(a)
      const bend = 0.105 * sin(wave + t * 0.15)
      path.push({
        x: cx + rx * (x * shape + 0.05 * sin(2 * a + t)),
        y: cy + ry * (y * (shape + 0.056 * sin(a + t * 0.45)) + 0.035 * cos(2 * a - t)),
        dx: rx * (x * 0.262 * twist - y * bend),
        dy: ry * (y * 0.27 * twist + x * bend),
        bx: rx * 0.076 * cos(a + 0.65) * sin(3 * a + t * 0.48),
        by: ry * 0.094 * sin(a + 0.65) * sin(3 * a + t * 0.48),
        phase: 3 * a - t * 0.87 + 0.56 * cos(a + t * 0.38),
      })
    }
  }
  const samples = path.map((p) => ({ ...p, cosine: cos(p.phase), sine: sin(p.phase) }))
  function strand(v: number, shine: number, thin: boolean) {
    const s = sin(v * PI * 0.82),
      bend = v * 0.41 + s * 0.59
    const c = cos(v * 4.7 + t * 0.22),
      d = sin(v * 4.7 + t * 0.22)
    ctx.beginPath()
    for (let i = 0; i <= step; i++) {
      const p = samples[i]
      const r = v + (c * p.cosine + d * p.sine) * 0.122
      ctx.lineTo(p.x + p.dx * r + p.bx * bend, p.y + p.dy * r + p.by * bend)
    }
    ctx.globalAlpha = shine * (outro ? 0.97 : 0.81)
    ctx.lineWidth = thin ? 0.9 * width : 2.75 * width
    ctx.stroke()
  }
  for (let j = -80; j <= 80; j++) {
    const v = j / 80
    const shade = 0.5 + 0.5 * cos(10 * v + 0.66 * sin(t + 0.5))
    const density = 0.059 + 0.317 * shade ** 4 + 0.114 * exp(-((abs(v) - 0.91) ** 2) * 240)
    strand(v, density, false)
  }
  for (let j = -31; j <= 31; j++) {
    const v = j / 25
    strand(v, abs(v) > 1 ? 0.155 : 0.17 + 0.21 * (0.5 + 0.5 * sin(j * 14.37)), true)
  }
  for (let side = -1; side <= 1; side += 2) {
    // A travelling specular edge with a softer halo behind it.
    for (const [size, brightness] of [
      [8, 0.025],
      [3, 0.071],
      [0.88, 0.43],
    ]) {
      ctx.beginPath()
      for (const p of path) {
        const v = side * (0.83 + 0.17 * cos(p.phase + t * 0.81))
        ctx.lineTo(p.x + p.dx * v + p.bx * 0.71 * side, p.y + p.dy * v + p.by * 0.71 * side)
      }
      ctx.lineWidth = size * width
      ctx.globalAlpha = brightness
      ctx.stroke()
    }
  }
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 380; i++) {
    const n = (i * 0.61803398875 + time * (0.024 + 0.003 * sin(i * 3))) % 1
    const k = Math.floor(n * step),
      r = n * step - k
    const p = path[k],
      q = path[k + 1],
      v = sin(i * 129.31) * 0.29 + 0.935
    const side = outro ? (i % 2 ? 1 : -1) : p.dx * (cx - p.x) + p.dy * (cy - p.y) > 0 ? 1 : -1
    const x =
      p.x +
      (q.x - p.x) * r +
      (p.dx + (q.dx - p.dx) * r) * side * v +
      p.bx * 0.75 * side +
      sin(i * 8.23) * 19
    const y =
      p.y +
      (q.y - p.y) * r +
      (p.dy + (q.dy - p.dy) * r) * side * v +
      p.by * 0.75 * side +
      sin(i * 7.252) * 17
    const energy = (0.5 + 0.5 * sin(i * 11.55 + t * 3)) ** 2
    const rad = (0.4 + energy * 0.98) * width
    ctx.fillStyle = i % 3 ? '#c1defe' : '#ffdcbd'
    ctx.globalAlpha = 0.1 + energy * 0.76
    ctx.beginPath()
    ctx.arc(x, y, rad, 0, TAU)
    ctx.fill()
    if (energy > 0.36) {
      for (const [s, a] of [
        [2.2, 0.13],
        [4, 0.05],
      ]) {
        ctx.globalAlpha = energy * a
        ctx.beginPath()
        ctx.arc(x, y, rad * s, 0, TAU)
        ctx.fill()
      }
    }
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

export function Grain() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    const map = ctx.createImageData(512, 512)
    let seed = 53
    for (let i = 0; i < map.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const v = seed >>> 24
      map.data[i] = map.data[i + 1] = map.data[i + 2] = v
      map.data[i + 3] = seed >>> 20 === 0 ? 86 : 8
    }
    ctx.putImageData(map, 0, 0)
  }, [])
  return <canvas aria-hidden="true" ref={ref} className="orbit-grain" width="512" height="512" />
}

export function Weave({ outro = false, paused }: { outro?: boolean; paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const state = useRef({ time: 0, drift: 0 })
  useEffect(() => {
    const el = ref.current!,
      ctx = el.getContext('2d')
    if (!ctx) return
    let running = false,
      raf = 0,
      last = 0,
      target = 0
    const clock = state.current
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el
      if (!w || !h) return
      const scale = Math.min(2, Math.max(1, window.devicePixelRatio), 1800 / Math.max(w, h))
      el.width = Math.round(w * scale)
      el.height = Math.round(h * scale)
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      paint(ctx, w, h, clock.time, outro, clock.drift)
    }
    const tick = (now: number) => {
      if (!running || document.hidden || paused) return
      if (now - last >= 32) {
        clock.time += Math.min(64, now - last) * 0.001
        last = now
        clock.drift += (target - clock.drift) * 0.061
        paint(ctx, el.clientWidth, el.clientHeight, clock.time, outro, clock.drift)
      }
      raf = requestAnimationFrame(tick)
    }
    function restart() {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(tick)
    }
    const visible = new IntersectionObserver(([entry]) => {
      running = entry.isIntersecting
      restart()
    })
    const observer = new ResizeObserver(resize)
    const move = (e: PointerEvent) => {
      target = (e.clientX / innerWidth - 0.5) * 2
    }
    visible.observe(el)
    observer.observe(el)
    window.addEventListener('pointermove', move)
    document.addEventListener('visibilitychange', restart)
    return () => {
      visible.disconnect()
      observer.disconnect()
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', move)
      document.removeEventListener('visibilitychange', restart)
    }
  }, [paused, outro])
  return <canvas className="orbit-weave" ref={ref} aria-hidden="true" />
}
