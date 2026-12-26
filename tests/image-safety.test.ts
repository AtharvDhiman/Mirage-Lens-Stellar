import { afterEach, describe, expect, it, vi } from 'vitest'
import { getEventListeners } from 'node:events'
import { readFileSync } from 'node:fs'
import { decode, header, pixels } from '../src/scan/images'
import { recognize } from '../src/scan/reader'

const png = Uint8Array.from(readFileSync('fixtures/ocr/A.png'))
const jpeg = Uint8Array.from(readFileSync('fixtures/ocr/F.jpg'))
afterEach(() => vi.unstubAllGlobals())

describe('Image preflight', () => {
  it('applies the compressed byte limit even when the picker is bypassed', async () => {
    const oversized = new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'image.png')
    const read = vi.spyOn(oversized, 'arrayBuffer')
    await expect(decode(oversized, 0)).rejects.toThrow('4 MiB')
    expect(read).not.toHaveBeenCalled()
  })

  it('rejects partial files after otherwise valid dimensions, before opening a bitmap', async () => {
    const bitmap = vi.fn()
    vi.stubGlobal('createImageBitmap', bitmap)
    for (const part of [png.slice(0, -12), png.slice(0, -1), jpeg.slice(0, -2), jpeg.slice(0, -1)]) {
      await expect(decode(new File([part], 'photo', { type: 'image/png' }), 0)).rejects.toThrow(
        'complete PNG or JPEG',
      )
    }
    expect(bitmap).not.toHaveBeenCalled()
  })

  it('checks the PNG payload bounds and detects animation markers before decoding', () => {
    const partial = png.slice()
    const offset = Buffer.from(png).indexOf('IDAT')
    expect(offset).toBeGreaterThan(32)
    new DataView(partial.buffer).setUint32(offset - 4, png.length)
    expect(() => header(partial.buffer)).toThrow('complete PNG')
    const animated = png.slice()
    animated.set(Buffer.from('acTL'), offset)
    expect(() => header(animated.buffer)).toThrow('still image')
  })

  it('ignores a JPEG end marker inside length-delimited metadata and accepts a padded JPEG', () => {
    const prefix = [0xff, 0xd8, 0xff, 0xe1, 0, 4, 0xff, 0xd9]
    const incomplete = Uint8Array.from([...prefix, ...jpeg.slice(2, -2)])
    expect(() => header(incomplete.buffer)).toThrow('complete PNG or JPEG')
    const padded = Uint8Array.from([...prefix, ...jpeg.slice(2), 0])
    expect(header(padded.buffer)).toEqual({ w: 900, h: 392 })
  })

  it('closes the decoded bitmap on a size mismatch or unavailable drawing surface', async () => {
    const file = new File([png], 'photo.png')
    const source = { width: 901, height: 392, close: vi.fn() }
    vi.stubGlobal('createImageBitmap', async () => source)
    await expect(decode(file, 0)).rejects.toThrow('differs from its header')
    source.width = 900
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) })
    await expect(decode(file, 0)).rejects.toThrow('smaller PNG')
    expect(source.close).toHaveBeenCalledTimes(2)
  })
})

function surface(toBlob: HTMLCanvasElement['toBlob']) {
  return { width: 180, height: 45, toBlob } as HTMLCanvasElement
}

function localWorker(mode: 'normal' | 'error' | 'messageerror' | 'post' = 'normal') {
  const terminate = vi.fn()
  const actions: string[] = []
  const worker = {
    terminate,
    onerror: null as ((e: Event) => void) | null,
    onmessageerror: null as ((e: Event) => void) | null,
    onmessage: null as ((e: { data: unknown }) => void) | null,
    postMessage: ({ action }: { action: string }) => {
      actions.push(action)
      if (mode === 'post') throw Error('Worker stopped')
      if (mode === 'error') return worker.onerror?.(new Event('error'))
      if (mode === 'messageerror') return worker.onmessageerror?.(new Event('messageerror'))
      worker.onmessage?.({
        data: { action, status: 'resolve', data: { text: 'Order', confidence: 91 } },
      })
    },
  }
  const create = vi.fn()
  vi.stubGlobal('document', { baseURI: 'https://example.test/stellar/' })
  vi.stubGlobal(
    'Worker',
    class {
      constructor(url: string) {
        create(url)
        return worker
      }
    },
  )
  return { worker, actions, create }
}

describe('Reader lifecycle', () => {
  it('skips an already cancelled page before starting the worker', async () => {
    const { create } = localWorker()
    const signal = AbortSignal.abort()
    await expect(recognize(surface(vi.fn()), signal, vi.fn())).rejects.toBe(signal.reason)
    expect(create).not.toHaveBeenCalled()
  })

  it.each(['error', 'messageerror', 'post'] as const)(
    'removes callbacks and abort listeners after a worker %s failure',
    async (mode) => {
      const { worker } = localWorker(mode)
      const { signal } = new AbortController()
      await expect(recognize(surface(vi.fn()), signal, vi.fn())).rejects.toThrow()
      expect(worker.terminate).toHaveBeenCalledOnce()
      expect(worker.onmessage).toBeNull()
      expect(worker.onerror).toBeNull()
      expect(worker.onmessageerror).toBeNull()
      expect(getEventListeners(signal, 'abort')).toHaveLength(0)
    },
  )

  it('cancels during encoding even when the browser delays the callback', async () => {
    const { worker, actions } = localWorker()
    const run = new AbortController()
    let late!: BlobCallback
    const c = surface((done) => {
      late = done
      run.abort()
    })
    await expect(recognize(c, run.signal, vi.fn())).rejects.toBeInstanceOf(DOMException)
    const read = vi.fn()
    late({ arrayBuffer: read } as unknown as Blob)
    expect(read).not.toHaveBeenCalled()
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(actions).not.toContain('recognize')
    expect(getEventListeners(run.signal, 'abort')).toHaveLength(0)
  })

  it('still encodes ordinary crops without a signal and finishes a successful page locally', async () => {
    const { worker, create } = localWorker()
    const { signal } = new AbortController()
    const c = surface((done) => done(new Blob(['ok'])))
    expect(await pixels(c)).toEqual(new TextEncoder().encode('ok'))
    await expect(recognize(c, signal, vi.fn())).resolves.toMatchObject({ page: { text: 'Order' } })
    expect(new URL(create.mock.calls[0][0]).origin).toBe('https://example.test')
    expect(worker.terminate).toHaveBeenCalledOnce()
    expect(getEventListeners(signal, 'abort')).toHaveLength(0)
  })
})
