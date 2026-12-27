import { useEffect, useRef, useState } from 'react'
import { Activity, ArrowRight, ScanLine } from 'lucide-react'
import VerifyArt from './VerifyArt'
import { isId } from './explorer'
import config from '../deployments/testnet.json'
import varial from '../evidence/varial/manifest.json'

const lookups = [
  ['Recheck partial case', config.partial],
  ['Recheck completed case', config.complete],
  ['Circle USDC', config.usdc],
  ['Varial purchase', varial.orderId],
] as const

type Tools = typeof import('./lookupTools')
type Live = Awaited<ReturnType<Tools['findOrder']>>
class Unavailable extends Error {}
async function tools() {
  try {
    return await import('./lookupTools')
  } catch {
    throw new Unavailable('Cannot load verification tools. Check your connection and reload.')
  }
}
export default function Lookup({ initial }: { initial?: string }) {
  const [ref, setRef] = useState(initial && isId(initial) ? initial : ''),
    [kind, setKind] = useState('Order ID'),
    [account, setAccount] = useState(''),
    [anchor, setAnchor] = useState(false)
  const [result, setResult] = useState<Live & Pick<Tools, 'Case'>>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [imported, setImported] = useState<{
      sample: ReturnType<Tools['prepareReplay']>
      Demo: Tools['Demo']
    }>()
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
      const { findOrder, Case } = await tools()
      const record = await findOrder(input, hash, controller.signal)
      if (!controller.signal.aborted) setResult({ ...record, Case })
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Testnet unavailable')
    } finally {
      if (!controller.signal.aborted) setBusy(false)
    }
  }
  return (
    <>
      <div className="instrument">
        <div>
          <div className="kicker">
            <Activity /> PUBLIC LOOKUP
          </div>
          <h1>Check my refund</h1>
          <p>
            Paste an order ID, a receipt link or a Stellar Expert Testnet transaction link. A lookup
            sends the reviewed public reference to Stellar RPC. Images stay here.
          </p>
        </div>
        <div className="art-stage">
          <VerifyArt busy={busy} />
        </div>
      </div>
      <section className="panel lookup">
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
                  const { prepareReplay, Demo } = await tools()
                  if (!controller.signal.aborted) setImported({ sample: prepareReplay(text), Demo })
                } catch (e) {
                  if (!controller.signal.aborted)
                    setError(
                      e instanceof Unavailable
                        ? e.message
                        : 'Invalid or altered proof bundle. No network lookup was made.',
                    )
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
            {anchor && account === result.buyer
              ? 'Recipient matches the confirmed purchase.'
              : account && account !== result.observation.report.order.buyer
                ? 'Recipient mismatch. Do not attribute this payment to your wallet.'
                : 'Order evidence only · recipient ownership unconfirmed.'}
          </strong>
        )}
      </section>
      {result && (
        <result.Case {...result.observation} recheck={() => lookup(ref, kind === 'Transaction hash')} />
      )}
      {imported && (
        <>
          <p>Published replay checksum matches. Recomputed from archived XDR.</p>
          <imported.Demo sample={imported.sample} />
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
