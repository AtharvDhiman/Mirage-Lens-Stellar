import { isId, XLM, formatAmount } from '../chain'
import type { Proof } from '../verify'
import type { Ledger } from './claims'
import type { Context } from './receipt-context'

// No fetching a pasted URL. The only accepted link is an exact Testnet transaction path.
export function publicTransaction(value: string) {
  const text = value.trim()
  const parsed = /^(?:https:\/\/stellar\.expert\/explorer\/testnet\/tx\/)?([a-fA-F0-9]{64})$/.exec(text)
  return parsed?.[1].toLowerCase()
}

export function compareTransaction(proof: Proof, ledger: Ledger, clue?: Context['operation']) {
  const operation =
    proof.kind === 'purchase'
      ? 'Purchase'
      : proof.kind === 'approval'
        ? 'Approval'
        : proof.kind === 'refund'
          ? 'Installment'
          : 'Other'
  const shown = formatAmount(proof.amount) + (proof.asset === XLM ? ' XLM' : ' USDC')
  const printedDisagreement = clue && clue !== 'Unclear' && clue !== operation
  const inOrder = isId(proof.id) && proof.id === ledger.orderId
  const sameReceipt =
    inOrder &&
    ledger.receipts?.some(
      (r) =>
        r.hash === proof.hash &&
        r.kind === proof.kind &&
        r.ledger === proof.ledger &&
        r.amount === formatAmount(proof.amount),
    ) &&
    ledger.asset === (proof.asset === XLM ? 'XLM' : 'USDC')
  const explanation =
    operation === 'Other'
      ? 'Direct transfer outside Mirage Lens. It cannot count toward a refund.'
      : !inOrder
        ? 'Different order. Do not apply this transaction to the order shown here.'
        : !sameReceipt
          ? 'This order ID matches, but the transaction is absent from the checked rows here. Recheck the complete order.'
          : operation === 'Approval'
            ? 'The merchant approved this amount. No funds moved.'
            : operation === 'Purchase'
              ? 'A purchase sent funds from the buyer to the merchant. This is not a refund.'
              : 'This installment is already in the checked rows. It is counted only once.'
  return {
    operation,
    shown,
    explanation,
    disagreement: !!printedDisagreement,
    sameReceipt: !!sameReceipt,
  }
}
