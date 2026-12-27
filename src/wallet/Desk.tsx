import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, RefreshCw, WalletCards } from 'lucide-react'
import WalletArt from './WalletArt'
import { ISSUER, USDC, XLM, formatAmount as fmt, parseAmount, readOrder, type Order } from '../chain'
import {
  authorize,
  checkWallet,
  confirm,
  connect,
  prepare,
  submit,
  type Pending,
  type Review,
  type Wallet,
} from './flow'
import { available, hex, newId, orderId, recent, unit, type Funds, type Window } from './ledger'
import { isVarial, queue, varialExample, type Seen } from './queue'
import { actionLabel, QueueSummary, Receipt, ReviewPanel } from './DeskParts'
import OrderDetails from './OrderDetails'
import PurchaseForm from './PurchaseForm'
import './desk.css'

type Props = {
  mode: 'customer' | 'merchant'
  orderId?: string
  onOpen: (id: string) => void
  examples?: Order[]
}
type Connected = { api: Wallet; account: string }
type Active = () => boolean
const session = new Map<string, Seen>()
const attempts = new Map<string, string>()
let waiting: Pending | undefined
const short = (s: string) => s.slice(0, 8) + '…' + s.slice(-6)
const dated = (order: Order) => ({
  order,
  at: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC',
})
export default function Desk(props: Props) {
  return <Workspace key={props.mode + (props.orderId ?? '')} {...props} />
}

