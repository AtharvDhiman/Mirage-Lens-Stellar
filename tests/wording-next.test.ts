import { describe, expect, it } from 'vitest'
import { assistedStatus } from '../src/scan/assisted-status'
import { parse } from '../src/scan/claims'
import { externalStage } from '../src/scan/external-stage'
import { classifyText, reviewText } from '../src/scan/status-model'

describe('Refund event and beneficiary on a single line', () => {
  it.each([
    ['Your linked wallet received a 63.01 XLM refund from the theatre.', 'Paid'],
    ['The refund of 0.0000001 USDC has reached your Stellar balance.', 'Paid'],
    ['The shopper collected a cash refund of £10 at the counter.', 'Paid'],
    ['Your savings account now reflects the refund of CHF 39.', 'Paid'],
    ['A €32 reimbursement cleared into the customer’s current account.', 'Paid'],
    ['My account statement lists the posted refund for NOK 510.', 'Paid'],
    ['The refund was posted. My current account was credited MXN 260.', 'Paid'],
    ['Your refund was authorized. We will send funds on Friday.', 'Approved'],
    ['Office approved the $72 refund but the payout has not started.', 'Approved'],
    ['The fee refund of 0.10 USDC was accepted. No credit yet.', 'Approved'],
    ['We have dispatched the refund of 41 XLM. Delivery may take a day.', 'Initiated'],
    ['Refund sent to your wallet with a bank trace number.', 'Initiated'],
    ['We sent you a refund of 2 USDC.', 'Initiated'],
    ['Our partner is routing your CHF 18 refund. Watch for a deposit.', 'Initiated'],
    ['Refund of $31 was queued until processing resumes.', 'Initiated'],
    ['The refund of 99 XLM could not be delivered. Retry later.', 'Failed'],
    ['Our processor declined your £95 refund. Please choose another account.', 'Failed'],
    ['The bank reversed our €7 refund from February.', 'Reversed'],
    ['A refund was clawed back from your account after it posted.', 'Reversed'],
    ['Status updated to RefundPending for the USD 9 transfer', 'Initiated'],
    ['Status changed to RefundFailed for a EUR 8 bank refund', 'Failed'],
  ])('reads the event without authorizing a payment in %s', (line, expected) => {
    const { status } = parse(line)
    const reading = status === 'Other rail' ? externalStage(line) : status
    expect(reading).toBe(expected)
    expect(assistedStatus(line)).toBe(expected)
    expect(reviewText(line)).not.toBe('Paid')
  })

  it.each(['$34.50', '₹1,200', 'CHF 76', '3,45 EUR', 'A$68', '¥4,500'])(
    'keeps external currency %s outside a Stellar claim',
    (amount) => {
      const line = 'Your balance now includes a refund of ' + amount + ' from the museum.'
      expect(parse(line)).toMatchObject({ status: 'Other rail', amount: '', asset: '' })
      expect(externalStage(line)).toBe('Paid')
      expect(assistedStatus(line)).toBe('Paid')
    },
  )

  it.each([
    'Invoice #24 was paid in full, 45 USDC',
    'Order paid 9 XLM',
    'The original payment has been posted for 5 USDC',
    'Is the refund in my account',
    'Confirm your refund posted to your bank account',
    'Your account shows a pending refund of 7 XLM',
    'We received your refund at our warehouse.',
    'The processor received a $17 refund',
    'Your card issuer received a $17 refund',
    'The refund was credited to your merchant account',
    'A $30 refund posted to my colleague’s card.',
    'Your bank account received a refund voucher.',
    'An acknowledgment of the refund arrived in my wallet',
    'Your refund was credited provisionally to your card.',
    'Your refund of $5.5.6 reached your wallet',
    'Your refund of $1,234,50 reached your wallet',
    'The refund of 0 XLM arrived in your account',
    'Your account includes a refund of -0.023 USDC',
    'Your card was credited with a -£15 refund',
    'The EUR 24 refund and 3 USDC reached your bank.',
    'The 3 USDC refund and 10 XLM arrived in your account.',
    'The refund was processed. Your order was paid.',
    'Refund confirmation delivered. The purchase posted to your card.',
    'Your account shows a refund subject to approval',
    'Our refund was credited to your account in error.',
    'Your refund did not reach your account.',
    'A refund should have posted to your account.',
    'The bank marked this as a sample refund posted to your card.',
    'Your refund was credited to your wallet.\nRefund withdrawn.',
    'A refund was credited to your account. ' + ' '.repeat(500) + 'Reversed.',
  ])('blocks credit in the app and classifier for %s', (line) => {
    expect(parse(line).status).not.toBe('Paid')
    expect(assistedStatus(line)).not.toBe('Paid')
    expect(reviewText(line)).not.toBe('Paid')
    expect(classifyText(line).prediction).not.toBe('Paid')
  })

  it('preserves the payment text, precise amount and references independently of wording', () => {
    const hash = 'af'.repeat(32)
    const line = 'Your account received a 0.0000003 XLM refund. Hash ' + hash
    expect(parse(line)).toMatchObject({ hash, status: 'Paid', asset: 'XLM', amount: '0.0000003' })
  })
})

describe('Separating money in transit, retained credits and unrelated transfers', () => {
  it.each([
    ['Your parking refund is making its way back to your account.', 'Initiated'],
    ['We forwarded the approved £41 refund to the acquirer today.', 'Initiated'],
    ['The replacement refund is in transit after the earlier attempt failed.', 'Initiated'],
    ['We are sending back €75 to your original payment method.', 'Initiated'],
    ['The refund of 6 XLM was broadcast and it has not posted yet.', 'Initiated'],
    ['The store authorized your CHF 96 refund for the cancelled train.', 'Approved'],
    ['We can confirm the publisher agreed to a refund of 51 USDC.', 'Approved'],
    ['A refund formerly pending has now posted to my checking account.', 'Paid'],
    ['The library applied a €18 refund to my prepaid card.', 'Paid'],
    ['A CHF 9 refund appears as a credit on your account.', 'Paid'],
    ['Your statement lists a debit reversing a £61 refund.', 'Reversed'],
    ['The €145 refund went back to the sender last Friday.', 'Reversed'],
    ['The processor has upheld the denial of the $5 refund.', 'Failed'],
    ['The refund request is under review in a dispute.', 'Unclear'],
  ])('separates stages in %s', (line, stage) => {
    expect(assistedStatus(line)).toBe(stage)
    expect(reviewText(line)).not.toBe('Paid')
  })

  it.each([
    'A gift of 8 USDC arrived in my wallet.',
    'Someone sent me 84 XLM for groceries.',
    'You received a bonus of 1 USDC in your wallet.',
    'Your wallet received a cash reward of 27 XLM.',
    'A supplier received a 12 USDC refund.',
    'The payment processor received the refund for settlement.',
    'The refund is going back to your card.',
    'A refund of £83 is being routed to your savings account.',
    'Your card account includes an authorization for a £23 refund.',
    'Your USD 60 refund shows as a negative entry on your statement.',
    'Your wallet shows a test refund of 13 USDC.',
    'The refund was credited to our account.',
    'Your account shows a deduction for the original refund.',
    'The refund was pending and could now be credited to my account.',
    'The refund was only offered to your wallet.',
    'Your statement shows the cancellation of your refund.',
    'Your account shows a refund hold.',
  ])('cannot infer money retained by a buyer in %s', (line) => {
    expect(assistedStatus(line)).not.toBe('Paid')
    expect(classifyText(line).prediction).not.toBe('Paid')
    expect(reviewText(line)).not.toBe('Paid')
  })
})
