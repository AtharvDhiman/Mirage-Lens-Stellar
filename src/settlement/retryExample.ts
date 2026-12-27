import { pooledExample, pooledHash } from './pooledExample'
import { required, retryRows } from './sdpInput'

export function retryExample() {
  const { sender, data, entries } = pooledExample()
  const [first, second, base, changed] = entries
  const csv =
    [
      [...required, 'ExternalPaymentID'],
      ['p1', '1', pooledHash, 'SUCCESS', 'XLM', '', first.to, 'ticket-A'],
      ['p2', '1', pooledHash, 'FAILED', 'XLM', '', second.to, 'ticket-B'],
      ['p3', '1', '', 'READY', 'XLM', '', first.to, 'ticket-A'],
      ['p4', '1', '', 'READY', 'XLM', '', changed.to, 'ticket-B'],
      ['p5', '1', '', 'PENDING', 'XLM', '', base.to, 'ticket-C'],
      ['p6', '2', '', 'FAILED', 'XLM', '', first.to, 'ticket-D'],
    ]
      .map((r) => r.join(','))
      .join('\r\n') + '\r\n'
  return { sender, data, csv, entries: retryRows(csv) }
}
