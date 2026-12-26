import { useState } from 'react'
import { ArrowUpRight, Copy, Download } from 'lucide-react'
import { CONTRACT, ISSUER, NETWORK, formatAmount as fmt } from '../chain'
import type { Review } from './flow'
import { max, unit } from './ledger'
import { maskedQueueCsv, type queue } from './queue'

export const actionLabel = {
  buy: 'Purchase',
  approve_refund: 'Approve refund',
  pay_part: 'Send installment',
  trust: 'Open USDC trustline',
}

export function QueueSummary({
  view,
  archived,
  disabled,
  filtered,
  changeFilter,
}: {
  view: ReturnType<typeof queue>
  archived: boolean
  disabled: boolean
  filtered: boolean
  changeFilter: (filter: string) => void
}) {
  const [notice, setNotice] = useState('')
  function exportCsv() {
    try {
      const csv = maskedQueueCsv(view.rows)
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const link = document.createElement('a')
      link.href = url
      link.download = archived ? 'refund-examples-masked.csv' : 'refund-session-masked.csv'
      try {
        link.click()
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 2000)
      }
      setNotice('Masked report prepared. Only the orders shown are included.')
    } catch {
      setNotice('Export unavailable. Check the order records and try again.')
    }
  }
  if (!view.rows.length) return null
  return (
    <section className="dw-queue" aria-label="Refund queue">
      <small aria-live="polite">
        {archived ? 'Archived examples' : 'Session reads'} · {view.rows.length}{' '}
        {view.rows.length === 1 ? 'order' : 'orders'} · {view.merchants}{' '}
        {view.merchants === 1 ? 'merchant' : 'merchants'}
      </small>
      {!!view.totals.length && (
        <table aria-label="Contract totals by asset for shown orders">
          <thead>
            <tr>
              <th scope="col">Asset</th>
              <th scope="col">Approved</th>
              <th scope="col">Paid</th>
              <th scope="col">Due</th>
            </tr>
          </thead>
          <tbody>
            {view.totals.map((t) => (
              <tr key={t.asset}>
                <th scope="row">{unit(t.asset)}</th>
                <td>{fmt(t.approved)}</td>
                <td>{fmt(t.paid)}</td>
                <td className={t.due ? 'dw-due' : ''}>{fmt(t.due)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!!view.review && (
        <small role="alert">
          Excluded from totals · {view.review} need review. Refresh before exporting.
        </small>
      )}
      <div className="dw-actions">
        {filtered ? (
          <button type="button" disabled={disabled} onClick={() => changeFilter('All')}>
            Show all
          </button>
        ) : (
          view.open > 0 && (
            <button type="button" disabled={disabled} onClick={() => changeFilter('Unpaid')}>
              {view.open} unpaid · View
            </button>
          )
        )}
        {!view.review && (
          <button type="button" disabled={disabled} onClick={exportCsv}>
            <Download /> Masked CSV
          </button>
        )}
      </div>
      {notice && <small role="status">{notice}</small>}
    </section>
  )
}

export function Receipt({ id, onOpen }: { id: string; onOpen: (id: string) => void }) {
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

export function ReviewPanel({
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
