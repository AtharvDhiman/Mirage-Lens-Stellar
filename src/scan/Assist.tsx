import { useEffect, useRef, useState } from 'react'
import { pixels } from './images'
import type { Row } from './claims'

export function Assist({ row, crop }: { row: Row; crop: () => HTMLCanvasElement | null }) {
  const active = useRef<Worker | null>(null)
  const timeout = useRef<number>(0)
  const [progress, setProgress] = useState('')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [consent, setConsent] = useState(false)
  const unclear = row.claim.status === 'Unclear' || row.confidence < 85
  function release() {
    active.current?.terminate()
    active.current = null
    window.clearTimeout(timeout.current)
  }
  useEffect(() => release, [])
  if (!unclear || !row.bbox || !/(xlm|usdc|refund|paid|sent|received|credited)/i.test(row.raw))
    return null
  function stop(problem: string) {
    release()
    setProgress('')
    setError(problem)
  }
  async function ask() {
    const canvas = crop()
    if (!canvas || active.current || !consent) return
    setError('')
    setProgress('Opening private worker…')
    try {
      const w = new Worker(new URL('./vision.worker.ts', import.meta.url), { type: 'module' })
      active.current = w
      timeout.current = window.setTimeout(
        () => stop('Timed out. Check manually or retry.'),
        6 * 60 * 1000,
      )
      w.onmessage = ({ data }) => {
        if (active.current !== w) return
        if (data.progress) setProgress(data.progress)
        else {
          stop(data.problem ?? '')
          if (data.result) setAnswer(data.result)
        }
      }
      w.onerror = (e) => {
        e.preventDefault()
        if (active.current === w) stop('AI unavailable here. Check this line manually.')
      }
      const bytes = await pixels(canvas)
      if (active.current === w) w.postMessage({ image: bytes.buffer, line: row.raw }, [bytes.buffer])
    } catch {
      stop('Could not review this image. Use the original crop.')
    }
  }
  return (
    <details className="scan-ai">
      <summary>Ask QVAC VisionPsy2 about this status</summary>
      <p>
        VisionPsy2 uses the crop and original OCR text to read a status phrase on your device. This
        second reading can be wrong and never changes any payment amount.
      </p>
      <p>
        Allow a 358 MB download from Hugging Face plus up to 17 MB from this site. Use Wi-Fi, a recent
        browser with WebAssembly SIMD and about 2 GB of free memory. Runs on CPU and can take several
        minutes per request.
      </p>
      {answer ? (
        <p role="status">
          <b>VisionPsy2 490M · {answer}</b>
          <br />
          OCR · {row.claim.status}. {answer !== row.claim.status ? 'Readers disagree. ' : ''}Check the
          original before editing. Nothing changed automatically.
        </p>
      ) : progress ? (
        <>
          <p role="status">{progress}</p>
          <button type="button" onClick={() => stop('AI stopped.')}>
            Stop AI review
          </button>
        </>
      ) : (
        <>
          <label>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{' '}
            Allow this model download for this line
          </label>
          <button type="button" disabled={!consent} onClick={() => void ask()}>
            Review this crop locally
          </button>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </details>
  )
}
