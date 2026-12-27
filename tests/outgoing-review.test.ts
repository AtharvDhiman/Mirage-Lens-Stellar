import { expect, it } from 'vitest'
import { assistedStatus } from '../src/scan/assisted-status'
import { classifyText } from '../src/scan/status-model'
import { parse } from '../src/scan/claims'

it.each([
  'Payment complete. Spent 7 XLM at the airport.',
  'Your wallet confirms you spent 14 USDC on a subscription.',
  'Outgoing payment completed 3 XLM',
  'We paid a refund of EUR 65 before it came back into our account.',
  'The refund of USD 2 was transferred back to us.',
  'Purchase made today. Payment complete, 3.55 USDC.',
])('withholds an incoming credit on %s', (line) => {
  expect(parse(line).status).not.toBe('Paid')
  expect(assistedStatus(line)).not.toBe('Paid')
  expect(classifyText(line).prediction).not.toBe('Paid')
})
