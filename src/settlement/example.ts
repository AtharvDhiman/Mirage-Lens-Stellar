import fixture from '../../evidence/settlement/batch.json'
import { headers, parseBatch } from './input'
import { decodePayment } from './rail'
import { review } from './review'

export const sampleHash = 'ebaf2fad6159d28b603e7327ab12ed4e56a5ee7a87012d44f6253595b7b7eb77'
export function archivedPayments() {
  const data = fixture.operations.map((op) => decodePayment(op, fixture.transaction))
  if (
    data.length !== 6 ||
    data.some(
      (p, i) =>
        p.hash !== sampleHash ||
        p.ledger !== 6455340 ||
        BigInt(p.operation) !== 27725474184568833n + BigInt(i),
    )
  )
    throw Error('Unexpected Testnet example.')
  return data
}
export function example() {
  const proofs = archivedPayments()
  const [a, , b] = proofs
  const tickets = [
    headers[0],
    ...[10, 7, 7, 9, 2, 4].map((amount, i) =>
      ['R-' + (101 + i), a.from, i === 1 || i === 2 ? b.to : a.to, 'XLM', '', amount].join(','),
    ),
  ].join('\n')
  const payouts = [
    headers[1],
    ...[0, 1, 2, 2, 3, 4, 5].map((op, i) =>
      ['R-' + (100 + Math.max(1, i)), sampleHash, 'op_' + proofs[op].operation].join(','),
    ),
  ].join('\n')
  const batch = parseBatch(tickets, payouts)
  return { tickets, payouts, rows: review(batch, proofs) }
}
