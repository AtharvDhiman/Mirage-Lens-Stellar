import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { archivedPayments, example } from '../src/settlement/example'
import { fileLimit, parseBatch, type Batch } from '../src/settlement/input'
import { readPayments } from '../src/settlement/rail'
import { masked, review, type Decision, type Source } from '../src/settlement/review'

const help = `Compare classic Stellar Testnet payments with local refund tickets.

npm run --silent settlement -- --sample [--live] [--fail-on-review]
npm run --silent settlement -- --check tickets.csv payouts.csv
npm run --silent settlement -- --live tickets.csv payouts.csv [--fail-on-review]

Sample replays six payments offline by default. Check validates files offline.
Live sends public operation IDs to Horizon Testnet. No signing or transfers.
Review commands write a masked CSV to stdout. Keep amounts private.
Exit 0 completed, 1 unavailable or sample mismatch, 2 invalid input,
3 review needed with --fail-on-review. See docs/SETTLEMENT-CLI.md.
`

function readLocal(path: string) {
  const entry = lstatSync(path)
  if (!entry.isFile() || entry.size > fileLimit) throw Error()
  const fd = openSync(
    path,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
  )
  try {
    const file = fstatSync(fd)
    if (!file.isFile() || file.dev !== entry.dev || file.ino !== entry.ino || file.size > fileLimit)
      throw Error()
    const bytes = Buffer.alloc(fileLimit + 1)
    const size = readSync(fd, bytes)
    if (size !== file.size) throw Error()
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size))
  } finally {
    closeSync(fd)
  }
}

function result(code: number, stderr: string, stdout = '') {
  return { code, stderr, stdout }
}

function counted(n: number, noun: string) {
  return n + ' ' + noun + (n === 1 ? '' : 's')
}

function report(rows: Decision[], source: Source, strict: boolean) {
  const exceptions = rows.filter((row) => row.state !== 'Amount matched').length
  return result(
    strict && exceptions > 0 ? 3 : 0,
    source +
      ' · ' +
      counted(rows.length, 'ticket') +
      ' · ' +
      counted(exceptions, 'exception') +
      '. Confirm authorization and allocation before closing any ticket.',
    masked(rows, source),
  )
}

// Never print a raw OS, transport or decoder error. These can include paths,
// addresses or response data. A live sample must reproduce every payment,
// including the one deliberately claimed twice, before any CSV is returned.
export async function settlement(args: string[], lookup = readPayments) {
  if (args.length === 1 && args[0] === '--help') return result(0, '', help)
  const strict = args.includes('--fail-on-review')
  const words = args.filter((s) => s !== '--fail-on-review')
  const [mode, tickets, payouts] = words
  const sample =
    mode === '--sample' && (words.length === 1 || (words.length === 2 && tickets === '--live'))
  const check = mode === '--check'
  const files =
    (mode === '--live' || (check && !strict)) &&
    words.length === 3 &&
    [tickets, payouts].every((f) => f && !f.startsWith('-'))
  if ((!sample && !files) || args.length !== words.length + Number(strict))
    return result(2, 'Invalid arguments. Run npm run --silent settlement -- --help')
  let batch: Batch
  if (files) {
    try {
      batch = parseBatch(readLocal(tickets), readLocal(payouts))
    } catch (error) {
      const line =
        error instanceof Error ? /^(Tickets|Payouts) line [0-9]+/.exec(error.message)?.[0] : undefined
      return result(
        2,
        (line ? line + ' · ' : '') +
          'Invalid input. Check the two local UTF-8 CSV files, headers, row values and 32 KiB limit per file.',
      )
    }
    if (check)
      return result(
        0,
        'Input valid · ' +
          counted(batch.tickets.length, 'ticket') +
          ' · ' +
          counted(batch.links.length, 'reference') +
          '. No network request or payment verification.',
      )
  } else {
    try {
      const data = example()
      batch = parseBatch(data.tickets, data.payouts)
    } catch {
      return result(1, 'Archived Testnet example unavailable.')
    }
  }
  const live = mode === '--live' || (sample && tickets === '--live')
  try {
    const payments = live
      ? await lookup(
          batch.links.map(({ hash, operation }) => ({ hash, operation })),
          AbortSignal.timeout(60000),
        )
      : archivedPayments()
    const rows = review(batch, payments)
    if (sample) {
      const expected = [
        'Amount matched',
        'Shared operation',
        'Shared operation',
        'Below expected',
        'Wrong recipient',
        'Amount matched',
      ]
      if (
        !isDeepStrictEqual(
          rows.map((row) => row.state),
          expected,
        ) ||
        (live && !isDeepStrictEqual(payments, archivedPayments()))
      )
        return result(
          1,
          'Sample mismatch or incomplete evidence. Check Testnet history. No report generated.',
        )
    }
    return report(rows, live ? 'Horizon Testnet' : 'Testnet replay', strict)
  } catch {
    return result(
      1,
      'Unable to complete the payment check. Inspect Testnet availability and retry later.',
    )
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const response = await settlement(process.argv.slice(2))
  if (response.stderr) console.error(response.stderr)
  if (response.stdout) process.stdout.write(response.stdout)
  process.exitCode = response.code
}
