import type { Page } from 'tesseract.js'
import { pixels } from './images'
import { badgeCrop, findBadges, readBadge } from './badge'
import { boostInk } from './ink'
import { receiptContext, withExtraClues, type Context } from './receipt-context'

function enhancedCopy(input: HTMLCanvasElement, nativeSize = false) {
  const { width, height } = input
  const pixels = input.getContext('2d')!.getImageData(0, 0, width, height)
  boostInk(pixels.data, width, height)
  const flat = document.createElement('canvas')
  flat.width = width
  flat.height = height
  flat.getContext('2d')!.putImageData(pixels, 0, 0)
  if (nativeSize) return flat
  const scale = Math.min(1.85, Math.sqrt(2_800_000 / (width * height)))
  const work = document.createElement('canvas')
  work.width = Math.round(width * scale)
  work.height = Math.round(height * scale)
  work.getContext('2d')!.drawImage(flat, 0, 0, work.width, work.height)
  flat.width = 0
  return work
}

// Clear scratch canvases as soon as encoding ends. The caller owns the original.
async function encodeCopy(copy: HTMLCanvasElement, signal: AbortSignal) {
  try {
    return await pixels(copy, signal)
  } finally {
    copy.width = 0
  }
}

// A faded activity list may look like scattered punctuation in block OCR.
// Never replace an existing status, a disputed line or a Stellar receipt.
const protectedText =
  /\b(?:stellar|xlm|usdc|wallet|transaction hash|installment|invoice|sub ?total|cash|change|dispute\w*|revers\w*|refund\w*|chargeback|pending|rejected|denied|failed|voided|cancelled|canceled|reimbursement|approved|g[a-z2-7]{55}|[a-f0-9]{64})\b/i

type Reading = Pick<Page, 'text' | 'confidence'>
export function tryActivityRead(page: Reading, clues?: Context) {
  return (
    page.confidence < 55 &&
    page.text.split('\n').filter((line) => line.trim()).length >= 3 &&
    !clues?.operation &&
    !clues?.badge &&
    !clues?.stage &&
    !clues?.history &&
    !clues?.refund &&
    !clues?.change &&
    !protectedText.test(page.text)
  )
}

export function recoveredActivity(retry: Reading) {
  if (
    !(retry.confidence >= 85) ||
    protectedText.test(retry.text) ||
    !/\b(?:payment processor|payment processing|host|platform) fees?\b/i.test(retry.text) ||
    !/\bpaid by\b/i.test(retry.text) ||
    !/\breceived by\b/i.test(retry.text)
  )
    return
  const clues = receiptContext(retry.text)
  if (
    !clues.operation &&
    !clues.refund &&
    !clues.change &&
    clues.history === 'No refund visible' &&
    (clues.activity?.movements ?? 0) >= 2
  )
    return clues
}

