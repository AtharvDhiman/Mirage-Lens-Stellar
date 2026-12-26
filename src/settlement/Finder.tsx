import { useEffect, useRef, useState } from 'react'
import { ListFilter, Search } from 'lucide-react'
import { formatAmount as fmt, isId } from '../chain'
import { short } from '../pack'
import { archivedPayments, sampleHash } from './example'
import { discoverPayments, type RailPayment } from './rail'

function keys(p: RailPayment) {
  const money = [p.hash, p.amount].join('/')
  const accounts = [money, p.code, p.issuer, p.from, p.to].join('/')
  return [p.hash, money, accounts, p.hash + '/' + p.operation]
}
const criteria = ['Hash', '+ Amount', '+ Accounts & asset', '+ Operation ID']

function Candidates({ rows }: { rows: RailPayment[] }) {
  const [level, set] = useState(2)
  if (!rows.length) return <p>No supported payments found. Check the network and transaction type.</p>
  const counts = criteria.map((_, i) => new Set(rows.map((p) => keys(p)[i])).size)
  const groups = rows.map((p) => keys(p)[level])
  return (
    <>
      <p>Group {rows.length} payments by the fields you know. Each step adds more detail.</p>
      <div className="batch-keys" role="group" aria-label="Compare grouping keys">
        {criteria.map((label, i) => (
          <button key={label} aria-pressed={i === level} onClick={() => set(i)}>
            {label}
            <strong>{counts[i]}</strong>
          </button>
        ))}
      </div>
      <p role="status">
        {counts[level]} distinct {counts[level] === 1 ? 'group' : 'groups'} for {rows.length} payments.{' '}
        {counts[level] === rows.length
          ? 'Every operation is distinguishable. Confirm the allocation with the payout team.'
          : 'Highlighted payments share the same fields. Do not guess which one belongs to a ticket.'}
      </p>
      <div className="batch-candidates">
        {rows.map((p, i) => {
          const collision = groups.indexOf(groups[i]) !== groups.lastIndexOf(groups[i])
          return (
            <details key={p.operation}>
              <summary className={collision ? 'batch-warn' : ''}>
                <b>
                  {fmt(p.amount)} {p.code}
                </b>{' '}
                to {short(p.to)} · {collision ? 'Shared fields' : 'Distinct'} ·{' '}
                <code>op_{p.operation}</code>
              </summary>
              <p>
                Sender <code>{p.from}</code>
              </p>
              <p>
                Recipient <code>{p.to}</code>
              </p>
              {p.issuer && (
                <p>
                  Issuer <code>{p.issuer}</code>
                </p>
              )}
              <p>
                Ledger {p.ledger} · Transaction <code>{p.hash}</code>
              </p>
            </details>
          )
        })}
      </div>
    </>
  )
}

export default function Finder({ demo }: { demo: boolean }) {
  const [hash, setHash] = useState(demo ? sampleHash : '')
  const [rows, setRows] = useState<RailPayment[] | null>(() => (demo ? archivedPayments() : null))
  const [live, setLive] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [])
  function clear() {
    active.current?.abort()
    setPending(false)
    setRows(null)
    setError('')
    setLive(false)
  }
  async function find() {
    clear()
    if (!isId(hash.trim()))
      return setError('Use 64 lowercase hex characters from a Testnet transaction.')
    const run = new AbortController()
    active.current = run
    setPending(true)
    try {
      const hits = await discoverPayments(hash.trim(), run.signal)
      if (!run.signal.aborted) {
        setRows(hits)
        setLive(true)
      }
    } catch {
      if (!run.signal.aborted) setError('Lookup unavailable. Check the Testnet hash or try later.')
    } finally {
      if (!run.signal.aborted) setPending(false)
    }
  }
  return (
    <details
      className="panel batch-finder"
      onToggle={(e) => {
        if (!e.currentTarget.open && pending) clear()
      }}
    >
      <summary>
        <ListFilter />{' '}
        {demo
          ? 'Why one hash can hide six payments'
          : 'Only have a transaction hash? Find operation IDs'}
      </summary>
      <p>
        Inspect supported classic payments. Lookup sends this public hash to Testnet Horizon. No ticket
        is assigned.
      </p>
      <div className="batch-tools">
        <input
          aria-label="Testnet transaction hash"
          autoComplete="off"
          spellCheck={false}
          value={hash}
          onChange={(e) => {
            clear()
            setHash(e.target.value)
          }}
          placeholder="Transaction hash"
        />
        {pending ? (
          <button onClick={clear}>Cancel lookup</button>
        ) : (
          <button onClick={find}>
            <Search />
            Find operations
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {rows && (
        <>
          <h3>{live ? 'Horizon Testnet' : 'Captured Testnet example'}</h3>
          <Candidates rows={rows} />
        </>
      )}
    </details>
  )
}
