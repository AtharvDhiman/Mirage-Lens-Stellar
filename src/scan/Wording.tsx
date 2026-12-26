import { useEffect, useRef, useState } from 'react'
import { reviewableWording, type Row } from './claims'
import { canReviewExternal } from './external-stage'

export function Wording({ row }: { row: Row }) {
  const worker = useRef<Worker | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const timer = useRef<number>(0)
  function reset() {
    worker.current?.terminate()
    worker.current = null
    window.clearTimeout(timer.current)
  }
  useEffect(() => reset, [])
  const external = row.claim.status === 'Other rail'
  if (
    !row.bbox ||
    !reviewableWording(row.raw) ||
    (external ? !canReviewExternal(row.raw) : row.claim.status !== 'Unclear' && row.confidence >= 85)
  )
    return null
  function finish(text: string) {
    reset()
    setMessage(text)
    setBusy(false)
  }
  function suggest() {
    if (worker.current) return
    setBusy(true)
    setMessage('')
    const failure = 'Local reader unavailable. Check the original line.'
    try {
      const w = new Worker(new URL('./wording.worker.ts', import.meta.url), { type: 'module' })
      worker.current = w
      w.onmessage = ({ data }) => {
        if (worker.current !== w) return
        if (!['Approved', 'Initiated', 'Failed', 'Reversed'].includes(data))
          finish('No reliable suggestion. Check the printed status and the ledger.')
        else
          finish(
            'Suggested status · ' +
              data +
              '. ' +
              (external
                ? 'External wording only. No Stellar match. '
                : row.claim.status === 'Unclear'
                  ? ''
                  : row.claim.status === data
                    ? 'OCR agrees. '
                    : 'OCR differs. ') +
              'Check the original before editing.',
          )
      }
      w.onerror = (e) => {
        e.preventDefault()
        if (worker.current === w) finish(failure)
      }
      timer.current = window.setTimeout(() => finish(failure), 10000)
      w.postMessage(row.raw)
    } catch {
      finish(failure)
    }
  }
  return (
    <div className="scan-wording">
      <button type="button" onClick={busy ? () => finish('Review stopped.') : suggest}>
        {busy ? 'Stop wording review' : 'Check unclear wording'}
      </button>
      <small>
        Local English text model · trained on synthetic examples. Only this OCR line is used. It cannot
        confirm a payment.
      </small>
      <p role="status">{message}</p>
    </div>
  )
}
