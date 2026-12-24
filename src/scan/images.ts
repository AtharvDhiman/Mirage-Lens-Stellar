const MiB = 1024 * 1024

export function validateBatch(existing: File[], incoming: File[]) {
  if (!incoming.length) throw Error('Choose a PNG or JPEG.')
  if (existing.length + incoming.length > 12) throw Error('Use at most 12 images.')
  if (incoming.some((f) => f.size > 4 * MiB)) throw Error('Each image must be 4 MiB or smaller.')
  if ([...existing, ...incoming].reduce((size, file) => size + file.size, 0) > 32 * MiB)
    throw Error('Use at most 32 MiB in total.')
}

function validateSize(w: number, h: number) {
  if (!w || !h || w * h > 8_000_000 || w > 16384 || h > 16384)
    throw Error('Use a readable image up to 8 MP and 16,384 pixels on each side.')
  return { w, h }
}

// Reject oversized images before decoding, including progressive JPEGs.
export function header(data: ArrayBuffer) {
  const bytes = new Uint8Array(data)
  const view = new DataView(data)
  if (
    bytes.length >= 33 &&
    view.getUint32(0) === 0x89504e47 &&
    view.getUint32(4) === 0x0d0a1a0a &&
    view.getUint32(8) === 13 &&
    view.getUint32(12) === 0x49484452
  ) {
    for (let p = 33; p + 12 <= data.byteLength; p += view.getUint32(p) + 12) {
      const type = view.getUint32(p + 4)
      if (type === 0x6163544c) throw Error('Use a still image.')
      if (type === 0x49444154) return validateSize(view.getUint32(16), view.getUint32(20))
    }
  }
  if (bytes[0] === 255 && bytes[1] === 216) {
    let p = 2
    while (p + 8 < bytes.length && bytes[p] === 255) {
      while (bytes[p] === 255) p++
      const marker = bytes[p++]
      if (p + 7 > bytes.length || marker === 0xda || marker === 0xd9) break
      const size = view.getUint16(p)
      if (size < 2 || size + p > bytes.length) break
      if ([0xc0, 0xc1, 0xc2].includes(marker) && size >= 8) {
        return validateSize(view.getUint16(p + 5), view.getUint16(p + 3))
      }
      p += size
    }
  }
  throw Error('Use a complete PNG or JPEG. Other formats are unsupported.')
}

export async function decode(file: File, rotation: number) {
  const expected = header(await file.arrayBuffer())
  let source: ImageBitmap
  try {
    source = await createImageBitmap(file)
  } catch {
    throw Error('Image did not decode. Try a new PNG or JPEG.')
  }
  try {
    const { w, h } = validateSize(source.width, source.height)
    if (!((expected.w === w && expected.h === h) || (expected.w === h && expected.h === w)))
      throw Error('The decoded image differs from its header.')
    const canvas = document.createElement('canvas')
    canvas.width = rotation % 2 === 0 ? w : h
    canvas.height = rotation % 2 === 0 ? h : w
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.translate(canvas.width / 2, canvas.height / 2)
    ctx.rotate((rotation * Math.PI) / 2)
    ctx.drawImage(source, -w / 2, -h / 2)
    return canvas
  } finally {
    source.close()
  }
}

export async function pixels(canvas: HTMLCanvasElement) {
  const data = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Image could not be opened.'))), 'image/png'),
  )
  return new Uint8Array(await data.arrayBuffer())
}
