import type { Page } from 'tesseract.js'
import { pixels } from './images'

// The pinned Tesseract.js 7 worker protocol allows immediate cancellation,
// including during startup, before createWorker() would expose terminate().
export async function recognize(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  progress: (status: string) => void,
): Promise<Page> {
  const assets = new URL(import.meta.env.BASE_URL + 'ocr/', document.baseURI).href
  const worker = new Worker(assets + 'worker.min.js')
  function send<T>(action: string, payload: unknown): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      signal.throwIfAborted()
      const stop = () => reject(signal.reason)
      signal.addEventListener('abort', stop, { once: true })
      worker.onerror = (event) => {
        event.preventDefault()
        reject(Error('Reader unavailable'))
      }
      worker.onmessage = ({ data: message }) => {
        if (message.status === 'progress') {
          if (message.data.status === 'recognizing text')
            progress('Reading text · ' + Math.round(100 * message.data.progress) + '%')
          return
        }
        if (message.action !== action) return
        signal.removeEventListener('abort', stop)
        if (message.status === 'resolve') resolve(message.data)
        else reject(Error('Could not read this page.'))
      }
      worker.postMessage({ workerId: 'local', jobId: action, action, payload })
    })
  }
  try {
    progress('Opening local reader…')
    await send('load', { options: { lstmOnly: true, corePath: assets } })
    progress('Loading English…')
    await send('loadLanguage', {
      langs: 'eng',
      options: { langPath: assets, cacheMethod: 'none', gzip: true, lstmOnly: true },
    })
    await send('initialize', { langs: 'eng', oem: 1, config: {} })
    await send('setParameters', { params: { tessedit_pageseg_mode: '6', user_defined_dpi: '250' } })
    const image = await pixels(canvas)
    const read = () =>
      send<Page>('recognize', { image, options: {}, output: { text: true, blocks: true } })
    const page = await read()
    // Narrow receipts with faint or widely spaced columns can defeat single-block layout.
    // Use one alternate segmentation on the same pixels. Keep boxes and text from one pass.
    if (
      canvas.height > canvas.width &&
      canvas.width * canvas.height <= 4000000 &&
      (page.confidence < 72 || page.text.trim().length < 12)
    ) {
      progress('Checking faint text…')
      try {
        await send('setParameters', { params: { tessedit_pageseg_mode: '11' } })
        const retry = await read()
        const score = (p: Page) =>
          Math.sqrt(p.text.replace(/[^a-z0-9]/gi, '').length) * Math.max(p.confidence, 1)
        if (score(retry) > score(page)) return retry
      } catch {
        signal.throwIfAborted()
      }
    }
    return page
  } finally {
    worker.terminate()
  }
}
