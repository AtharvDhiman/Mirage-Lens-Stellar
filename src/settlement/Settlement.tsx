import { useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, ArrowRight, Download, FileUp, RefreshCw, X } from 'lucide-react'
import { parseBatch, headers, fileLimit } from './input'
import { review, type Decision, type Source } from './review'
import { example } from './example'
import { readPayments } from './rail'
import { downloadCSV } from './save'
import Finder from './Finder'
import Results from './Results'
import './settlement.css'
import PayoutHeader from './PayoutHeader'

const sample = example()
const names = ['Tickets', 'Payouts'] as const
type Checked = { source: Source; rows: Decision[] }

function Inputs({
  data,
  edit,
  notify,
}: {
  data: string[]
  edit: (index: number, text: string) => void
  notify: (error: string) => void
}) {
  const version = useRef([0, 0])
  useEffect(
    () => () => {
      version.current = [-1, -1]
    },
    [],
  )
  async function file(i: number, f: File) {
    const request = ++version.current[i]
    edit(i, '')
    try {
      if (f.size > fileLimit) throw Error()
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer())
      if (request === version.current[i]) edit(i, text)
    } catch {
      if (request === version.current[i]) notify('Choose a UTF-8 CSV up to 32 KiB.')
    }
  }
  return (
    <div className="ticket-inputs">
      {names.map((name, i) => (
        <section key={name}>
          <div className="batch-line">
            <label htmlFor={'table-' + i}>
              {i + 1} · {name}
            </label>
            <label className="import">
              <FileUp />
              Choose {name.toLowerCase()}
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const item = e.target.files?.[0]
                  e.target.value = ''
                  if (item) void file(i, item)
                }}
              />
            </label>
          </div>
          <p>
            {i
              ? 'One row per allocation. Preserve the op_ prefix to avoid rounding.'
              : 'One line per approval. Use ticket aliases and public Testnet accounts.'}
          </p>
          <textarea
            id={'table-' + i}
            spellCheck={false}
            autoComplete="off"
            placeholder={headers[i]}
            value={data[i]}
            onChange={(e) => {
              version.current[i]++
              edit(i, e.target.value)
            }}
          />
        </section>
      ))}
    </div>
  )
}

function Templates() {
  return (
    <div className="batch-tools">
      {names.map((name, i) => (
        <button
          key={name}
          onClick={() => downloadCSV(i ? sample.payouts : sample.tickets, name.toLowerCase() + '.csv')}
        >
          <Download />
          {name} CSV
        </button>
      ))}
    </div>
  )
}