// The pinned Tesseract.js 7 worker protocol allows immediate cancellation,
// including during startup, before createWorker() would expose terminate().
export async function recognize(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  progress: (status: string) => void,
): Promise<{ page: Page; signals?: Context }> {
  signal.throwIfAborted()
  const assets = new URL(import.meta.env.BASE_URL + 'ocr/', document.baseURI).href
  const worker = new Worker(assets + 'worker.min.js')
  let unavailable = false
  async function send<T>(action: string, payload: unknown): Promise<T> {
    signal.throwIfAborted()
    if (unavailable) throw Error('Reader unavailable')
    let stop: (() => void) | undefined
    try {
      return await new Promise<T>((resolve, reject) => {
        stop = () => reject(signal.reason)
        signal.addEventListener('abort', stop, { once: true })
        worker.onerror = worker.onmessageerror = (event: Event) => {
          event.preventDefault()
          unavailable = true
          reject(Error('Reader unavailable'))
        }
        worker.onmessage = ({ data: message }) => {
          if (signal.aborted) return
          if (message?.status === 'progress') {
            if (message.data?.status === 'recognizing text')
              progress('Reading text · ' + Math.round(100 * message.data.progress) + '%')
            return
          }
          if (message?.action !== action) return
          if (message.status === 'resolve') resolve(message.data)
          else reject(Error('Could not read this page.'))
        }
        worker.postMessage({ workerId: 'local', jobId: action, action, payload })
      })
    } finally {
      if (stop) signal.removeEventListener('abort', stop)
      worker.onerror = null
      worker.onmessageerror = null
      worker.onmessage = null
    }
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
    const image = await pixels(canvas, signal)
    const read = () =>
      send<Page>('recognize', { image, options: {}, output: { text: true, blocks: true } })
    let page = await read()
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
        if (score(retry) > score(page)) page = retry
      } catch {
        signal.throwIfAborted()
      }
    }
    // A high-contrast pass can supply missing keyword hints. It has no path to
    // the row parser, transaction references, confidence scores or totals.
    let signals: Context | undefined = page.text.trim() ? receiptContext(page.text) : undefined
    const area = canvas.width * canvas.height
    if (
      canvas.height >= 420 &&
      area <= 2_800_000 &&
      !signals?.operation &&
      (page.text.split('\n').length >= 6 || !signals) &&
      !/\b(?:xlm|usdc)\b/i.test(page.text) &&
      (!signals?.change || !signals.refund || !signals.paid)
    ) {
      try {
        progress('Checking faint receipt keywords…')
        await send('setParameters', { params: { tessedit_pageseg_mode: '6', user_defined_dpi: '300' } })
        const extra = await send<Pick<Page, 'text'>>('recognize', {
          image: await encodeCopy(enhancedCopy(canvas), signal),
          options: {},
          output: { text: true, blocks: false },
        })
        if (extra.text.trim()) signals = withExtraClues(signals, extra.text)
      } catch {
        signal.throwIfAborted()
      }
    }
    // Re-read the text in small status labels that block OCR can miss.
    // No image colour, status label or derived hint can change the underlying claim.
    if (
      !signals?.history &&
      !signals?.operation &&
      area <= 2_800_000 &&
      canvas.width >= 280 &&
      canvas.height >= 90 &&
      (canvas.width > canvas.height * 1.5 ||
        /\b(?:submitted by|reimbursement|refund status|status of refund)\b/i.test(page.text))
    ) {
      try {
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
        const boxes = findBadges(data.data, data.width, data.height)
        if (boxes.length === 1) {
          progress('Reading the status label…')
          await send('setParameters', {
            params: { tessedit_pageseg_mode: '7', user_defined_dpi: '300' },
          })
          const alt = await send<Pick<Page, 'text' | 'confidence'>>('recognize', {
            image: await encodeCopy(badgeCrop(canvas, boxes[0]), signal),
            options: {},
            output: { text: true, blocks: true },
          })
          const badge = readBadge(alt.text, alt.confidence)
          if (badge)
            signals = {
              ...(signals ?? receiptContext('')),
              badge,
              labelCrop: { ...boxes[0], confidence: alt.confidence, text: alt.text.trim() },
            }
        }
      } catch {
        signal.throwIfAborted()
      }
    }
    // Keep the entire alternate reading together, including its line boxes.
    // Native dimensions map each recovered line back to the original pixels.
    if (
      canvas.width > canvas.height &&
      canvas.height >= 420 &&
      area <= 2_800_000 &&
      tryActivityRead(page, signals)
    ) {
      try {
        progress('Checking faint activity lines…')
        await send('setParameters', { params: { tessedit_pageseg_mode: '6', user_defined_dpi: '250' } })
        const retry = await send<Page>('recognize', {
          image: await encodeCopy(enhancedCopy(canvas, true), signal),
          options: {},
          output: { text: true, blocks: true },
        })
        const recovered = recoveredActivity(retry)
        if (recovered && retry.blocks?.length) {
          page = retry
          signals = recovered
        }
      } catch {
        signal.throwIfAborted()
      }
    }
    signal.throwIfAborted()
    return { page, signals }
  } finally {
    worker.terminate()
  }
}
