export const previousSchema = 'mirage-study-v1'
export const schema = 'mirage-study-v2'
export const easeRatings: Record<number, string> = {
  1: 'Very difficult',
  2: 'Difficult',
  3: 'Somewhat difficult',
  4: 'Neutral',
  5: 'Somewhat easy',
  6: 'Easy',
  7: 'Very easy',
}
export const answeredOutcomes = { independent: 'On my own', assisted: 'With help' }
export const stoppedOutcomes = { abandoned: 'I stopped early', technical: 'A technical problem' }
export const devices = { phone: 'Phone', tablet: 'Tablet', computer: 'Computer' }
export const barriers = {
  none: 'Nothing got in the way',
  navigation: 'Switching tabs',
  finding: 'Finding the right view',
  amounts: 'Reading the amounts',
  proof: 'Checking payments',
  download: 'Saving or opening files',
  controls: 'Text or controls',
  scan: 'Reading the scan result',
  other: 'Something else',
}

type Question = {
  id: string
  label: string
  options: Record<string, string>
  expected: string
  guidance: string
}

export type Task = {
  id: string
  title: string
  href: string
  prompt: string
  questions: Question[]
  debrief: string
}

// Keep the debrief off the task screen. These keys also define the export vocabulary.
export const tasks: Task[] = [
  {
    id: 'buyer',
    title: 'Buyer · Check a refund',
    href: '#/demo/partial',
    prompt:
      'The store says it refunded 40 XLM. Check the receipt and transfers. Would you close the ticket?',
    questions: [
      {
        id: 'ticket',
        label: 'What would you do?',
        options: { close: 'Close the ticket', open: 'Keep the ticket open' },
        expected: 'open',
        guidance: 'Keep the ticket open until the buyer receives the remaining 15 XLM.',
      },
      {
        id: 'amount',
        label: 'How much reached the buyer and what’s due?',
        options: {
          xlm15: '15 XLM in, 25 XLM due',
          xlm25: '25 XLM in, 15 XLM due',
          xlm40: '40 XLM in, 0 XLM due',
        },
        expected: 'xlm25',
        guidance: 'Subtract the checked payment of 25 XLM from the 40 XLM approval.',
      },
      {
        id: 'transfer',
        label: 'How did you treat the other transfer?',
        options: {
          credited: 'Counted as a refund',
          repeat: 'Excluded as duplicate',
          recipient: 'Wrong recipient',
        },
        expected: 'recipient',
        guidance:
          'Compare the destination with the original buyer. The other transfer went to someone else.',
      },
    ],
    debrief:
      'Keep the ticket open. Only 25 XLM reached the buyer. A transfer to another wallet cannot pay the 15 XLM still due.',
  },
  {
    id: 'support',
    title: 'Support · Save evidence',
    href: '#/demo/partial',
    prompt:
      'Use the fictional receipt to prepare a report for the store. Save the smallest useful report that protects the buyer. Decide what to ask for. Do not send anything.',
    questions: [
      {
        id: 'report',
        label: 'Which file did you save?',
        options: {
          image: 'Receipt image',
          replay: 'Full replay',
          masked: 'Masked JSON',
          none: 'I didn’t save a file',
        },
        expected: 'masked',
        guidance:
          'Choose Masked JSON. A receipt image or full replay could expose personal details or linkable references.',
      },
      {
        id: 'request',
        label: 'What would you request?',
        options: {
          approval: 'Another refund approval',
          missing: '15 XLM or transfer ID',
          none: 'Nothing more',
        },
        expected: 'missing',
        guidance: 'Approval already exists. Ask for the 15 XLM still due or a transfer ID to check.',
      },
    ],
    debrief:
      'The masked JSON contains the amounts and shortened references. Ask for the missing 15 XLM or the transaction reference. Keep the original receipt private.',
  },
  {
    id: 'queue',
    title: 'Merchant · Unpaid orders',
    href: '#/merchant',
    prompt:
      'Review the archived orders. Find the unpaid refunds, total the balance due in each asset and save a report of just those orders.',
    questions: [
      {
        id: 'due',
        label: 'How much is due?',
        options: {
          full: '40 XLM and 2 USDC',
          partial: '15 XLM and 0 USDC',
          nothing: '0 XLM and 0 USDC',
        },
        expected: 'partial',
        guidance: 'Read Remaining for each asset. Only one XLM order still has a balance due.',
      },
      {
        id: 'rows',
        label: 'How many orders are in the CSV, excluding the header?',
        options: { one: '1 order', two: '2 orders', all: '4 orders', none: 'No file saved' },
        expected: 'one',
        guidance: 'Set the filter to Unpaid before downloading the CSV. Check for a single data row.',
      },
    ],
    debrief:
      'Filter the archived examples by Unpaid, then use Masked CSV. One data row remains, with 15 XLM due. All approved USDC has been paid.',
  },
  {
    id: 'usdc',
    title: 'Merchant · Equal payouts',
    href: '#/demo/usdc',
    prompt:
      'Two USDC transfers show the same amount. Decide whether both count and what the purchase finally cost the buyer.',
    questions: [
      {
        id: 'payouts',
        label: 'What did the payment records show?',
        options: {
          repeat: 'One payment repeated',
          separate: 'Two distinct installment IDs',
          approval: 'Approval without a transfer',
        },
        expected: 'separate',
        guidance:
          'Compare the installment IDs on the two transfers. Equal amounts can be separate payments.',
      },
      {
        id: 'net',
        label: 'What did the buyer spend after the refund?',
        options: { zero: '0 USDC', one: '1 USDC', two: '2 USDC' },
        expected: 'one',
        guidance: 'Subtract both 1 USDC installments from the 3 USDC purchase. The net cost is 1 USDC.',
      },
    ],
    debrief:
      'The two 1 USDC payments have different installment IDs. The buyer received the approved 2 USDC on a 3 USDC purchase, leaving a net cost of 1 USDC.',
  },
  {
    id: 'anchor',
    title: 'Support · Check a provider report',
    href: '#/scan',
    prompt:
      'Open “Compare an anchor refund report” and choose “Try a mixed refund”. Use only the fictional report. Decide how to handle the payments and fees.',
    questions: [
      {
        id: 'matched',
        label: 'How much matches the checked payouts?',
        options: { xlm25: '25 XLM', xlm40: '40 XLM', xlm15: '15 XLM' },
        expected: 'xlm25',
        guidance:
          'The checked transaction matches 25 XLM. A reference outside Stellar needs a separate check.',
      },
      {
        id: 'action',
        label: 'What would you do with the outside payment?',
        options: {
          count: 'Count it as paid',
          check: 'Request settlement evidence',
          discard: 'Assume it failed',
        },
        expected: 'check',
        guidance: 'Ask the provider for a destination and settlement record.',
      },
      {
        id: 'fees',
        label: 'How much of the fee counts toward the wallet refund?',
        options: { none: 'None', fee: '0.5 XLM', all: 'The full reported amount' },
        expected: 'none',
        guidance: 'A processing charge is separate from the amount sent back.',
      },
    ],
    debrief:
      'One payout matches a checked transfer. The external payment needs independent evidence. Fees cannot fill the gap.',
  },
  {
    id: 'scan',
    title: 'Buyer · Read a scan',
    href: '#/scan',
    prompt:
      'Choose “Try sample receipt”. Read the fictional receipt and compare it with the returned amount. Decide what you can confirm. Leave your own images and wallet out of this exercise.',
    questions: [
      {
        id: 'claim',
        label: 'What does the receipt say was paid?',
        options: { xlm15: '15 XLM', xlm25: '25 XLM', xlm40: '40 XLM' },
        expected: 'xlm40',
        guidance: 'Look at the printed refund line. The store claims it paid 40 XLM.',
      },
      {
        id: 'returned',
        label: 'How much does the app show as returned?',
        options: { xlm15: '15 XLM', xlm25: '25 XLM', xlm40: '40 XLM' },
        expected: 'xlm25',
        guidance: 'Returned shows the checked payments for this order. Their total is 25 XLM.',
      },
      {
        id: 'proof',
        label: 'Which evidence would confirm the rest reached the buyer?',
        options: {
          image: 'A receipt marked Paid',
          edit: 'Corrected scan text',
          payout: 'A verified payout to the buyer',
        },
        expected: 'payout',
        guidance: 'Check the transfer, destination and order. Text alone cannot show funds arrived.',
      },
    ],
    debrief:
      'The printed 40 XLM exceeds the checked 25 XLM by 15 XLM. Reading or correcting the receipt leaves the payment history unchanged. Verify the missing payout against the order and the original buyer.',
  },
  {
    id: 'trace',
    title: 'Support · Trace a receipt total',
    href: '#/demo/usdc',
    prompt:
      'A customer has a receipt for 1 USDC without a transaction ID. Open “Which payouts add up to my receipt?” below the timeline. Enter 1, keep the latest cutoff and find combinations. Decide which payout you can identify.',
    questions: [
      {
        id: 'possibilities',
        label: 'How many combinations fit the receipt?',
        options: { none: 'None', one: 'One', two: 'Two' },
        expected: 'two',
        guidance: 'Two separate 1 USDC installments fit the receipt.',
      },
      {
        id: 'selection',
        label: 'What would you link to the receipt?',
        options: {
          first: 'The first payout',
          last: 'The latest payout',
          both: 'Both payouts',
          wait: 'Wait for the full reference',
        },
        expected: 'wait',
        guidance: 'A full reference can distinguish equal amounts. Check the order and recipient too.',
      },
      {
        id: 'total',
        label: 'How much did this order return?',
        options: { one: '1 USDC', two: '2 USDC', three: '3 USDC' },
        expected: 'two',
        guidance:
          'The order returned two installments of 1 USDC. The receipt adds nothing to that total.',
      },
    ],
    debrief:
      'Both transfers reached the buyer. A matching amount cannot identify which one the receipt describes.',
  },
  {
    id: 'batch',
    title: 'Support · Review a payout batch',
    href: '#/settlement',
    prompt:
      'Use only the Testnet replay. Select tickets R-102, R-103, R-104 and R-101 to inspect their evidence. Decide which cases need follow-up. Leave your own files out of this task.',
    questions: [
      {
        id: 'allocation',
        label: 'How would you handle R-102 and R-103?',
        options: {
          both: 'Count the payment for both',
          first: 'Credit the earlier ticket',
          hold: 'Hold both for review',
        },
        expected: 'hold',
        guidance:
          'Both tickets claim the same operation. Ask the payout team which ticket it belongs to.',
      },
      {
        id: 'gap',
        label: 'How much is unaccounted for on R-104?',
        options: { none: '0 XLM', two: '2 XLM', seven: '7 XLM', nine: '9 XLM' },
        expected: 'two',
        guidance:
          'R-104 expects 9 XLM and has evidence for 7 XLM. Ask for evidence of the other 2 XLM before considering another payment.',
      },
      {
        id: 'closure',
        label: 'What is the next step for R-101?',
        options: {
          confirm: 'Check approval and allocation',
          close: 'Close on the amount alone',
          repay: 'Resend the full amount',
        },
        expected: 'confirm',
        guidance:
          'Two payments total the expected 10 XLM. Check the original records to confirm they were intended for R-101.',
      },
    ],
    debrief:
      'One Stellar transaction can contain multiple payments. Check which operation belongs to each ticket before closing it.',
  },
]
