// Locate compact, tinted labels. Colour proposes a crop but never supplies its status.
export type Box = { x: number; y: number; width: number; height: number }
const labels = [
  'Paid',
  'Approved',
  'Pending',
  'Rejected',
  'Failed',
  'Reversed',
  'Refunded',
  'Processing',
  'Canceled',
  'Cancelled',
] as const
export function readBadge(text: string, confidence: number) {
  if (!Number.isFinite(confidence) || confidence < 75 || confidence > 100) return
  return labels.find((label) => label.toLowerCase() === text.trim().toLowerCase())
}
export type Badge = NonNullable<ReturnType<typeof readBadge>>

export function findBadges(rgba: Uint8ClampedArray, w: number, h: number): Box[] {
  if (
    !Number.isSafeInteger(w) ||
    !Number.isSafeInteger(h) ||
    w < 160 ||
    h < 72 ||
    w * h > 2800000 ||
    rgba.length !== 4 * w * h
  )
    return []
  const ink = new Uint8Array(w * h)
  for (let i = 0; i < ink.length; i++) {
    const r = rgba[i * 4],
      g = rgba[i * 4 + 1],
      b = rgba[i * 4 + 2]
    const hi = Math.max(r, g, b),
      lo = Math.min(r, g, b)
    if (hi >= 185 && lo >= 95 && hi - lo >= 17 && rgba[i * 4 + 3] >= 230) ink[i] = 1
  }
  const found: Box[] = []
  const q = new Int32Array(w * h)
  for (let i = 0; i < ink.length; i++) {
    if (!ink[i]) continue
    q[0] = i
    ink[i] = 0
    let used = 1,
      l = w,
      t = h,
      r = 0,
      b = 0
    function mark(k: number) {
      if (ink[k]) {
        q[used++] = k
        ink[k] = 0
      }
    }
    for (let j = 0; j < used; j++) {
      const k = q[j],
        x = k % w,
        y = (k - x) / w
      l = Math.min(l, x)
      t = Math.min(t, y)
      r = Math.max(r, x)
      b = Math.max(b, y)
      if (x > 0) mark(k - 1)
      if (x < w - 1) mark(k + 1)
      if (y > 0) mark(k - w)
      if (y < h - 1) mark(k + w)
    }
    const width = r - l + 1,
      height = b - t + 1,
      fill = used / (width * height)
    if (
      height < 13 ||
      height > 145 ||
      width < height * 1.6 ||
      width > height * 8 ||
      width > w * 0.5 ||
      fill < 0.56 ||
      fill > 0.985
    )
      continue
    found.push({ x: l, y: t, width, height })
    if (found.length > 3) return []
  }
  return found
}
export function badgeCrop(source: HTMLCanvasElement, box: Box) {
  const { x, y, width, height } = box
  const area = source.getContext('2d')!.getImageData(x, y, width, height)
  // Ignore rounded corners, then threshold relative to the local background.
  const data = area.data
  let bg = 0,
    dark = 255
  for (let i = 0; i < data.length; i += 4) {
    const lum = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >>> 8
    bg += lum
    dark = Math.min(dark, lum)
    data[i] = lum
  }
  const threshold = (bg / (width * height) + dark) * 0.5
  for (let i = 0; i < data.length; i += 4)
    data[i] = data[i + 1] = data[i + 2] = data[i] < threshold ? 0 : 255
  const tmp = document.createElement('canvas')
  tmp.width = width
  tmp.height = height
  tmp.getContext('2d')!.putImageData(area, 0, 0)
  const work = document.createElement('canvas')
  work.width = Math.round((width * 84) / height)
  work.height = 84
  work.getContext('2d')!.drawImage(tmp, 0, 0, work.width, work.height)
  return work
}
