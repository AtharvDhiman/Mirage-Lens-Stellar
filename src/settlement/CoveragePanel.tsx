import { formatAmount } from '../chain'
import { short } from '../pack'
import { recipient } from './accounts'
import { coverage } from './coverage'
import type { Entry } from './sdpInput'
import type { LedgerData } from './sdp'

export default function Coverage({
  entries,
  sender,
  data,
  skipped,
  choose,
}: {
  entries: Entry[]
  sender: string
  data: LedgerData
  skipped: number
  choose: (row: number) => void
}) {
  const totals = coverage(entries, sender, data, skipped)
  if (!totals)
    return (
      <p className="batch-hint" role="status">
        Coverage totals withheld.{' '}
        {skipped
          ? skipped + ' unsupported or unreadable operations.'
          : 'A complete set of eligible transactions is required.'}
      </p>
    )
  return (
    <section className="coverage panel" aria-label="Two-way payment check">
      <div className="kicker">Two-way payment check</div>
      {totals.assets.map((a) => {
        const conflict = a.uncovered > 0n || a.outside > 0n
        const hidden = conflict && a.expected === a.sent
        const fmt = (n: bigint) => formatAmount(n) + ' ' + a.code
        return (
          <div key={a.code + '/' + a.issuer} className="asset-check">
            <h2>
              {hidden
                ? 'Totals match, payment details differ'
                : conflict
                  ? 'Payment details differ'
                  : 'Counts align by payment details'}
            </h2>
            {a.issuer && (
              <p>
                Issuer <code>{a.issuer}</code>
              </p>
            )}
            <dl>
              {(
                [
                  ['Eligible rows', a.expected],
                  ['Sender paid', a.sent],
                  ['Without a payment', a.uncovered],
                  ['Outside these rows', a.outside],
                ] as const
              ).map(([label, n], i) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className={n && i >= 2 ? 'batch-warn' : ''}>{fmt(n)}</dd>
                </div>
              ))}
            </dl>
            {conflict && (
              <details open={hidden}>
                <summary>Inspect differences · {a.groups.length}</summary>
                {a.groups.map((g, i) => {
                  const id = recipient(g.to)?.id,
                    gap = g.records.length - g.operations.length
                  return (
                    <div key={i} className="coverage-gap">
                      <div>
                        <strong>{id !== undefined ? 'Routing ID ' + id : short(g.to)}</strong>
                        <span>
                          {fmt(g.amount * BigInt(Math.abs(gap)))}{' '}
                          {gap > 0 ? 'uncovered' : 'outside export'}
                        </span>
                      </div>
                      <p>
                        {g.records.length} eligible {g.records.length === 1 ? 'row' : 'rows'} ·{' '}
                        {g.operations.length} matching{' '}
                        {g.operations.length === 1 ? 'payment' : 'payments'}
                      </p>
                      {g.records.map((row) => (
                        <button key={row} onClick={() => choose(row)}>
                          Inspect record {row}
                        </button>
                      ))}
                      <details>
                        <summary>Show full destination and operation IDs</summary>
                        <code>{g.to}</code>
                        {g.operations.map((op) => (
                          <p key={op}>
                            Operation <code>{op}</code>
                          </p>
                        ))}
                      </details>
                    </div>
                  )
                })}
              </details>
            )}
          </div>
        )
      })}
      <p>
        Best possible match by exact payment fields before assigning references. Separate gaps never
        cancel out. An extra payment could belong to another export. Verify the instructions before
        taking action.
      </p>
      {(totals.excluded > 0 || totals.otherSenders > 0) && (
        <p>
          Excluded from totals · {totals.excluded} ineligible rows · {totals.otherSenders} payments by
          other senders
        </p>
      )}
    </section>
  )
}
