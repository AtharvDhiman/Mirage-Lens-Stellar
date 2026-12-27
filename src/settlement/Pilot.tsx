import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  ChevronRight,
  Download,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  Users,
} from 'lucide-react'
import { formatAmount } from '../chain'
import { short } from '../pack'
import { compare, exportReview, hashes, type ExportDecision, type LedgerData, type Notes } from './sdp'
import { required, maxExport, plainAccount, project, type Entry } from './sdpInput'
import { pilotExample } from './pilotExample'
import { downloadCSV } from './save'
import PilotFeedback from './PilotFeedback'
import './settlement.css'
import PayoutHeader from './PayoutHeader'
import './pilot.css'
import Coverage from './CoveragePanel'
import { readExport } from './witness'

import { recipient } from './accounts'
import { pooledExample } from './pooledExample'
function recipientLabel(address: string) {
  const info = recipient(address)
  return info?.id ? 'Routing ID ' + info.id : address ? short(address) : 'No recipient'
}
function Detail({
  decision: d,
  note,
  update,
}: {
  decision: ExportDecision
  note: string
  update: (note: string) => void
}) {
  const { entry: e, options, peers } = d
  return (
    <section tabIndex={-1} id="pilot-proof" className="panel ticket-proof">
      <div className="kicker">
        Record {e.row} · Export status {e.status}
      </div>
      <h2 aria-live="polite">{d.state}</h2>
      <p>{d.action}</p>
      {peers.length > 1 && e.hash && !e.issue && (
        <p className="pilot-related">
          The same payment details appear in records {peers.join(', ')}. Found {options.length}{' '}
          compatible {options.length === 1 ? 'operation' : 'operations'}.
        </p>
      )}
      {options.length > 0 && (
        <>
          <h3>Compatible operations</h3>
          {options.map((p) => (
            <div key={p.operation} className="pilot-op">
              <code>{p.operation}</code>
              <b>
                {formatAmount(p.amount)} {p.code}
              </b>
            </div>
          ))}
          <p>
            Operation IDs distinguish transfers. Only an independent payout record can link one to this
            ticket.
          </p>
          {options.length === peers.length && !d.entry.issue && d.state !== 'Check related rows' && (
            <label>
              Operation ID from your manifest
              <input
                aria-label={'Operation ID for record ' + e.row}
                inputMode="numeric"
                value={note}
                autoComplete="off"
                placeholder="Optional · exact ID"
                onChange={(ev) => update(ev.target.value)}
              />
            </label>
          )}
        </>
      )}
      <details>
        <summary>Inspect public fields</summary>
        {recipient(e.to)?.id && (
          <p>
            Routing ID {recipient(e.to)?.id} · Underlying account <code>{recipient(e.to)?.base}</code>
          </p>
        )}
        <p>
          Recipient <code>{e.to || 'Unavailable'}</code>
        </p>
        {e.issuer && (
          <p>
            Issuer <code>{e.issuer}</code>
          </p>
        )}
        <p>
          Transaction <code>{e.hash || 'Unavailable'}</code>
        </p>
        {e.hash && (
          <a
            className="outside"
            href={'https://stellar.expert/explorer/testnet/tx/' + e.hash}
            target="_blank"
            rel="noreferrer"
          >
            Open Stellar Expert ↗
          </a>
        )}
      </details>
    </section>
  )
}
// Wait for the new record to mount, but don't move focus away from a field
// the user has already entered in the meantime.
function focusProofAfterSelection() {
  const previous = document.activeElement
  requestAnimationFrame(() => {
    if (document.activeElement === previous || document.activeElement === document.body)
      document.getElementById('pilot-proof')?.focus()
  })
}