export default function Settlement({ demo }: { demo: boolean }) {
  const [data, write] = useState(demo ? [sample.tickets, sample.payouts] : ['', ''])
  const [checked, setChecked] = useState<Checked | null>(
    demo ? { rows: sample.rows, source: 'Testnet replay' } : null,
  )
  const [error, notify] = useState('')
  const [pending, setPending] = useState(false)
  const [fileKey, newFiles] = useState(0)
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  function clear() {
    active.current?.abort()
    setPending(false)
    notify('')
    setChecked(null)
  }
  function edit(i: number, text: string) {
    clear()
    write((old) => old.map((v, j) => (j === i ? text : v)))
  }
  function replace(inputs: string[]) {
    clear()
    newFiles((v) => v + 1)
    write(inputs)
  }
  const preview = (() => {
    if (data.some((text) => !text))
      return { message: 'Add both CSV files or paste their contents below.' }
    try {
      return { batch: parseBatch(data[0], data[1]) }
    } catch (e) {
      return { message: e instanceof Error ? e.message : 'Check both CSV files.' }
    }
  })()
  async function check() {
    if (!preview.batch) return
    clear()
    const request = new AbortController()
    active.current = request
    setPending(true)
    try {
      const payments = await readPayments(preview.batch.links, request.signal)
      if (!request.signal.aborted)
        setChecked({ rows: review(preview.batch, payments), source: 'Horizon Testnet' })
    } catch {
      if (!request.signal.aborted)
        notify('Testnet check interrupted. No batch result. Check connectivity or retry later.')
    } finally {
      if (!request.signal.aborted) setPending(false)
    }
  }
  return (
    <div className="settlement">
      <div className="batch-line">
        <a href="#/merchant" className="kicker">
          <ArrowLeftRight /> Merchant · Stellar Testnet
        </a>
        <a className="action" href={demo ? '#/settlement/import' : '#/settlement'}>
          {demo ? 'Check your CSV' : 'Open sample batch'}
          <ArrowRight />
        </a>
      </div>
      <PayoutHeader busy={pending}>
        <h1>Reconcile payout tickets</h1>
        <p className="batch-deck">
          Match support tickets to individual Stellar payments, even when several share one transaction.
          No wallet or Mirage contract required.
        </p>
      </PayoutHeader>
      <a className="batch-link" href="#/pilot">
        Have an SDP Payments export? Check it directly <ArrowRight />
      </a>
      {demo ? (
        <section className="batch-local">
          <div>
            <h3>One transaction, six payments</h3>
            <p>
              Six fictional tickets use real Testnet transfers. Two tickets claim the same operation.
              Inspect both before closing either.
            </p>
          </div>
          <Templates />
        </section>
      ) : (
        <section className="panel">
          <div className="batch-line">
            <h2>Import two files</h2>
            <div className="batch-tools">
              <button onClick={() => replace([sample.tickets, sample.payouts])}>Fill with sample</button>
              <button onClick={() => replace(['', ''])}>
                <X />
                Clear files
              </button>
            </div>
          </div>
          <p>
            Use sanitized Testnet data only. Keep names, notes and secrets out. CSV contents stay in this
            tab and clear when you leave.
          </p>
          <details>
            <summary>File format and sample downloads</summary>
            <p>
              Use the exact column order below. Up to 100 rows per file, 30 distinct payment references
              and 32 KiB per CSV. Use a letter followed by up to 23 letters, digits, underscores or
              dashes for each unique ticket alias.
            </p>
            <p>
              Use a dot and at most seven decimals for expected amounts. Leave issuer blank for XLM. For
              a credit asset supply its exact code and G issuer. Use the confirmed outer hash for a fee
              bump. Use a G sender and the exact G or M recipient. Path payments are unsupported.
            </p>
            <p>
              Repeat a ticket alias for installments. Enter a lowercase transaction hash and prefix each
              text operation ID with op_. A numeric spreadsheet cell may lose digits.
            </p>
            <p>
              To exclude earlier allocations, append rows to Payouts using PRIOR as the ticket. Supply
              the hash and operation ID. This local list only blocks reuse. No history is stored between
              runs.
            </p>
            <Templates />
          </details>
          <Inputs key={fileKey} data={data} edit={edit} notify={notify} />
          {preview.message && (
            <p role="status" className="batch-warn">
              {preview.message}
            </p>
          )}
        </section>
      )}
      <Finder demo={demo} />
      <div className="batch-line batch-control">
        <div aria-live="polite">
          <strong>{pending ? 'Reading Testnet…' : (checked?.source ?? 'Local preview')}</strong>
          {preview.batch && (
            <span>
              {' '}
              · {preview.batch.tickets.length} tickets · {preview.batch.links.length} allocation rows
              {preview.batch.prior?.size ? ' · ' + preview.batch.prior.size + ' prior exclusions' : ''}
            </span>
          )}
          <p>Checking sends only public operation IDs to Testnet Horizon. No payments are made.</p>
        </div>
        {pending ? (
          <button onClick={clear}>Cancel check</button>
        ) : (
          <button className="primary" disabled={!preview.batch} onClick={check}>
            <RefreshCw />
            Check live payments
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {checked && <Results {...checked} />}
      <div className="batch-line batch-tail">
        <a href="#/study/batch">Try the volunteer task ↗</a>
        <a
          target="_blank"
          rel="noreferrer"
          href="https://github.com/AtharvDhiman/Mirage-Lens-Stellar/blob/main/docs/SETTLEMENT-CLI.md"
        >
          Run from a script ↗
        </a>
      </div>
    </div>
  )
}
