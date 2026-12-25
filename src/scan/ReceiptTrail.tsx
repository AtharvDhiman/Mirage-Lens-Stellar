import { useRef } from 'react'
import type { Ledger } from './claims'
import { compareReceipts, supportNote, type TrailSheet } from './reconcile'
import './trail.css'

type Props = {
  ledger: Ledger
  sheets: TrailSheet[]
  selected: number
  onSelect: (image: number, line: number) => void
}

function save(text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'mirage-receipt-comparison.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function ReceiptTrail({ ledger, sheets, selected, onSelect }: Props) {
  const root = useRef<HTMLElement>(null)
  if (sheets.length < 2) return null
  const result = compareReceipts(sheets, ledger)
  const payouts = ledger.payouts ?? []
  function review(image: number, line: number) {
    onSelect(image, line)
    requestAnimationFrame(() => {
      const field = root.current
        ?.closest('.scan')
        ?.querySelector<HTMLSelectElement>('select[aria-label="Source line"]')
      field?.focus({ preventScroll: true })
      field?.scrollIntoView({ block: 'center' })
    })
  }
  return (
    <section ref={root} className="receipt-trail" aria-label="Receipt trail" data-testid="receipt-trail">
      <h4>Receipt trail</h4>
      <p data-testid="trail-summary" aria-live="polite">
        {!result.consistent
          ? 'The order needs review. No references were paired.'
          : payouts.length === 0
            ? 'This order has no checked payouts yet.'
            : result.count +
              ' of ' +
              payouts.length +
              ' checked ' +
              (payouts.length === 1 ? 'payout has' : 'payouts have') +
              ' a matching reference.'}
      </p>
      <small>
        Each image can point to one payout. A match needs the original amount, currency, buyer, order ID
        and a full transaction hash or installment ID. OCR cannot authenticate an image or change your
        refund.
      </small>
      {result.consistent && payouts.length > 0 && (
        <ul aria-label="Checked payouts">
          {payouts.map((p, i) => {
            const image = result.matches[i]
            return (
              <li key={p.hash}>
                <span>
                  Payout {i + 1} · {p.amount} {ledger.asset} <small>Ledger {p.ledger}</small>
                </span>
                <span>{image === undefined ? 'No matching image' : 'Image ' + (image + 1)}</span>
              </li>
            )
          })}
        </ul>
      )}
      <ol aria-label="Scanned images">
        {result.rows.map(({ image, line, state, title, hint }) => (
          <li
            key={image}
            data-testid={'trail-image-' + (image + 1)}
            data-state={state}
            aria-current={selected === image ? 'true' : undefined}
          >
            <div>
              <strong>
                Image {image + 1} · {title}
              </strong>
              <small>{hint}</small>
            </div>
            <button type="button" onClick={() => review(image, line)}>
              Review image {image + 1}
            </button>
          </li>
        ))}
      </ol>
      <button type="button" onClick={() => save(supportNote(result))}>
        Download masked comparison
      </button>
      <small>
        Includes image numbers and review labels. Omits amounts, IDs, filenames and receipt text.
      </small>
    </section>
  )
}
