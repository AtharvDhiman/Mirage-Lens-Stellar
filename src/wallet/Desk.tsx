import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronRight, Copy, RefreshCw, WalletCards } from 'lucide-react'
import {
  CONTRACT,
  ISSUER,
  NETWORK,
  USDC,
  XLM,
  formatAmount as fmt,
  parseAmount,
  readOrder,
  type Order,
} from '../chain'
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
import {
  available,
  hex,
  max,
  newId,
  orderId,
  recent,
  status,
  unit,
  type Funds,
  type Window,
} from './ledger'
import './desk.css'

type Props = {
  mode: 'customer' | 'merchant'
  orderId?: string
  onOpen: (id: string) => void
  examples?: Order[]
}
type Seen = { order: Order; at?: string }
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
const actionLabel = {
  buy: 'Purchase',
  approve_refund: 'Approve refund',
  pay_part: 'Send installment',
  trust: 'Open USDC trustline',
}

function Receipt({ id, onOpen }: { id: string; onOpen: Props['onOpen'] }) {
  const [feedback, setFeedback] = useState('')
  const url = new URL('#/verify/' + id, location.origin + location.pathname).href
  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      setFeedback('Receipt link copied.')
    } catch {
      setFeedback('Select the link below to copy it manually.')
    }
  }
  return (
    <div className="dw-share">
      <p>The public link reveals this order’s addresses, amounts and history.</p>
      <div className="dw-actions">
        <button type="button" onClick={() => onOpen(id)}>
          Inspect proof <ArrowUpRight />
        </button>
        <button type="button" onClick={copy}>
          <Copy /> Copy receipt link
        </button>
      </div>
      <small role="status">{feedback}</small>
      {feedback.startsWith('Select') && <code>{url}</code>}
    </div>
  )
}

function ReviewPanel({
  data,
  sign,
  back,
  busy,
}: {
  data: Review
  sign: () => void
  back: () => void
  busy: boolean
}) {
  const { intent: i, id, fee, sender, receiver, base, ledger, tx } = data
  const isTrust = i.action === 'trust'
  const promise = i.action === 'approve_refund'
  const ticker = unit(i.asset)
  return (
    <section className="dw-card dw-review" aria-label="Transaction review">
      <span className="dw-caption">Review before signing · Testnet</span>
      <h2>
        {actionLabel[i.action]}
        {!isTrust && ' · ' + fmt(i.amount) + ' ' + ticker}
      </h2>
      <p>
        {isTrust
          ? 'Reserve ' +
            fmt(base) +
            ' XLM to accept Circle Testnet USDC up to ' +
            fmt(max) +
            ' USDC. This adds no tokens.'
          : promise
            ? 'Record a single, immutable promise. No refund moves and no funds are reserved.'
            : i.action === 'buy'
              ? 'Pay this merchant now. A purchase does not guarantee delivery.'
              : 'Transfer to the original buyer now. Remaining afterward: ' +
                fmt(i.order!.approved - i.order!.paid - i.amount) +
                ' ' +
                ticker +
                '.'}
      </p>
      <dl>
        <dt>Network</dt>
        <dd>{NETWORK}</dd>
        <dt>Signer</dt>
        <dd>
          <code>{i.sender}</code>
        </dd>
        {i.target && (
          <>
            <dt>{i.action === 'buy' ? 'Merchant' : 'Original buyer'}</dt>
            <dd>
              <code>{i.target}</code>
            </dd>
          </>
        )}
        {id && (
          <>
            <dt>Order</dt>
            <dd>
              <code>{id}</code>
            </dd>
          </>
        )}
        {i.action === 'pay_part' && (
          <>
            <dt>Installment</dt>
            <dd>
              <code>{i.key}</code>
            </dd>
          </>
        )}
        {i.action === 'buy' && (
          <>
            <dt>Nonce</dt>
            <dd>
              <code>{i.key}</code>
            </dd>
          </>
        )}
        {!isTrust && (
          <>
            <dt>Contract</dt>
            <dd>
              <code>{CONTRACT}</code>
            </dd>
            <dt>Token</dt>
            <dd>
              <code>{i.asset}</code>
            </dd>
          </>
        )}
        {ticker === 'USDC' && (
          <>
            <dt>USDC issuer</dt>
            <dd>
              <code>{ISSUER}</code>
            </dd>
          </>
        )}
        <dt>Available</dt>
        <dd>
          {fmt(sender.spendable)} XLM after {fmt(sender.reserved)} reserved
          {sender.line && ' · ' + fmt(sender.line.spendable) + ' USDC'}
        </dd>
        {receiver && (
          <>
            <dt>Other account</dt>
            <dd>
              {fmt(receiver.reserved)} XLM reserved
              {ticker === 'USDC' && receiver.line && ' · room for ' + fmt(receiver.line.room) + ' USDC'}
            </dd>
          </>
        )}
        <dt>Maximum fee</dt>
        <dd>
          {fmt(fee)} XLM · ledger {ledger}
        </dd>
        <dt>Expires</dt>
        <dd>{new Date(Number(tx.timeBounds?.maxTime) * 1000).toUTCString()}</dd>
      </dl>
      <div className="dw-actions">
        <button type="button" className="dw-solid" disabled={busy} onClick={sign}>
          Sign in Varial and submit
        </button>
        <button type="button" disabled={busy} onClick={back}>
          Cancel review
        </button>
      </div>
    </section>
  )
}

