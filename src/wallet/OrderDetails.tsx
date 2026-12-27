import type { RefObject } from 'react'
import { RefreshCw } from 'lucide-react'
import { formatAmount as fmt } from '../chain'
import { unit } from './ledger'
import { isVarial, observed, type queue } from './queue'
import { Receipt } from './DeskParts'

type Props = {
  selectedRow: ReturnType<typeof queue>['rows'][number] | undefined
  orderPanel: RefObject<HTMLElement | null>
  account: string | undefined
  amount: string
  setAmount: (text: string) => void
  blocked: boolean
  load: (id: string) => void
  preview: () => void
  onOpen: (id: string) => void
}

export default function OrderDetails({
  selectedRow,
  orderPanel,
  account,
  amount,
  setAmount,
  blocked,
  load,
  preview,
  onOpen,
}: Props) {
  const order = selectedRow?.order
  const approved = !!order?.approved
  const limit = order ? (approved ? order.approved - order.paid : order.amount) : 0n
  const wrong = order && account && order.merchant !== account
  const paidPercent = order && approved ? Number((order.paid * 10000n) / order.approved) / 100 : null
  return (
    <section className="dw-card dw-order" ref={orderPanel} tabIndex={-1} aria-label="Selected order">
      {!order || !selectedRow ? (
        <h2>Select a purchase to inspect</h2>
      ) : (
        <>
          <div className="dw-head">
            <span className="dw-caption">
              {selectedRow.at ? 'Contract read' : isVarial(order.id) ? 'Varial replay' : 'Replay'} ·{' '}
              {observed(selectedRow) || 'Archived example'}
            </span>
            <button type="button" disabled={blocked} onClick={() => load(order.id)}>
              <RefreshCw /> Refresh
            </button>
          </div>
          {selectedRow.state === 'Needs review' ? (
            <p role="alert">
              Installment records conflict with the contract totals. Refresh this order before taking
              action.
            </p>
          ) : (
            <>
              <h2>
                {approved ? fmt(limit) + ' ' + unit(order.asset) + ' remaining' : 'Awaiting approval'}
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
              {paidPercent !== null && (
                <div
                  className="refund-meter"
                  role="meter"
                  aria-label="Paid share of approved refund"
                  aria-valuenow={paidPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuetext={
                    fmt(order.paid) + ' of ' + fmt(order.approved) + ' ' + unit(order.asset) + ' paid'
                  }
                >
                  <span style={{ width: paidPercent + '%' }} />
                </div>
              )}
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
                  ) : !account ? (
                    <p>
                      Only the original merchant can{' '}
                      {approved ? 'send funds to this buyer' : 'approve a refund'}. Connect Varial to
                      continue.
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
                        <button type="button" disabled={blocked} onClick={() => setAmount(fmt(limit))}>
                          {approved ? 'Fill remaining' : 'Full amount'}
                        </button>
                        <button type="submit" disabled={blocked} className="dw-solid">
                          {approved ? 'Review payout' : 'Review approval'}
                        </button>
                      </div>
                    </form>
                  )}
                  {!approved && (
                    <p>Approval records a promise once. It moves no money and guarantees no funding.</p>
                  )}
                </div>
              )}
            </>
          )}
          <small className="dw-scope-note">
            {selectedRow.at
              ? 'Last contract read. Inspect proof to check each transfer.'
              : 'Archived example. Refresh for current contract totals.'}
          </small>
          <Receipt key={order.id} id={order.id} onOpen={onOpen} />
        </>
      )}
    </section>
  )
}
