import { useEffect, useRef, useState } from 'react'
import { Activity, ArrowRight, ScanLine } from 'lucide-react'
import { isId, validParty, XLM, formatAmount as fmt } from './chain'
import { byHash, live } from './verify'
import { Case, Demo } from './Case'
import { prepareReplay, xlmReplay, usdcReplay } from './replays'
import { publicTransaction } from './scan/reference'
import varial from '../evidence/varial/manifest.json'

const lookups = [
  ['Recheck partial case', xlmReplay.source.cases[0].id],
  ['Recheck completed case', xlmReplay.source.cases[3].id],
  ['Circle USDC', usdcReplay.source.cases[0].id],
  ['Varial purchase', varial.orderId],
] as const

type Live = Awaited<ReturnType<typeof live>>
export default function Lookup({ initial }: { initial?: string }) {
  const [ref, setRef] = useState(initial && isId(initial) ? initial : ''),
    [kind, setKind] = useState('Order ID'),
    [account, setAccount] = useState(''),
    [anchor, setAnchor] = useState(false)
  const [result, setResult] = useState<Live>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [imported, setImported] = useState<ReturnType<typeof prepareReplay>>()
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  function clear() {
    job.current?.abort()
    setBusy(false)
    setError('')
    setResult(undefined)
    setImported(undefined)
  }
  async function lookup(input: string, hash = false) {
    clear()
    const controller = new AbortController()
    job.current = controller
    setBusy(true)
    try {
      let id = input.trim()
      const tx = publicTransaction(id)
      if (tx && (hash || id.startsWith('https://'))) {
        id = tx
        hash = true
      }
      if (id.includes('#/verify/')) {
        const url = new URL(id, location.href)
        if (url.origin !== location.origin || url.pathname !== location.pathname || url.search)
          throw Error('Use a receipt link from this app.')
        id = url.hash.slice('#/verify/'.length)
        hash = false
      }
      if (!isId(id)) throw Error('Enter a 64-character lowercase hexadecimal reference.')
      const refs: string[] = []
      if (hash) {
        const p = await byHash(id, controller.signal)
        refs.push(id)
        if (!p.id)
          throw Error(
            'Unlinked transfer · ' +
              fmt(p.amount) +
              (p.asset === XLM ? ' XLM to ' : ' USDC to ') +
              p.to +
              '. No Mirage Lens order invocation.',
          )
        id = p.id
      }
      const r = await live(id, refs, controller.signal)
      if (!controller.signal.aborted) setResult(r)
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Testnet unavailable')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  return (
    <>
      <section className="panel lookup">
        <div className="kicker">
          <Activity /> PUBLIC LOOKUP
        </div>
        <h1>Check my refund</h1>
        <p>
          Paste an order ID, a receipt link or a Stellar Expert Testnet transaction link. A lookup sends
          the reviewed public reference to Stellar RPC. Images stay here.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void lookup(ref, kind === 'Transaction hash')
          }}
        >
          <div className="line">
            <select
              aria-label="Reference type"
              value={kind}
              onChange={(e) => {
                clear()
                setKind(e.target.value)
                setAnchor(false)
              }}
            >
              <option>Order ID</option>
              <option>Transaction hash</option>
            </select>
            <input
              aria-label="Public reference"
              placeholder={kind === 'Order ID' ? 'Order ID or receipt link' : 'Transaction hash or link'}
              value={ref}
              onChange={(e) => {
                clear()
                setRef(e.target.value)
                setAnchor(false)
              }}
            />
            <button className="primary" disabled={busy}>
              Check on Testnet <ArrowRight />
            </button>
          </div>
          <details>
            <summary>Confirm the recipient against my purchase receipt</summary>
            <input
              aria-label="Expected customer"
              placeholder="Original G account · stays local"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
            />
            <label>
              <input type="checkbox" checked={anchor} onChange={(e) => setAnchor(e.target.checked)} /> I
              checked the order ID against an independent purchase reference.
            </label>
          </details>
        </form>
        <div className="quick">
          {lookups.map(([label, id]) => (
            <button
              key={id}
              onClick={() => {
                setRef(id)
                setAnchor(false)
                setKind('Order ID')
                void lookup(id)
              }}
            >
              {label}
            </button>
          ))}
          <label className="import">
            Import replay JSON
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                clear()
                const f = e.target.files?.[0]
                if (!f) return
                e.currentTarget.value = ''
                const controller = new AbortController()
                job.current = controller
                try {
                  if (f.size > 1500000) throw Error()
                  const text = await f.text()
                  if (!controller.signal.aborted) setImported(prepareReplay(text))
                } catch {
                  if (!controller.signal.aborted)
                    setError('Invalid or altered proof bundle. No network lookup was made.')
                }
              }}
            />
          </label>
        </div>
        {busy && (
          <p role="status">
            Checking ledger entries and transaction events… <button onClick={clear}>Cancel</button>
          </p>
        )}
        {error && <p role="alert">{error} · Needs review. No refund conclusion.</p>}
        {result && (
          <strong role="status">
            {anchor && validParty(account) && account === result.report.order.buyer
              ? 'Recipient matches the confirmed purchase.'
              : account && account !== result.report.order.buyer
                ? 'Recipient mismatch. Do not attribute this payment to your wallet.'
                : 'Order evidence only · recipient ownership unconfirmed.'}
          </strong>
        )}
      </section>
      {result && <Case {...result} recheck={() => lookup(ref, kind === 'Transaction hash')} />}
      {imported && (
        <>
          <p>Published replay checksum matches. Recomputed from archived XDR.</p>
          <Demo imported={imported} />
        </>
      )}
      {!result && !imported && (
        <a className="action" href="#/scan">
          Scan a receipt against the partial replay <ScanLine />
        </a>
      )}
    </>
  )
}