function Workspace({ mode, orderId: initial, onOpen, examples = [] }: Props) {
  const buying = mode === 'customer'
  const [wallet, setWallet] = useState<Connected>()
  const [funds, setFunds] = useState<Funds>()
  const [balanceError, setBalanceError] = useState(false)
  const [rows, setRows] = useState(() => [...session.values()].reverse())
  const [archived, setArchived] = useState(!rows.length)
  const [selected, setSelected] = useState(initial ?? rows[0]?.order.id ?? examples[0]?.id ?? '')
  const [lookup, setLookup] = useState(initial ?? '')
  const [filter, setFilter] = useState('All')
  const [page, setPage] = useState<Window>()
  const [asset, setAsset] = useState(XLM)
  const [target, setTarget] = useState('')
  const [amount, setAmount] = useState('')
  const [nonce, setNonce] = useState(newId)
  const [review, setReview] = useState<Review>()
  const [pending, setPending] = useState(waiting)
  const [receipt, setReceipt] = useState<Pending>()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const generation = useRef(0)
  const locked = useRef(false)
  const panel = useRef<HTMLDivElement>(null)
  const orderPanel = useRef<HTMLElement>(null)
  const extension = useMemo(() => {
    if (buying) return
    try {
      return varialExample()
    } catch {
      return undefined
    }
  }, [buying])
  const view = useMemo(() => {
    if (buying) return queue([], filter)
    if (!archived) return queue(rows, filter)
    const supplied = extension ? [...examples, extension] : examples
    return queue(
      supplied.map((order) => ({ order })),
      filter,
    )
  }, [archived, buying, examples, extension, filter, rows])
  const visible = view.rows
  function changeFilter(value: string) {
    setFilter(value)
    setAmount('')
    setReceipt(undefined)
  }
  const selectedRow = visible.find(({ order }) => order.id === selected) ?? visible[0]
  const order = selectedRow?.order
  const approved = !!order?.approved
  const me = wallet?.account ?? ''
  const blocked = !!busy || !!pending || !!review

  useEffect(
    () => () => {
      generation.current++
    },
    [],
  )
  useEffect(() => {
    if (!wallet) return
    let disposed = false
    let checking = false
    const tick = async () => {
      if (checking) return
      checking = true
      try {
        await checkWallet(wallet.api, wallet.account)
      } catch {
        if (disposed) return
        generation.current++
        locked.current = false
        setWallet(undefined)
        setFunds(undefined)
        setReview(undefined)
        setBusy('')
        setError('Wallet account or network changed. Reconnect on Testnet before signing.')
      } finally {
        checking = false
      }
    }
    const timer = setInterval(tick, 4500)
    window.addEventListener('focus', tick)
    return () => {
      disposed = true
      clearInterval(timer)
      window.removeEventListener('focus', tick)
    }
  }, [wallet])
  useEffect(() => {
    if (review || pending || receipt || error) panel.current?.focus({ preventScroll: false })
  }, [review, pending, receipt, error])

  async function run(label: string, fn: (active: Active) => Promise<void>) {
    if (locked.current) return
    locked.current = true
    const epoch = ++generation.current
    const active = () => generation.current === epoch
    setBusy(label)
    setError('')
    setMessage('')
    try {
      await fn(active)
    } catch (e) {
      if (active()) {
        setReview(undefined)
        setError(
          e instanceof Error ? e.message : 'Testnet unavailable. Check your connection and retry.',
        )
      }
    } finally {
      if (active()) {
        setBusy('')
        locked.current = false
      }
    }
  }

  function remember(items: Order[]) {
    for (const item of items) {
      session.delete(item.id)
      session.set(item.id, dated(item))
    }
    setRows([...session.values()].reverse())
    if (items.length) setArchived(false)
  }

  async function updateFunds(address: string, active: Active) {
    try {
      const current = await available(address)
      if (active()) {
        setFunds(current)
        setBalanceError(false)
      }
    } catch {
      if (active()) {
        setFunds(undefined)
        setBalanceError(true)
      }
    }
  }

  function link() {
    void run('Connecting to Varial…', async (active) => {
      const api = (await import('@stellar/varial-sdk')).default
      if (!active()) return
      const account = await connect(api)
      if (!active()) return
      setWallet({ account, api })
      setPage(undefined)
      await updateFunds(account, active)
    })
  }
  function load(id: string) {
    void run('Reading contract state…', async (active) => {
      const item = await readOrder(orderId(id.trim()))
      if (!active()) return
      remember([item])
      setSelected(item.id)
      setAmount('')
      setFilter('All')
      setMessage('Order refreshed from Testnet.')
      if (me) await updateFunds(me, active)
    })
  }
  function discover(cursor?: Window) {
    void run('Finding contract events…', async (active) => {
      const result = await recent(me, cursor)
      if (!active()) return
      remember(result.rows)
      setPage(result.next)
      setFilter('All')
      setAmount('')
      if (result.rows.length) setSelected(result.rows[0].id)
      setMessage(
        result.rows.length +
          ' matching orders · ledgers ' +
          result.start +
          '–' +
          (result.end - 1) +
          (result.unavailable ? ' · ' + result.unavailable + ' unavailable' : ''),
      )
    })
  }
  function preview(trust = false) {
    if (!wallet || blocked || waiting) return
    void run('Checking Testnet and fees…', async (active) => {
      setReceipt(undefined)
      const context = buying || trust ? undefined : order
      const key = context ? (attempts.get(context.id) ?? newId()) : nonce
      if (context) attempts.set(context.id, key)
      const result = await prepare(wallet.api, {
        action: trust ? 'trust' : buying ? 'buy' : approved ? 'pay_part' : 'approve_refund',
        sender: me,
        target: trust ? '' : (context?.buyer ?? target.trim()),
        asset: trust ? USDC : (context?.asset ?? asset),
        amount: trust ? 0n : parseAmount(amount),
        order: context,
        key,
      })
      if (active()) setReview(result)
    })
  }

  async function finish(item: Pending, active: Active) {
    const outcome = await confirm(item, active)
    if (!active()) return
    if (outcome === 'unresolved') {
      setMessage('Still unresolved. Keep this tab open and recheck the same hash before any retry.')
      return
    }
    waiting = undefined
    setPending(undefined)
    if (outcome === 'expired') {
      setNonce(item.intent.key)
      if (item.id && item.intent.action === 'pay_part') attempts.set(item.id, item.intent.key)
      throw Error(
        'Envelope expired without a result in the retained window. Recheck the order before a fresh review. Keep the same ID. ' +
          item.hash,
      )
    }
    if (outcome === 'failed')
      throw Error('Transaction failed. Refresh the order and review before retrying. ' + item.hash)
    setReceipt(item)
    setAmount('')
    if (item.intent.action === 'buy') setNonce(newId())
    if (item.id) {
      attempts.delete(item.id)
      try {
        const fresh = await readOrder(item.id)
        if (active()) {
          remember([fresh])
          setFilter('All')
          setSelected(item.id)
        }
      } catch {
        if (active())
          setError(
            'Transaction confirmed. Current order state unavailable. Recheck before paying again.',
          )
      }
    }
    if (me && active()) await updateFunds(me, active)
  }

  function sign() {
    if (!review || !wallet || waiting) return
    void run('Waiting for Varial and Testnet confirmation…', async (active) => {
      const tx = await authorize(wallet.api, review, active)
      if (!active()) return
      const item = {
        intent: review.intent,
        id: review.id,
        hash: hex(tx.hash()),
        expiry: Number(tx.timeBounds?.maxTime),
      }
      waiting = item
      setPending(item)
      setReview(undefined)
      const sent = await submit(tx)
      if (!active()) return
      if (sent === 'rejected') {
        waiting = undefined
        setPending(undefined)
        throw Error(
          'Testnet rejected the transaction. Refresh account and order, then review a fresh sequence.',
        )
      }
      await finish(item, active)
    })
  }

  return (
    <div className="desk">
      <div className="dw-top">
        <div>
          <span className="dw-caption">Stellar Testnet · {buying ? 'Customer' : 'Merchant'}</span>
          <h1>{buying ? 'Create a Testnet order' : 'Merchant refunds'}</h1>
        </div>
        <div className="dw-actions">
          {!wallet ? (
            <button type="button" className="dw-solid" onClick={link} disabled={!!busy}>
              <WalletCards /> Connect Varial
            </button>
          ) : (
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                setWallet(undefined)
                setFunds(undefined)
                setPage(undefined)
                setReview(undefined)
                setMessage('Wallet detached here. Manage site permissions in Varial.')
              }}
            >
              Detach {short(me)}
            </button>
          )}
          {!buying && !blocked && (
            <>
              <a className="batch-link" href="#/settlement">
                Check a payout CSV →
              </a>
              <a className="batch-link" href="#/pilot/retry">
                Before you retry a payout →
              </a>
            </>
          )}
        </div>
        <div className="art-stage">
          <WalletArt buying={buying} busy={!!busy} />
        </div>
      </div>
      {wallet && (
        <div className="dw-wallet">
          <span>
            <strong>Testnet wallet</strong>
            <code>{me}</code>
          </span>
          {funds ? (
            <span>
              <strong>{fmt(funds.spendable)} XLM available</strong>
              <small>
                {fmt(funds.reserved)} XLM reserved ·{' '}
                {funds.line
                  ? funds.line.authorized
                    ? fmt(funds.line.spendable) + ' USDC available'
                    : 'USDC authorization required'
                  : 'No USDC trustline'}
              </small>
            </span>
          ) : (
            <span>{balanceError ? 'Balances unavailable' : 'Checking balances…'}</span>
          )}
          <button
            disabled={blocked}
            onClick={() => void run('Refreshing balances…', (active) => updateFunds(me, active))}
          >
            <RefreshCw /> Refresh balances
          </button>
        </div>
      )}
      <div ref={panel} className="dw-feedback" tabIndex={-1}>
        <div role="status" aria-live="polite">
          {busy || message}
        </div>
        {error && <p role="alert">{error}</p>}
        {review && (
          <ReviewPanel data={review} busy={!!busy} sign={sign} back={() => setReview(undefined)} />
        )}
        {pending && (
          <section className="dw-card">
            <h2>Confirmation pending</h2>
            <p>Do not pay again. Save this transaction hash before leaving.</p>
            <code>{pending.hash}</code>
            {pending.id && (
              <p>
                Order <code>{pending.id}</code>
              </p>
            )}
            {pending.intent.action === 'buy' && (
              <p>
                Purchase nonce <code>{pending.intent.key}</code>
              </p>
            )}
            {pending.intent.action === 'pay_part' && (
              <p>
                Installment <code>{pending.intent.key}</code>
              </p>
            )}
            <button
              disabled={!!busy}
              onClick={() => void run('Checking the same hash…', (active) => finish(pending, active))}
            >
              Recheck confirmation
            </button>
          </section>
        )}
        {receipt && (
          <section className="dw-card">
            <h2>
              <Check /> {actionLabel[receipt.intent.action]} confirmed
            </h2>
            <p>Testnet transaction</p>
            <code>{receipt.hash}</code>
            {receipt.id && (
              <>
                <p>Order</p>
                <code>{receipt.id}</code>
                <Receipt id={receipt.id} onOpen={onOpen} />
              </>
            )}
          </section>
        )}
      </div>
      {!review && !pending && (
        <div className={'dw-columns' + (buying ? ' dw-buy' : '')}>
          {buying ? (
            <PurchaseForm
              target={target}
              setTarget={setTarget}
              amount={amount}
              setAmount={setAmount}
              asset={asset}
              setAsset={setAsset}
              nonce={nonce}
              connected={!!wallet}
              blocked={blocked}
              link={link}
              preview={preview}
            />
          ) : (
            <>
              <aside className="dw-card dw-list">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    load(lookup)
                  }}
                >
                  <label>
                    Load order by ID
                    <input
                      autoComplete="off"
                      spellCheck={false}
                      required
                      disabled={blocked}
                      value={lookup}
                      placeholder="64 hexadecimal characters"
                      onChange={(e) => setLookup(e.target.value)}
                    />
                  </label>
                  <div className="dw-actions">
                    <button type="submit" disabled={blocked}>
                      Load order
                    </button>
                    <button type="button" disabled={blocked} onClick={() => discover()}>
                      Find recent
                    </button>
                    {page && (
                      <button type="button" disabled={blocked} onClick={() => discover(page)}>
                        More events
                      </button>
                    )}
                  </div>
                </form>
                <small>
                  Searches this contract’s {me ? 'events for your wallet' : 'public events'}. Results
                  stay in this tab.
                </small>
                <div className="dw-head">
                  <h2>Orders</h2>
                  <select
                    aria-label="Filter orders by status"
                    disabled={blocked}
                    value={filter}
                    onChange={(e) => changeFilter(e.target.value)}
                  >
                    {[
                      'All',
                      'Unpaid',
                      'Purchased',
                      'Approved',
                      'Partial',
                      'Refunded',
                      'Needs review',
                    ].map((f) => (
                      <option key={f} value={f}>
                        {f === 'Refunded' ? 'Settled' : f}
                      </option>
                    ))}
                  </select>
                </div>
                {!!rows.length && (
                  <div className="dw-scope" role="group" aria-label="Order source">
                    {[false, true].map((example) => (
                      <button
                        key={String(example)}
                        type="button"
                        aria-pressed={archived === example}
                        disabled={blocked}
                        onClick={() => {
                          setArchived(example)
                          changeFilter('All')
                        }}
                      >
                        {example ? 'Examples' : 'This tab'}
                      </button>
                    ))}
                  </div>
                )}
                {archived && !extension && (
                  <small role="alert">
                    The Varial archive could not be checked. That example is excluded.
                  </small>
                )}
                <QueueSummary
                  key={String(archived) + filter + rows.length}
                  view={view}
                  disabled={blocked}
                  archived={archived}
                  filtered={filter !== 'All'}
                  changeFilter={changeFilter}
                />
                <div className="dw-orders">
                  {visible.map(({ order: item, at, state }) => (
                    <button
                      type="button"
                      className="dw-row"
                      key={item.id}
                      disabled={blocked}
                      aria-pressed={item.id === order?.id}
                      onClick={() => {
                        setSelected(item.id)
                        setAmount('')
                        setReceipt(undefined)
                        if (matchMedia('(max-width:820px)').matches)
                          requestAnimationFrame(() => orderPanel.current?.focus())
                      }}
                    >
                      <span>
                        {state === 'Needs review'
                          ? 'Check order'
                          : fmt(item.amount) + ' ' + unit(item.asset)}{' '}
                        <small>{short(item.id)}</small>
                      </span>
                      <span>
                        {state === 'Refunded'
                          ? item.paid === item.amount
                            ? 'Fully refunded'
                            : 'Approval paid'
                          : state}{' '}
                        <small>
                          {state === 'Partial' || state === 'Approved'
                            ? fmt(item.approved - item.paid) + ' ' + unit(item.asset) + ' due'
                            : at
                              ? 'Session'
                              : isVarial(item.id)
                                ? 'Varial'
                                : 'Replay'}
                        </small>
                      </span>
                    </button>
                  ))}
                  {!visible.length && <p>No matching orders. Try another filter or load an ID.</p>}
                </div>
              </aside>
              <OrderDetails
                selectedRow={selectedRow}
                orderPanel={orderPanel}
                load={load}
                blocked={blocked}
                account={wallet?.account}
                amount={amount}
                setAmount={setAmount}
                preview={preview}
                onOpen={onOpen}
              />
            </>
          )}
        </div>
      )}
      <div className="dw-foot">
        <span>
          Use Varial (formerly Freighter) on desktop. Test assets only. Each action requires your
          signature.
        </span>
        {wallet && !funds?.line && !review && !pending && (
          <details>
            <summary>Need a Circle USDC trustline?</summary>
            <p>
              Allow your account to receive Testnet USDC. One additional base reserve stays locked while
              the trustline exists. No coins are purchased.
            </p>
            <code>{ISSUER}</code>
            <button disabled={blocked} onClick={() => preview(true)}>
              Review trustline
            </button>
          </details>
        )}
      </div>
    </div>
  )
}
