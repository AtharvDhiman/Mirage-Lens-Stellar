import { destination } from './accounts'
import { StrKey } from '@stellar/stellar-sdk'
import { isId, parseAmount } from '../chain'

// Payments export, pinned in docs/SDP.md. No raw CSV row or identifier
// survives projection except the public references needed to compare payments.
export const columns = [
  'ID',
  'Amount',
  'StellarTransactionID',
  'Status',
  'Type',
  'Disbursement.ID',
  'Asset.Code',
  'Asset.Issuer',
  'Wallet.Name',
  'Receiver.ID',
  'Receiver.PhoneNumber',
  'Receiver.Email',
  'Receiver.ExternalID',
  'ReceiverWallet.Address',
  'ReceiverWallet.Status',
  'CreatedAt',
  'UpdatedAt',
  'ExternalPaymentID',
  'CircleTransactionID',
  'CircleTransactionType',
]
export const required = [
  'ID',
  'Amount',
  'StellarTransactionID',
  'Status',
  'Asset.Code',
  'Asset.Issuer',
  'ReceiverWallet.Address',
]
const stages = new Set(['DRAFT', 'READY', 'PENDING', 'PAUSED', 'SUCCESS', 'FAILED', 'CANCELED'])
export const maxExport = 256 * 1024
export const plainAccount = (s: string) => /^G[A-Z2-7]{55}$/.test(s) && StrKey.isValidEd25519PublicKey(s)

function decode(text: string) {
  if (
    !text.length ||
    text.length > maxExport ||
    new TextEncoder().encode(text).length > maxExport ||
    text.includes('\0')
  )
    throw Error('Use a nonempty UTF-8 export up to 256 KiB.')
  const table: string[][] = []
  let row: string[] = [],
    field = '',
    quoted = false,
    ended = false
  const input = text.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n')
  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (input[i + 1] === '"') {
        field += '"'
        i++
      } else {
        quoted = false
        ended = true
      }
    } else if (c === ',' || c === '\n') {
      row.push(field)
      field = ''
      ended = false
      if (row.length > columns.length) throw Error('Unexpected field count.')
      if (c === '\n') {
        table.push(row)
        row = []
      }
    } else if (c === '"' && !field && !ended) quoted = true
    else if (c === '"' || ended || c === '\r') throw Error('Malformed CSV quoting or line break.')
    else field += c
    if (field.length > 4096 || table.length > 101)
      throw Error('Use up to 100 payments and fields up to 4,096 characters.')
  }
  if (quoted) throw Error('Unclosed CSV quote.')
  if (row.length || field || ended) table.push([...row, field])
  return table
}

export type Entry = {
  row: number
  hash: string
  to: string
  code: string
  issuer: string
  amount: bigint | null
  status: string
  issue?: 'Repeated ID' | 'Check fields' | 'Not successful' | 'No hash'
}
function paymentRows(text: string) {
  const [head, ...rows] = decode(text)
  if (
    !head ||
    head.some((c) => !columns.includes(c)) ||
    new Set(head).size !== head.length ||
    required.some((c) => !head.includes(c))
  )
    throw Error('Expected SDP Payments CSV headers. Check the required columns below.')
  if (!rows.length || rows.length > 100) throw Error('Use 1 to 100 payment rows.')
  const ids = new Map<string, number>()
  for (const r of rows) {
    if (r.length !== head.length) throw Error('Row width differs from the header.')
    const id = r[head.indexOf('ID')].trim()
    ids.set(id, 1 + (ids.get(id) ?? 0))
  }
  return { head, rows, ids }
}
export function project(text: string): Entry[] {
  return entriesFor(paymentRows(text))
}
function entriesFor({ head, rows, ids }: ReturnType<typeof paymentRows>) {
  const entries = rows.map((r, i): Entry => {
    const value = (col: string) => r[head.indexOf(col)].trim()
    const id = value('ID'),
      status = value('Status'),
      tx = value('StellarTransactionID'),
      recipient = value('ReceiverWallet.Address'),
      asset = value('Asset.Code'),
      bank = value('Asset.Issuer')
    const hash = isId(tx) ? tx : '',
      base = destination(recipient),
      to = base ? recipient : ''
    const code = asset === 'native' && !bank ? 'XLM' : asset
    const goodAsset =
      code === 'XLM' ? !bank : /^[a-zA-Z0-9]{1,12}$/.test(code) && plainAccount(bank) && bank !== base
    let amount = null
    try {
      amount = parseAmount(value('Amount'))
    } catch {
      /* mark for manual review */
    }
    const issue =
      !id || !stages.has(status)
        ? 'Check fields'
        : (ids.get(id) ?? 0) > 1
          ? 'Repeated ID'
          : status !== 'SUCCESS'
            ? 'Not successful'
            : !tx
              ? 'No hash'
              : !hash || !to || !amount || !goodAsset
                ? 'Check fields'
                : undefined
    return {
      row: i + 2,
      status: stages.has(status) ? status : 'Unknown',
      amount: amount || null,
      code: goodAsset ? code : '',
      issuer: goodAsset ? bank : '',
      to,
      hash,
      issue,
    }
  })
  if (new Set(entries.filter((e) => !e.issue).map((e) => e.hash)).size > 12)
    throw Error(
      'Use at most 12 distinct successful transactions per check. Keep all related rows together.',
    )
  return entries
}

// The retry view uses equality of optional external IDs only inside this function.
// Drop the identifiers immediately, retaining only record numbers. One export,
// one distribution account. Never assume a shared identifier proves entitlement.
export type RetryEntry = Entry & { related: number[]; invalid: boolean }
export function retryRows(text: string): RetryEntry[] {
  const table = paymentRows(text)
  const { head, rows } = table
  const entries = entriesFor(table)
  const at = head.indexOf('ExternalPaymentID')
  const aliases = new Map<string, number[]>()
  if (at >= 0)
    for (const [i, row] of rows.entries()) {
      const alias = row[at]
      if (!alias) continue
      if (!/^[a-zA-Z0-9._:-]{1,128}$/.test(alias))
        throw Error('Replace external payment IDs with consistent short codes or leave the column out.')
      const same = aliases.get(alias) ?? []
      same.push(i + 2)
      aliases.set(alias, same)
    }
  if (new Set(entries.flatMap((e) => (e.hash ? [e.hash] : []))).size > 12)
    throw Error('Include at most 12 distinct Testnet transaction hashes across all statuses.')
  return entries.map((entry, i) => ({
    ...entry,
    related: (aliases.get(rows[i][at]) ?? []).filter((n) => n !== entry.row),
    invalid:
      !entry.amount ||
      !entry.to ||
      !entry.code ||
      entry.issue === 'Repeated ID' ||
      entry.issue === 'Check fields' ||
      (!!rows[i][head.indexOf('StellarTransactionID')].trim() && !entry.hash),
  }))
}
