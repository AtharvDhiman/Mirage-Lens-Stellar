import { useEffect, useRef, useState } from 'react'
import type { Context } from './receipt-context'
import Provider from './AnchorComparison'
import ReceiptTrail from './ReceiptTrail'
import { exampleSet } from './example-set'
import ActivityMap from './ActivityMap'
import { ContextNote } from './ContextNote'
import ReferenceCheck from './ReferenceCheck'
import { Assist } from './Assist'
import { externalStage, externalNames } from './external-stage'
import { Wording } from './Wording'
import { matchPayout } from './payout-match'
import { DEMO } from '../chain'
import {
  comparison,
  parse,
  references,
  rows,
  statuses,
  type Claim,
  type Ledger,
  type Row,
} from './claims'
import { decode, validateBatch } from './images'
import { recognize } from './reader'
import './scan.css'

function OtherPayment({ line }: { line: string }) {
  const stage = externalStage(line)
  if (!stage) return null
  return (
    <div className="context-note" data-testid="external-stage" data-stage={stage}>
      <div>
        <strong>Bank, card or transfer wording</strong>
        <span>{externalNames[stage]}</span>
      </div>
      <p>
        {stage === 'Paid'
          ? 'The line describes a credit. Check the original statement for a matching deposit and any later reversal.'
          : stage === 'Initiated' || stage === 'Approved'
            ? 'Ask for the transfer reference and check the destination account for a separate credit.'
            : 'Confirm the latest status with the payment provider.'}{' '}
        This line cannot establish a Stellar payment.
      </p>
    </div>
  )
}

type Sheet = {
  file: File
  rotation: number
  lines: Row[]
  edits: Record<number, Claim>
  signals?: Context
  warning: string
}
const labels = {
  amount: 'Claim amount',
  asset: 'Printed currency',
  order: 'Order ID',
  address: 'Recipient',
  date: 'Printed date',
  refund: 'Refund reference',
  hash: 'Transaction hash',
}
const editable = ['order', 'address', 'date', 'refund', 'hash'] as const

