import { archivedPayments, sampleHash } from './example'
import { columns, project } from './sdpInput'
import { formatAmount } from '../chain'

export function pilotExample() {
  const payments = archivedPayments()
  // Two equal payments, two competing rows, one wrong destination and a pending row.
  const rows = [0, 1, 2, 3, 4, 5, 4, 5, 0].map((index, i) => {
    const p = payments[index]
    const pending = i === 8
    return [
      'demo-' + (i + 1),
      formatAmount(p.amount),
      pending ? '' : sampleHash,
      pending ? 'PENDING' : 'SUCCESS',
      'DISBURSEMENT',
      'batch',
      'XLM',
      '',
      'Test wallet',
      '',
      '',
      '',
      '',
      i === 7 ? payments[2].to : p.to,
      'REGISTERED',
      '',
      '',
      '',
      '',
      '',
    ].join(',')
  })
  const csv = [columns.join(','), ...rows].join('\n')
  return {
    csv,
    sender: payments[0].from,
    entries: project(csv),
    data: new Map([[sampleHash, payments]]),
  }
}
