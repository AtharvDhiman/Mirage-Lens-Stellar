import { useEffect, useRef } from 'react'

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
