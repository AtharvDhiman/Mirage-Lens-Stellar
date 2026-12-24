export const schema = 'mirage-study-v1'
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
  other: 'Something else',
}

type Question = {
  id: string
  label: string
  options: Record<string, string>
  expected: string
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
      },
      {
        id: 'rows',
        label: 'How many orders are in the CSV, excluding the header?',
        options: { one: '1 order', two: '2 orders', all: '4 orders', none: 'No file saved' },
        expected: 'one',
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
      },
      {
        id: 'net',
        label: 'What did the buyer spend after the refund?',
        options: { zero: '0 USDC', one: '1 USDC', two: '2 USDC' },
        expected: 'one',
      },
    ],
    debrief:
      'The two 1 USDC payments have different installment IDs. The buyer received the approved 2 USDC on a 3 USDC purchase, leaving a net cost of 1 USDC.',
  },
]
