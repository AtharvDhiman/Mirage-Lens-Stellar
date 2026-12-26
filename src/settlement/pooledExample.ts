import { Account, MuxedAccount } from '@stellar/stellar-sdk'
import pooled from '../../evidence/settlement/pooled.json'
import { decodePayment } from './rail'
import { columns, project } from './sdpInput'
import { recipient } from './accounts'

export const pooledHash = '96993c5721065099e1ddfd1e36793c865d2713a45a9e4578c50bd3dee2b8e81e'
export function pooledExample(balanced = false) {
  const payments = pooled.operations.map((op) => decodePayment(op, pooled.transaction))
  const sender = payments[0].from
  const base = payments[2].to
  if (
    payments.length !== 3 ||
    pooled.transaction.fee_account === sender ||
    payments.some((p, i) => {
      const to = recipient(p.to)
      return (
        p.hash !== pooledHash ||
        p.ledger !== 6455924 ||
        p.from !== sender ||
        p.amount !== 10000000n ||
        p.code !== 'XLM' ||
        p.issuer ||
        to?.base !== base ||
        to?.id !== ['41', '42', undefined][i]
      )
    })
  )
    throw Error('Unexpected pooled payment sample.')
  const missing = new MuxedAccount(new Account(base, '0'), '43').accountId()
  const routes = payments.map((p) => p.to)
  // Keep the accounting total identical while redirecting the second instruction.
  if (balanced) routes[1] = missing
  else routes.push(missing)
  const rows = routes.map((to, i) =>
    [
      'route-' + (i + 1),
      '1',
      pooledHash,
      'SUCCESS',
      'DISBURSEMENT',
      'pool',
      'XLM',
      '',
      'Sample',
      '',
      '',
      '',
      '',
      to,
      'REGISTERED',
      '',
      '',
      '',
      '',
      '',
    ].join(','),
  )
  const csv = [columns.join(','), ...rows].join('\n')
  return { sender, csv, entries: project(csv), data: new Map([[pooledHash, payments]]) }
}