export default function Desk(props: Props) {
  return <Workspace key={props.mode + (props.orderId ?? '')} {...props} />
}

function Workspace({ mode, orderId: initial, onOpen, examples = [] }: Props) {
  const buying = mode === 'customer'
  const [wallet, setWallet] = useState<Connected>()
  const [funds, setFunds] = useState<Funds>()
  const [balanceError, setBalanceError] = useState(false)
  const [rows, setRows] = useState(() => [...session.values()].reverse())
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
  const list: Seen[] = [
    ...rows,
    ...examples.filter((o) => !rows.some((x) => x.order.id === o.id)).map((order) => ({ order })),
  ]
  const visible = list.filter(({ order }) => filter === 'All' || status(order) === filter)
  const selectedRow = visible.find(({ order }) => order.id === selected) ?? visible[0]
  const order = selectedRow?.order
  const approved = !!order?.approved
  const limit = order ? (approved ? order.approved - order.paid : order.amount) : 0n
  const me = wallet?.account ?? ''
  const wrong = !buying && order && me && order.merchant !== me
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
            <>
              <form
                className="dw-card"
                onSubmit={(e) => {
                  e.preventDefault()
                  preview()
                }}
              >
                <h2>Purchase details</h2>
                <label>
                  Merchant account
                  <input
                    autoComplete="off"
                    spellCheck={false}
                    required
                    disabled={blocked}
                    value={target}
                    placeholder="G… full Stellar address"
                    onChange={(e) => setTarget(e.target.value)}
                  />
                </label>
                <div className="dw-pair">
                  <label>
                    Amount
                    <input
                      required
                      inputMode="decimal"
                      disabled={blocked}
                      value={amount}
                      placeholder="100"
                      onChange={(e) => setAmount(e.target.value)}
                    />
                  </label>
                  <label>
                    Asset
                    <select disabled={blocked} value={asset} onChange={(e) => setAsset(e.target.value)}>
                      <option value={XLM}>XLM</option>
                      <option value={USDC}>USDC · Circle</option>
                    </select>
                  </label>
                </div>
                {asset === USDC && (
                  <p>
                    Circle Testnet issuer<code>{ISSUER}</code>
                  </p>
                )}
                <details>
                  <summary>Generated purchase nonce</summary>
                  <code>{nonce}</code>
                </details>
                {wallet ? (
                  <button type="submit" className="dw-solid" disabled={blocked}>
                    Review purchase <ChevronRight />
                  </button>
                ) : (
                  <button type="button" onClick={link} disabled={blocked}>
                    Connect wallet to review
                  </button>
                )}
              </form>
              <aside className="dw-card dw-notes">
                <span className="dw-caption">Before you pay</span>
                <h2>Keep the order receipt</h2>
                <p>
                  Both parties need funded Testnet accounts. A payment goes directly to the merchant.
                </p>
                <p>
                  Save the order link and recipient after signing. Match them against your purchase
                  before counting a refund.
                </p>
                <p>Only use a Testnet wallet. Addresses, amounts and actions will be public.</p>
              </aside>
            </>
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
                    onChange={(e) => {
                      setFilter(e.target.value)
                      setAmount('')
                    }}
                  >
                    {['All', 'Purchased', 'Approved', 'Partial', 'Refunded'].map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </div>
                {visible.map(({ order: item, at }) => (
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
                    }}
                  >
                    <span>
                      {fmt(item.amount)} {unit(item.asset)} <small>{short(item.id)}</small>
                    </span>
                    <span>
                      {status(item)} <small>{at ? 'Session' : 'Replay'}</small>
                    </span>
                  </button>
                ))}
                {!visible.length && <p>No matching orders. Try another filter or load an ID.</p>}
              </aside>
              <section className="dw-card dw-order">
                {!order ? (
                  <h2>Select a purchase to inspect</h2>
                ) : (
                  <>
                    <div className="dw-head">
                      <span className="dw-caption">
                        {selectedRow.at
                          ? 'Contract read · ' + selectedRow.at
                          : 'Replay · read-only example'}
                      </span>
                      <button type="button" disabled={blocked} onClick={() => load(order.id)}>
                        <RefreshCw /> Refresh
                      </button>
                    </div>
                    <h2>
                      {approved
                        ? fmt(limit) + ' ' + unit(order.asset) + ' remaining'
                        : 'Awaiting approval'}
                    </h2>
                    <div className="dw-numbers">
                      {(
                        [
                          ['Purchase', order.amount],
                          ['Approved', order.approved],
                          ['Paid', order.paid],
                        ] as const
                      ).map(([title, value]) => (
                        <span key={title}>
                          {title}
                          <strong>
                            {fmt(value)} {unit(order.asset)}
                          </strong>
                        </span>
                      ))}
                    </div>
                    <dl>
                      <dt>Order ID</dt>
                      <dd>
                        <code>{order.id}</code>
                      </dd>
                      <dt>Original buyer</dt>
                      <dd>
                        <code>{order.buyer}</code>
                      </dd>
                      <dt>Merchant</dt>
                      <dd>
                        <code>{order.merchant}</code>
                      </dd>
                    </dl>
                    <h3>Installments · {order.parts.length}</h3>
                    {order.parts.map((part) => (
                      <details key={part.id}>
                        <summary>
                          {fmt(part.amount)} {unit(order.asset)} · ledger {part.ledger}
                        </summary>
                        <code>{part.id}</code>
                      </details>
                    ))}
                    {!order.parts.length && <p>No recorded payouts.</p>}
                    {limit > 0n && (
                      <div className="dw-payment">
                        <h3>{approved ? 'Send a refund' : 'Approve an amount'}</h3>
                        {wrong ? (
                          <p role="alert">The connected account is not the original merchant.</p>
                        ) : !wallet ? (
                          <p>
                            Only the original merchant can{' '}
                            {approved ? 'send funds to this buyer' : 'approve a refund'}. Connect Varial
                            to continue.
                          </p>
                        ) : !selectedRow.at ? (
                          <p>Refresh this replay to read Testnet before signing.</p>
                        ) : (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault()
                              preview()
                            }}
                          >
                            <label>
                              {approved ? 'Installment' : 'Approval'} in {unit(order.asset)}
                              <input
                                required
                                disabled={blocked}
                                inputMode="decimal"
                                placeholder={'Up to ' + fmt(limit)}
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                              />
                            </label>
                            <div className="dw-actions">
                              <button
                                type="button"
                                disabled={blocked}
                                onClick={() => setAmount(fmt(limit))}
                              >
                                {approved ? 'Fill remaining' : 'Full amount'}
                              </button>
                              <button type="submit" disabled={blocked} className="dw-solid">
                                {approved ? 'Review payout' : 'Review approval'}
                              </button>
                            </div>
                          </form>
                        )}
                        {!approved && (
                          <p>
                            Approval records a promise once. It moves no money and guarantees no funding.
                          </p>
                        )}
                      </div>
                    )}
                    <Receipt id={order.id} onOpen={onOpen} />
                  </>
                )}
              </section>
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