function Review({
  entries,
  sender,
  data,
  live,
  skipped,
  verified,
}: {
  entries: Entry[]
  sender: string
  data: LedgerData
  live: boolean
  skipped: number
  verified: boolean
}) {
  const [notes, set] = useState<Notes>({})
  const [selected, choose] = useState(0)
  const rows = compare(entries, sender, data, notes)
  const linked = rows.filter((r) => r.state === 'Reference agrees').length
  const solo = rows.filter((r) => r.state === 'One candidate').length
  const focus = rows[selected]
  return (
    <>
      <section className="batch-summary" aria-label="Export summary">
        <div>
          <span>Records</span>
          <strong>{entries.length}</strong>
        </div>
        <div>
          <span>One candidate</span>
          <strong className="batch-ok">{solo}</strong>
        </div>
        <div>
          <span>Needs review</span>
          <strong className="batch-warn">{rows.length - solo - linked}</strong>
        </div>
        <div>
          <span>References agree</span>
          <strong>{linked}</strong>
        </div>
      </section>
      <Coverage
        entries={entries}
        sender={sender}
        data={data}
        skipped={skipped}
        choose={(row) => {
          choose(entries.findIndex((e) => e.row === row))
          focusProofAfterSelection()
        }}
      />
      <div className="batch-line">
        <h2>Payment records</h2>
        <button
          onClick={() => downloadCSV(exportReview(rows, live, verified), 'masked-payment-review.csv')}
        >
          <Download />
          Masked CSV
        </button>
      </div>
      <p className="batch-hint">
        Compare each record with the original export. The header counts as record 1. Masked results omit
        amounts, accounts, transaction IDs and personal fields.
      </p>
      <div className="ticket-grid">
        <div className="ticket-list" role="group" aria-label="Payment records">
          {rows.map(({ entry: e, state }, i) => (
            <button
              key={e.row}
              aria-pressed={i === selected}
              onClick={() => {
                choose(i)
                if (matchMedia('(max-width:780px)').matches) focusProofAfterSelection()
              }}
            >
              <i
                className={
                  state === 'Reference agrees' || state === 'One candidate'
                    ? 'pilot-dot blue'
                    : 'pilot-dot'
                }
              />
              <span>
                <strong>Record {e.row}</strong>
                <small>{state}</small>
              </span>
              <span>
                {e.amount && e.code ? formatAmount(e.amount) + ' ' + e.code : '—'}
                <small>{recipientLabel(e.to)}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
        </div>
        <Detail
          key={focus.entry.row}
          decision={focus}
          note={notes[focus.entry.row] ?? ''}
          update={(v) => set((old) => ({ ...old, [focus.entry.row]: v }))}
        />
      </div>
      <p className="batch-hint">
        No automatic assignment or refund. A candidate only matches the supplied fields. Confirm
        entitlement and prior allocations separately.
      </p>
    </>
  )
}
export default function Pilot({ pooled, balanced = false }: { pooled: boolean; balanced?: boolean }) {
  const [demo] = useState(() => (pooled ? pooledExample(balanced) : pilotExample()))
  const [entries, assign] = useState<Entry[]>(demo.entries)
  const [sender, setSender] = useState(demo.sender)
  const [data, setData] = useState<LedgerData | null>(demo.data)
  const [sample, setDemo] = useState(true)
  const [strict, setStrict] = useState(false)
  const [verified, setVerified] = useState(false)
  const [skipped, setSkipped] = useState(0)
  const [live, setLive] = useState(false)
  const [error, notify] = useState('')
  const [busy, setBusy] = useState('')
  const current = useRef<AbortController | null>(null)
  useEffect(() => () => current.current?.abort(), [])
  function reset() {
    current.current?.abort()
    setBusy('')
    notify('')
    setData(null)
    setLive(false)
    setVerified(false)
    setSkipped(0)
  }
  function start(sample: boolean) {
    reset()
    assign(sample ? demo.entries : [])
    setSender(sample ? demo.sender : '')
    setDemo(sample)
    if (sample) setData(demo.data)
  }
  async function load(file: File) {
    reset()
    assign([])
    const task = new AbortController()
    current.current = task
    setBusy('Reading CSV locally…')
    try {
      if (file.size > maxExport) throw Error('Choose a file up to 256 KiB.')
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      if (!task.signal.aborted) assign(project(text))
    } catch (e) {
      if (!task.signal.aborted)
        notify(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Check UTF-8 encoding.')
    } finally {
      if (!task.signal.aborted) setBusy('')
    }
  }
  async function lookup() {
    reset()
    const task = new AbortController()
    current.current = task
    setBusy('Checking Testnet…')
    try {
      const results = await readExport(entries, task.signal, strict)
      if (!task.signal.aborted) {
        setData(results.data)
        setVerified(results.verified)
        setSkipped(results.skipped)
        setLive(total > 0)
      }
    } catch {
      if (!task.signal.aborted)
        notify(
          strict
            ? 'Two-source check incomplete. Evidence may be missing, expired or inconsistent. Results withheld. Never resend based on a failed check.'
            : 'Testnet lookup interrupted. No results. Try again later.',
        )
    } finally {
      if (!task.signal.aborted) setBusy('')
    }
  }
  const total = hashes(entries).length
  return (
    <div className="settlement pilot">
      <div className="batch-line">
        <a href="#/settlement" className="kicker">
          <ArrowLeftRight />
          Ticket review · Stellar Testnet
        </a>
        <a
          className="action"
          href="#/pilot"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById('feedback')?.focus()
          }}
        >
          <Users />
          Give feedback
        </a>
      </div>
      <PayoutHeader busy={!!busy}>
        <h1>{sample && balanced ? 'Where did the third XLM go?' : 'Check a disbursement export'}</h1>
        <p className="batch-deck">
          One transaction can pay many recipients. See which payments fit each row of a Stellar
          Disbursement Platform (SDP) export and where a second record claims the same transfer.
        </p>
      </PayoutHeader>
      <a className="batch-link" href="#/pilot/retry">
        Check for payments before a retry <ChevronRight />
      </a>
      {sample ? (
        <section className="batch-local">
          <div>
            {balanced ? (
              <>
                <h3>Three instructions, three payments, one mismatch</h3>
                <p>
                  One Testnet account receives the full 3 XLM. The sample export expects routing ID 43.
                  Check where the money actually went.
                </p>
              </>
            ) : pooled ? (
              <>
                <h3>One pooled account, three payments</h3>
                <p>
                  Two 1 XLM payments use distinct routing IDs. A third goes to the base wallet. Inspect
                  why the extra claim for ID 43 cannot use any of them. A separate sponsor paid the fee.
                </p>
              </>
            ) : (
              <>
                <h3>Nine records, six payments</h3>
                <p>
                  Start with records 6 and 8. Both claim 2 XLM. Check how many transfers actually fit.
                  These sample records use real Testnet payments.
                </p>
              </>
            )}
            <a className="batch-link" href={pooled ? '#/pilot' : '#/pilot/pooled'}>
              {pooled ? 'Compare the nine-record batch' : 'Try a pooled account with a fee sponsor'}{' '}
              <ChevronRight />
            </a>
            {!balanced && (
              <a className="batch-link balance-link" href="#/pilot/balance">
                Try a mismatch hidden by equal totals <ChevronRight />
              </a>
            )}
          </div>
          <div className="batch-tools">
            <button
              onClick={() =>
                downloadCSV(
                  demo.csv,
                  balanced ? 'equal-totals.csv' : pooled ? 'pooled-sdp.csv' : 'sample-sdp.csv',
                )
              }
            >
              <Download />
              Sample CSV
            </button>
            <button className="primary" onClick={() => start(false)}>
              <FileSpreadsheet />
              Use your export
            </button>
          </div>
        </section>
      ) : (
        <section className="panel">
          <div className="batch-line">
            <h2>Import SDP Payments</h2>
            <button onClick={() => start(true)}>
              <RotateCcw />
              Return to sample
            </button>
          </div>
          <p>
            Use a sanitized Testnet file. Exclude personal data and secrets. Optional fields such as
            email and phone are discarded during local parsing. Nothing is stored by the app.
          </p>
          <label>
            Expected distribution account
            <input
              aria-label="Expected distribution account"
              value={sender}
              spellCheck={false}
              autoComplete="off"
              placeholder="G… public Testnet sender"
              onChange={(ev) => {
                reset()
                setSender(ev.target.value.trim())
              }}
            />
          </label>
          {sender && !plainAccount(sender) && <p role="alert">Use a valid public G account.</p>}
          <div className="batch-tools">
            <label className="import">
              <FileSpreadsheet />
              Choose Payments CSV
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void load(file)
                }}
              />
            </label>
            <button onClick={() => start(false)}>Clear export</button>
          </div>
          <details>
            <summary>Required columns and limits</summary>
            <p>
              Use the Payments export, or only the seven required columns. Use one sender and keep all
              related records together. Up to 100 payments, 12 successful transaction hashes and 256 KiB
              per file. Use a G sender and the exact G or M recipient. For a fee bump, use the confirmed
              outer transaction hash.
            </p>
            <code>{required.join(',')}</code>
            <p>
              Use the original distribution account for this time period. Only SUCCESS records with
              usable fields trigger lookups.
            </p>
          </details>
        </section>
      )}
      <div className="batch-line batch-control">
        <div aria-live="polite">
          <strong>
            {busy ||
              (verified
                ? 'Horizon + RPC Testnet'
                : live
                  ? 'Horizon Testnet'
                  : sample
                    ? 'Archived Testnet example'
                    : 'Local preview')}
          </strong>{' '}
          · {entries.length} {entries.length === 1 ? 'record' : 'records'} · {total}{' '}
          {total === 1 ? 'transaction hash' : 'transaction hashes'}
          <p>Live check sends public hashes to Horizon. It never sends your CSV or connects a wallet.</p>
          {total > 0 && (
            <label className="crosscheck">
              <input
                type="checkbox"
                checked={strict}
                disabled={!!busy}
                onChange={(e) => {
                  if (live) reset()
                  setStrict(e.target.checked)
                }}
              />{' '}
              Require RPC agreement on the next live check
            </label>
          )}
          {strict && total > 0 && (
            <p>
              Also sends hashes to Stellar Testnet RPC. All transactions must match across both APIs.
              Only supported payments qualify. Older transactions may expire.
            </p>
          )}
        </div>
        {busy ? (
          <button onClick={reset}>Cancel</button>
        ) : (
          <button
            className="primary"
            disabled={!entries.length || !plainAccount(sender)}
            onClick={lookup}
          >
            <RefreshCw />
            {total ? 'Check on Testnet' : 'Review locally'}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {data && data.size < total && (
        <p role="alert">
          Missing transaction evidence. Some records cannot be checked. Do not retry a payout on this
          basis.
        </p>
      )}
      {data && (
        <Review
          entries={entries}
          sender={sender}
          data={data}
          live={live}
          verified={verified}
          skipped={skipped}
        />
      )}
      <details className="pilot-audit panel">
        <summary>Sample source and distribution account</summary>
        <p>
          Fictional export based on one confirmed Testnet transaction. Use this sender if you re-import
          the sample.
        </p>
        <p>
          Sender <code>{demo.sender}</code>
        </p>
        <p>
          Transaction <code>{demo.entries[0].hash}</code>
        </p>
        <a
          className="outside"
          target="_blank"
          rel="noreferrer"
          href={'https://stellar.expert/explorer/testnet/tx/' + demo.entries[0].hash}
        >
          Inspect the sample on Stellar Expert ↗
        </a>
      </details>
      <div id="feedback" tabIndex={-1}>
        <PilotFeedback />
      </div>
    </div>
  )
}
