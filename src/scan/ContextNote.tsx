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
  const labels = [refund && 'Refund wording', change && 'Change', paid && 'Paid wording'].filter(Boolean)
  return (
    <div
      data-testid="context-note"
      data-refund={refund}
      data-change={change}
      data-paid={paid}
      className="context-note"
    >
      <div>
        <strong>Receipt clues</strong>
        {labels.length ? (
          labels.map((label) => <span key={String(label)}>{label}</span>)
        ) : (
          <span>No clear keywords</span>
        )}
      </div>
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