function Evidence({
  sheet,
  index,
  ledger,
  duplicate,
  edit,
}: {
  sheet: Sheet
  index: number
  ledger: Ledger
  duplicate: boolean
  edit: (value: Claim | null) => void
}) {
  const row = sheet.lines[index]
  const crop = useRef<HTMLCanvasElement>(null)
  const full = useRef<HTMLCanvasElement>(null)
  const { result, conflicts } = references(sheet.lines)
  const original = { ...row.claim }
  for (const field of editable) original[field] ||= result[field]
  const saved = sheet.edits[index] ?? original
  const otherRail = row.claim.status === 'Other rail' && !!externalStage(row.raw)
  const external = !otherRail && sheet.signals?.stage && !saved.asset && !sheet.edits[index]
  const history = sheet.signals?.history
  const match = otherRail || external || history ? undefined : matchPayout(saved, ledger, conflicts)
  const [draft, setDraft] = useState(saved)
  const update = (key: keyof Claim, value: string) => setDraft({ ...draft, [key]: value })
  useEffect(() => {
    let current = true
    void decode(sheet.file, sheet.rotation).then((source) => {
      if (!current || !crop.current || !full.current) return
      const { width, height } = source
      const { x0, y0, x1, y1 } = row.bbox ?? { x0: 0, y0: 0, x1: width, y1: height }
      const left = Math.max(0, x0 - 16),
        top = Math.max(0, y0 - 12)
      const w = Math.min(width - left, x1 + 16 - left),
        h = Math.min(height - top, y1 + 12 - top)
      const c = crop.current
      c.width = w
      c.height = h
      c.getContext('2d')!.drawImage(source, left, top, w, h, 0, 0, w, h)
      const f = full.current
      f.width = width
      f.height = height
      const ctx = f.getContext('2d')!
      ctx.drawImage(source, 0, 0)
      ctx.lineWidth = Math.max(2, width / 400)
      ctx.strokeStyle = '#b45607'
      ctx.strokeRect(left + 2, top + 2, w - 4, h - 4)
    })
    return () => {
      current = false
    }
  }, [sheet.file, sheet.rotation, row.bbox])
  function input(key: keyof typeof labels) {
    return (
      <label key={key}>
        {labels[key]}
        <input
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          value={draft[key]}
          onChange={(e) => update(key, e.target.value)}
        />
      </label>
    )
  }
  return (
    <div className="scan-grid">
      <div className="scan-pad">
        <h4>Original line</h4>
        <canvas role="img" aria-label="Selected line in the original image" ref={crop} />
        <p data-testid="ocr-text" data-ocr-status={row.claim.status} className="scan-raw">
          {row.raw || 'No readable text'}
        </p>
        <small>
          {row.bbox
            ? 'OCR confidence ' +
              row.confidence +
              '% · pixels ' +
              [row.bbox.x0, row.bbox.y0, row.bbox.x1, row.bbox.y1].join(', ')
            : 'Manual review'}
        </small>
        {row.confidence < 85 && (
          <p>
            <strong>Needs review.</strong> Check the text and every digit against the source before using
            this comparison.
          </p>
        )}
        <details>
          <summary>Inspect full source</summary>
          <div
            className="scan-full"
            tabIndex={0}
            role="region"
            aria-label="Original receipt at source resolution"
          >
            <canvas ref={full} />
          </div>
          <p>Raw OCR, up to 80 lines</p>
          <pre>{sheet.lines.map((line) => line.raw).join('\n')}</pre>
        </details>
        {otherRail && <OtherPayment line={row.raw} />}
        <Wording row={row} />
        <Assist row={row} crop={() => crop.current} />
      </div>
      <div className="scan-pad">
        <h4>Compare with this order</h4>
        <dl>
          <div>
            <dt>
              {history
                ? 'Activity'
                : external
                  ? 'Merchant wording'
                  : sheet.edits[index]
                    ? 'Edited'
                    : 'OCR'}{' '}
              · {history ?? (external ? sheet.signals?.stage : saved.status)}
            </dt>
            <dd>{saved.amount && saved.asset ? saved.amount + ' ' + saved.asset : 'Needs review'}</dd>
          </div>
          <div>
            <dt>Returned</dt>
            <dd>{ledger.returned === null ? 'Unavailable' : ledger.returned + ' ' + ledger.asset}</dd>
          </div>
        </dl>
        <p data-testid="scan-comparison" role="status">
          {history
            ? 'This activity describes a provider record. Verify a separate Stellar reference before closing the case.'
            : external
              ? 'No Stellar payment amount is attached to this status. The returned total stays unchanged.'
              : otherRail
                ? 'The printed line identifies an external payment method. Even a correction cannot link it to a Stellar payout.'
                : comparison(saved, ledger)}
        </p>
        {match && (
          <div className="payout-match" data-testid="payout-match">
            <strong>{match.title}</strong>
            <p>{match.text}</p>
          </div>
        )}
        {duplicate && <p>Possible duplicate of an earlier image. Check the reference before sharing.</p>}
        {conflicts.length > 0 && (
          <p>Multiple values for {conflicts.join(', ')}. Match the selected row manually.</p>
        )}
        {(!saved.address || !saved.order) && (
          <small>Missing recipient or order. Confirm both independently.</small>
        )}
        <details>
          <summary>Compare public references</summary>
          <p>
            Printed order · {saved.order || 'Unreadable'}
            <br />
            Selected order · {ledger.orderId}
          </p>
          <p>
            Printed address · {saved.address || 'Unreadable'}
            <br />
            Original buyer · {ledger.buyer}
          </p>
          <p>
            Printed transaction · {saved.hash || 'Unreadable'}
            <br />
            Refund reference · {saved.refund || 'Unreadable'}
            <br />
            Date · {saved.date || 'Unreadable'}
          </p>
        </details>
        <details>
          <summary>Correct this line</summary>
          <p>Copy only what you can read. An edit affects this comparison alone.</p>
          <label>
            Status
            <select value={draft.status} onChange={(e) => update('status', e.target.value)}>
              {statuses.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          {input('amount')}
          <label>
            {labels.asset}
            <select value={draft.asset} onChange={(e) => update('asset', e.target.value)}>
              <option value="">Unclear</option>
              <option>XLM</option>
              <option>USDC</option>
            </select>
          </label>
          {editable.map(input)}
          <div className="scan-controls">
            <button type="button" onClick={() => edit(draft)}>
              Apply correction
            </button>
            <button
              type="button"
              onClick={() => {
                edit(null)
                setDraft(original)
              }}
            >
              Undo edits
            </button>
          </div>
        </details>
      </div>
    </div>
  )
}

const signature = (s: Sheet) =>
  s.lines
    .map((l) => l.raw)
    .join('')
    .toLowerCase()
    .replace(/\s+/g, '')

export default function Scan(ledger: Ledger) {
  const [sheets, setSheets] = useState<Sheet[]>([])
  const [selected, setSelected] = useState(0)
  const [index, setIndex] = useState(0)
  const [busy, setBusy] = useState('')
  const [issue, setIssue] = useState('')
  const running = useRef<AbortController | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  function cancel() {
    running.current?.abort()
    running.current = null
  }
  useEffect(() => cancel, [])
  const choose = (s: Sheet, n: number) => {
    setSelected(n)
    if (s.signals?.stage) {
      const row = s.lines.findIndex((l) => /\b(?:refund(?:ed)?|return started)\b/i.test(l.raw))
      if (row >= 0) {
        setIndex(row)
        return
      }
    }
    if (s.signals?.history) {
      const line = s.lines.findIndex((r) =>
        s.signals?.history === 'Refund entry'
          ? /\brefund of\b/i.test(r.raw)
          : /\b(?:contribution|paid by|received by)\b/i.test(r.raw),
      )
      if (line >= 0) {
        setIndex(line)
        return
      }
    }
    // A standalone status crop should be inspectable without inheriting a nearby amount.
    if (s.signals?.badge && s.signals.labelCrop && !s.lines.some((r) => r.claim.amount)) {
      setIndex(0)
      return
    }
    const payment = s.lines.findIndex(({ claim: c }) => c.amount && c.status === 'Paid')
    const candidate =
      payment >= 0
        ? payment
        : s.lines.findIndex(
            ({ claim: c }) =>
              c.amount &&
              !['Fee', 'Purchase', 'Balance', 'Refund policy', 'Cash change'].includes(c.status),
          )
    const any = s.lines.findIndex((row) => row.claim.status !== 'Unclear')
    setIndex(candidate >= 0 ? candidate : Math.max(0, any))
  }
  function clear() {
    cancel()
    setBusy('')
    setSheets([])
    setSelected(0)
    setIndex(0)
    setIssue('')
    if (picker.current) picker.current.value = ''
  }
  async function sample(multiple = false) {
    if (running.current) return
    const request = new AbortController()
    running.current = request
    setBusy('Opening fictional receipt…')
    setIssue('')
    try {
      if (multiple) {
        const files = await exampleSet()
        if (request.signal.aborted) return
        running.current = null
        setBusy('')
        await open(files)
        return
      }
      const response = await fetch(import.meta.env.BASE_URL + 'receipt.png', {
        signal: request.signal,
        redirect: 'error',
        credentials: 'omit',
      })
      if (!response.ok) throw Error()
      const blob = await response.blob()
      if (request.signal.aborted) return
      running.current = null
      setBusy('')
      await open([new File([blob], 'example.png', { type: 'image/png' })])
    } catch {
      if (request.signal.aborted) return
      running.current = null
      setBusy('')
      setIssue('Sample unavailable. Choose a local receipt instead.')
    }
  }
  async function open(files: File[], retry?: number, rotation = 0) {
    if (running.current) return
    setIssue('')
    try {
      if (retry === undefined)
        validateBatch(
          sheets.map((s) => s.file),
          files,
        )
    } catch (e) {
      setIssue((e as Error).message)
      return
    }
    const session = new AbortController()
    running.current = session
    const list = [...sheets]
    const problems: string[] = []
    try {
      for (const file of files) {
        const n = retry ?? list.length
        const progress = (message: string) => {
          if (!session.signal.aborted) setBusy('Image ' + (n + 1) + ' · ' + message)
        }
        progress('Checking image…')
        let canvas: HTMLCanvasElement
        try {
          canvas = await decode(file, rotation)
        } catch (e) {
          problems.push((e as Error).message)
          continue
        }
        if (session.signal.aborted) return
        const request = new AbortController()
        const watchdog = window.setTimeout(() => request.abort(), 90000)
        session.signal.addEventListener('abort', () => request.abort(), { once: true })
        let lines: Row[] = []
        let signals: Context | undefined
        let warning = ''
        try {
          const reading = await recognize(canvas, request.signal, progress)
          const data = reading.page
          lines = rows(data)
          signals = reading.signals
          const box = signals?.labelCrop
          if (box) {
            const { x, y, width, height, text, confidence } = box
            lines = [
              {
                raw: text,
                bbox: { x0: x, y0: y, x1: x + width, y1: y + height },
                confidence: Math.round(confidence),
                claim: parse(text),
              },
              ...lines.filter(
                (r) =>
                  r.raw.toLowerCase() !== text.toLowerCase() ||
                  !r.bbox ||
                  r.bbox.x1 < x ||
                  r.bbox.x0 > x + width ||
                  r.bbox.y1 < y ||
                  r.bbox.y0 > y + height,
              ),
            ].slice(0, 80)
          }
          if (!data.text.trim() && !box)
            warning = 'Text unreadable. Rotate, retry or enter a visible line manually.'
        } catch {
          lines = [{ raw: '', confidence: 0, bbox: null, claim: parse('') }]
          warning = request.signal.aborted
            ? 'OCR timed out. Retry or check manually.'
            : 'Reader unavailable. Retry when connected or check manually.'
        } finally {
          window.clearTimeout(watchdog)
        }
        if (session.signal.aborted) return
        list[n] = { file, rotation, lines, edits: {}, warning, signals }
        setSheets([...list])
        if (n === sheets.length || retry !== undefined) choose(list[n], n)
      }
    } finally {
      if (running.current === session) {
        running.current = null
        setBusy('')
        setIssue([...new Set(problems)].join(' '))
      }
    }
  }
  useEffect(() => {
    function paste(event: ClipboardEvent) {
      const files = Array.from(event.clipboardData?.files ?? [])
      if (files.length) {
        event.preventDefault()
        void open(files)
      }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  })
  const current = sheets[selected]
  const duplicate =
    current &&
    signature(current) !== '' &&
    sheets.slice(0, selected).some((s) => signature(s) === signature(current))
  return (
    <section className="scan" aria-label="Receipt comparison">
      <div
        className="scan-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          void open(Array.from(e.dataTransfer.files))
        }}
      >
        <h3>Compare a receipt</h3>
        <p>
          Drop or paste English screenshots here. Text stays on your device. Only verified payments count
          toward your refund.
        </p>
        <input
          data-testid="receipt-input"
          ref={picker}
          hidden
          type="file"
          multiple
          accept="image/png,image/jpeg"
          aria-label="Receipt images"
          onChange={(e) => {
            void open(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <div className="scan-controls">
          {busy ? (
            <button
              type="button"
              onClick={() => {
                cancel()
                setBusy('')
                setIssue('Scan canceled.')
              }}
            >
              Cancel scan
            </button>
          ) : (
            <button type="button" onClick={() => picker.current?.click()}>
              Choose images
            </button>
          )}
          {ledger.orderId === DEMO && (
            <>
              {!busy && (
                <button type="button" onClick={() => void sample()}>
                  Try sample receipt
                </button>
              )}
              {!busy && !sheets.length && (
                <button type="button" onClick={() => void sample(true)}>
                  Try 3 receipts
                </button>
              )}
              <a href={import.meta.env.BASE_URL + 'receipt.png'} download="synthetic-partial.png">
                Download sample for the partial case
              </a>
            </>
          )}
        </div>
        <small>
          Comparing with {ledger.orderId.slice(0, 6)}…{ledger.orderId.slice(-5)} ·{' '}
          {ledger.payouts?.length ?? 0} checked {ledger.payouts?.length === 1 ? 'payout' : 'payouts'} ·{' '}
          {ledger.asset}
        </small>
        {!sheets.length && ledger.orderId === DEMO && (
          <small>
            Try 3 receipts to spot a duplicate and separate approval from payment in a fictional case.
          </small>
        )}
        <small>PNG or JPEG · 4 MiB and 8 MP each · 12 images · 32 MiB total</small>
        <div role="status" data-testid="scan-status">
          {busy || (sheets.length ? sheets.length + ' scanned · Review the highlighted line.' : '')}
        </div>
        <details>
          <summary>How private review works</summary>
          <p>
            English OCR runs in a local worker. A local classifier highlights possible receipt keywords.
            Neither can prove a payment. You may separately paste a public transaction reference for an
            explicit Testnet lookup. For uncertain lines you can ask the small text model to check the
            wording or request a separate VisionPsy2 crop review. Both are optional and run only on
            request.
          </p>
          <p>
            Look at the printed line before making changes. If the image is blurry or clipped, use a
            sharper copy. Clearing or leaving this view discards the images and edits. They stay out of
            reports.
          </p>
        </details>
        {issue && <p role="alert">{issue}</p>}
      </div>
      <Provider
        key={ledger.orderId + '-' + ledger.returned + '-' + ledger.payouts?.map((p) => p.hash).join()}
        ledger={ledger}
      />
      {current && !busy && (
        <>
          <div className="scan-controls">
            <label>
              Source{' '}
              <select
                aria-label="Source image"
                value={selected}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  choose(sheets[n], n)
                }}
              >
                {sheets.map((_, n) => (
                  <option key={n} value={n}>
                    Image {n + 1}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => void open([current.file], selected, (current.rotation + 1) % 4)}
            >
              Rotate 90°
            </button>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => void open([current.file], selected, current.rotation)}
            >
              Retry scan
            </button>
            <button type="button" onClick={clear}>
              Clear images
            </button>
          </div>
          {Object.keys(current.edits).length > 0 && (
            <small>Rotating or retrying discards edits for this image.</small>
          )}
          {current.signals && <ContextNote signals={current.signals} />}
          {current.signals?.activity && (
            <ActivityMap lines={current.lines} selected={index} onSelect={setIndex} />
          )}
          {current.warning && <p role="alert">{current.warning}</p>}
          <ReceiptTrail
            ledger={ledger}
            sheets={sheets}
            selected={selected}
            onSelect={(image, line) => {
              setSelected(image)
              setIndex(line)
            }}
          />
          <ReferenceCheck
            key={selected}
            ledger={ledger}
            line={current.lines[index].claim}
            operation={current.signals?.operation}
          />
          <label>
            Source line
            <select
              aria-label="Source line"
              value={index}
              onChange={(e) => setIndex(Number(e.target.value))}
            >
              {current.lines.map((line, i) => (
                <option key={i} value={i}>
                  {i + 1} · {line.raw.slice(0, 80) || 'Manual review'}
                </option>
              ))}
            </select>
          </label>
          <Evidence
            key={selected + '-' + index + '-' + current.rotation + '-' + current.lines[index].raw}
            sheet={current}
            index={index}
            ledger={ledger}
            duplicate={duplicate}
            edit={(value) => {
              const edits = { ...current.edits }
              if (value) edits[index] = value
              else delete edits[index]
              setSheets((all) => all.map((s, i) => (i === selected ? { ...s, edits } : s)))
            }}
          />
        </>
      )}
    </section>
  )
}
