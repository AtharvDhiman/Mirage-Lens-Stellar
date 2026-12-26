import { destination } from './accounts'
import { StrKey } from '@stellar/stellar-sdk'
import { isId, parseAmount } from '../chain'

export type Ticket = {
  ticket: string
  from: string
  to: string
  code: string
  issuer: string
  expected: bigint
}
export type Allocation = { ticket: string; hash: string; operation: string }
export type Batch = { tickets: Ticket[]; links: Allocation[]; prior?: Set<string> }
export const headers = [
  'ticket,sender,recipient,asset,issuer,expected',
  'ticket,transaction,operation',
] as const
export const fileLimit = 32768
const account = (s: string) => /^G[A-Z2-7]{55}$/.test(s) && StrKey.isValidEd25519PublicKey(s)

// Deliberately small CSV profile. No free text, embedded separators, formulas or
// multiline fields. Quoted alphanumeric fields work with spreadsheet exports.
function readTable(text: string, which: 0 | 1) {
  const name = which ? 'Payouts' : 'Tickets'
  if (text.length > fileLimit) throw Error(name + ' exceeds 32 KiB.')
  const lines = text
    .replace(/^\uFEFF/, '')
    .replace(/\r?\n$/, '')
    .split(/\r?\n/)
  const split = (line: string) => line.split(',').map((x) => x.trim().replace(/^"([^"]*)"$/, '$1'))
  if (split(lines[0]).join(',') !== headers[which])
    throw Error(name + ' needs this header — ' + headers[which])
  if (lines.length > 101) throw Error('Use up to 100 rows in each file.')
  return lines.slice(1).map((line, i) => {
    const cells = split(line)
    const where = name + ' line ' + (i + 2) + ' · '
    if (cells.length !== (which ? 3 : 6) || !/^[A-Za-z][A-Za-z0-9_-]{0,23}$/.test(cells[0]))
      throw Error(where + 'check columns and use a short ticket alias starting with a letter.')
    return { cells, where }
  })
}

export function parseBatch(ticketsFile: string, payoutsFile: string): Batch {
  const aliases = new Set<string>()
  const tickets = readTable(ticketsFile, 0).map(
    ({ cells: [ticket, from, to, code, issuer, amount], where }) => {
      if (ticket.toUpperCase() === 'PRIOR') throw Error(where + 'PRIOR is reserved for past payouts.')
      if (aliases.has(ticket)) throw Error(where + 'ticket alias repeated.')
      aliases.add(ticket)
      const base = destination(to)
      if (!account(from) || !base || base === from)
        throw Error(where + 'use a G sender and a different G or M recipient.')
      if (
        code === 'XLM'
          ? issuer !== ''
          : !(/^[A-Za-z0-9]{1,12}$/.test(code) && account(issuer) && issuer !== base)
      )
        throw Error(
          where + 'leave issuer empty for native XLM or supply a credit code and issuer account.',
        )
      let expected: bigint
      try {
        expected = parseAmount(amount)
      } catch {
        throw Error(where + 'check the expected amount. Use up to seven decimal places.')
      }
      if (expected === 0n) throw Error(where + 'expected amount must be positive.')
      return { ticket, from, to, code, issuer, expected }
    },
  )
  if (!tickets.length) throw Error('Include at least one ticket.')
  const pairs = new Set<string>()
  const prior = new Set<string>()
  const links = readTable(payoutsFile, 1).map(({ cells: [ticket, hash, raw], where }) => {
    if (ticket !== 'PRIOR' && !aliases.has(ticket)) throw Error(where + 'unknown ticket alias.')
    const operation = raw.replace(/^op_/, '')
    if (!isId(hash) || !/^[1-9][0-9]{0,18}$/.test(operation) || BigInt(operation) > 9223372036854775807n)
      throw Error(
        where + 'use a full lowercase transaction hash and a text operation ID such as op_1234.',
      )
    if (ticket === 'PRIOR') prior.add(operation)
    else pairs.add(hash + '/' + operation)
    if (pairs.size > 30) throw Error('Check up to 30 distinct payout references at once.')
    return { ticket, hash, operation }
  })
  // An earlier allocation can only block a claim. Never look up unrelated history.
  return { tickets, links: links.filter((link) => link.ticket !== 'PRIOR'), prior }
}
