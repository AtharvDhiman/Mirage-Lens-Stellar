import type { Context } from './receipt-context'

export function ContextNote({ signals }: { signals: Context }) {
  const { refund, paid, change, operation } = signals
  if (operation) {
    const detail = {
      Purchase: 'The screenshot shows a purchase call. Check the amount paid to the merchant.',
      Approval: 'The screenshot shows a refund approval. Approval alone moves no money.',
      Installment:
        'The screenshot shows an installment call. Check its recipient and amount in the order timeline.',
      Other: 'No recognized refund call is visible. A successful transaction could be unrelated.',
      Failed: 'This transaction appears to have failed.',
      Pending: 'This transaction appears to be pending.',
      Unclear:
        'The status or method is missing or ambiguous. Try a wider screenshot that shows the entire contract call.',
    }[operation]
    return (
      <div className="context-note" data-testid="context-note" data-operation={operation}>
        <div>
          <strong>Stellar explorer screenshot</strong>
          <span>{operation}</span>
        </div>
        <p>
          {detail} A screenshot cannot verify the contract, buyer or payment. Network fees and policy
          links do not count.
        </p>
      </div>
    )
  }
  if (signals.history)
    return (
      <div className="context-note" data-testid="context-note" data-history={signals.history}>
        <div>
          <strong>Contribution history</strong>
          <span>{signals.history}</span>
        </div>
        <p>
          {signals.history === 'Refund entry'
            ? 'A refund row appears in this activity. Check the original charge, recipient and reason. A reversal can also follow a rejection or dispute.'
            : signals.history === 'No refund visible'
              ? 'The visible rows show payments. An older refund may be outside the screenshot.'
              : 'Refund wording is visible but the activity is incomplete. Check a wider capture.'}{' '}
          The payment method and order status cannot establish a wallet credit.
        </p>
      </div>
    )
  const labels = [refund && 'Refund wording', change && 'Change', paid && 'Paid wording'].filter(Boolean)
  return (
    <div
      data-testid="context-note"
      data-badge={signals.badge}
      data-refund={refund}
      data-change={change}
      data-paid={paid}
      className="context-note"
    >
      <div>
        <strong>Receipt clues</strong>
        {signals.badge && <span>Printed status · {signals.badge}</span>}
        {labels.length || signals.badge ? (
          labels.map((label) => <span key={String(label)}>{label}</span>)
        ) : (
          <span>No clear keywords</span>
        )}
      </div>
      {signals.badge && (
        <p>
          Check which payment the label refers to. It may describe the original charge or a
          reimbursement. It cannot confirm a wallet credit.
        </p>
      )}
      {signals.enhanced && (
        <small>
          Extra contrast suggested {signals.enhanced.join(', ')}. Check the original print. This pass
          does not change dates, amounts or references.
        </small>
      )}
      <p>
        {refund
          ? 'Check whether the refund wording describes a store policy or an actual payment. '
          : 'A missing keyword does not rule out a refund. '}
        {change && 'Cash change is separate from a refund. '}
        {paid && '“Paid” can describe the original sale. '}
        Always confirm the transfer in the order timeline.
      </p>
    </div>
  )
}
