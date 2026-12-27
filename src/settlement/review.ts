import { groups } from './groups'
import { formatAmount } from '../chain'
import type { Allocation, Batch, Ticket } from './input'
import type { RailPayment } from './rail'

const next = {
  'Amount matched': 'Confirm the ticket authorization and original payout mapping before closing.',
  'Already allocated':
    'The supplied prior list reserves this operation. Confirm the original allocation.',
  'Shared operation': 'Check the payout manifest. One operation cannot back two entries.',
  'No reference': 'Request a transaction hash and exact operation ID from the payout team.',
  Unverified: 'Check the reference and Testnet history. Missing evidence cannot establish failure.',
  'Wrong sender': 'Compare the sending account with the approved payout account.',
  'Wrong recipient':
    'Check the recipient against the original instruction. Escalate a misdirected payment.',
  'Wrong asset': 'Compare the asset code and issuer with the expected asset.',
  'Below expected': 'Request evidence for any additional installments. Do not automatically retry.',
  'Above expected': 'Check for excess payments or an incorrect ticket amount.',
}
export type State = keyof typeof next
type Finding = { link: Allocation; payment?: RailPayment; problem?: State; related: number[] }
export type Decision = {
  ticket: Ticket
  line: number
  state: State
  findings: Finding[]
  counted: bigint
  difference: bigint | null
  action: string
}

// Reserve references across the entire input before considering individual tickets.
// A bad row cannot leave the first row silently credited. Hashes may repeat freely.
export function review(batch: Batch, payments: RailPayment[]): Decision[] {
  const { links, tickets } = batch
  const positions = new Map(tickets.map((t, i) => [t.ticket, i + 2]))
  const byTicket = groups(links, (l) => l.ticket)
  const claims = groups(links, (l) => l.operation)
  const observed = groups(payments, (p) => p.operation)
  return tickets.map((ticket, i) => {
    const findings = (byTicket.get(ticket.ticket) ?? []).map((link): Finding => {
      const siblings = claims.get(link.operation)!
      const related = siblings
        .filter((other) => other !== link)
        .map((other) => positions.get(other.ticket)!)
      const candidates = observed.get(link.operation) ?? []
      const payment =
        candidates.length === 1 && candidates[0].hash === link.hash ? candidates[0] : undefined
      const problem = batch.prior?.has(link.operation)
        ? 'Already allocated'
        : siblings.length > 1
          ? 'Shared operation'
          : !payment || payment.amount <= 0n
            ? 'Unverified'
            : payment.from !== ticket.from
              ? 'Wrong sender'
              : payment.to !== ticket.to
                ? 'Wrong recipient'
                : payment.code !== ticket.code || payment.issuer !== ticket.issuer
                  ? 'Wrong asset'
                  : undefined
      return { link, payment, problem, related }
    })
    const counted = findings.reduce((sum, f) => sum + (f.problem ? 0n : f.payment!.amount), 0n)
    const problems = findings.flatMap((f) => (f.problem ? [f.problem] : []))
    // Stable priority for tickets with multiple conflicting references.
    const first = (Object.keys(next) as State[]).find((state) => problems.includes(state))
    const difference = !findings.length || first ? null : ticket.expected - counted
    const state: State =
      first ??
      (difference === null
        ? 'No reference'
        : difference === 0n
          ? 'Amount matched'
          : difference > 0n
            ? 'Below expected'
            : 'Above expected')
    return { ticket, line: i + 2, state, findings, counted, difference, action: next[state] }
  })
}

export type Source = 'Testnet replay' | 'Horizon Testnet'
// Row numbers allow a local join. No input text enters the masked export.
// Code and issuer are omitted too. Asset groups are stable within this batch.
export function masked(rows: Decision[], source: Source) {
  const ids = new Map<string, number>()
  return (
    [
      'network_source,ticket_csv_line,asset_group,expected,accepted_evidence,expected_minus_accepted,decision,next_step',
      ...rows.map((r) => {
        const k = r.ticket.code + '/' + r.ticket.issuer
        if (!ids.has(k)) ids.set(k, ids.size + 1)
        return [
          source,
          r.line,
          'Asset-' + ids.get(k),
          formatAmount(r.ticket.expected),
          formatAmount(r.counted),
          r.difference === null ? 'unknown' : formatAmount(r.difference),
          r.state,
          r.action,
        ].join(',')
      }),
    ].join('\r\n') + '\r\n'
  )
}
