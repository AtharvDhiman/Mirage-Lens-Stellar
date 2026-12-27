import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { readLocal } from './read-local'
import { maxExport, plainAccount, retryRows } from '../src/settlement/sdpInput'
import { readExport } from '../src/settlement/witness'
import { retryReferences, maskedRetries, reviewRetries } from '../src/settlement/retry'
import { retryExample } from '../src/settlement/retryExample'

const usage =
  'Use --sample [--live], --check history.csv, or --live history.csv G_ACCOUNT. Add --fail-on-review to return 3 for an open queue. No action is authorized by this tool.'
function result(code: number, note: string, csv = '') {
  return { code, note, csv }
}
export async function runRetry(args: string[], lookup = readExport) {
  const strict = args.at(-1) === '--fail-on-review'
  const flags = strict ? args.slice(0, -1) : args
  const [verb, file, address] = flags
  if (verb === '--help' && args.length === 1) return result(0, usage)
  const sample = verb === '--sample' && (flags.length === 1 || (flags.length === 2 && file === '--live'))
  const check = verb === '--check' && flags.length === 2 && !strict
  const live = verb === '--live' && flags.length === 3 && plainAccount(address)
  if (!sample && (!(check || live) || !file || file.startsWith('-'))) return result(2, usage)
  // A contact value, transaction hash or file path must never enter stdout or stderr.
  const demo = sample ? retryExample() : undefined
  let entries
  try {
    entries = demo?.entries ?? retryRows(readLocal(file, maxExport))
  } catch {
    return result(2, 'Invalid Payments CSV. Check UTF-8, headers, size, aliases and row count.')
  }
  const refs = retryReferences(entries)
  const invalid = entries.filter((e) => e.invalid || (e.status === 'SUCCESS' && e.issue)).length
  if (!refs.length) return result(2, 'No usable Testnet hashes. Include prior records.')
  if (check)
    return result(
      invalid ? 2 : 0,
      entries.length +
        ' records, ' +
        refs.length +
        ' distinct hashes, ' +
        invalid +
        ' invalid records. Local checks only.',
    )
  const online = live || file === '--live'
  try {
    const observed = online ? await lookup(refs, AbortSignal.timeout(60000), true) : undefined
    const data = observed?.data ?? demo?.data
    if (!data || (online && !observed?.verified) || (demo && !isDeepStrictEqual(data, demo.data)))
      throw Error()
    const review = reviewRetries(entries, demo?.sender ?? address, data, observed?.skipped)
    return result(
      strict && review.length ? 3 : 0,
      review.length + ' records for manual review. Never use a missing match as retry clearance.',
      maskedRetries(review, online),
    )
  } catch {
    return result(
      1,
      'Evidence incomplete or inconsistent. No results. Do not retry a payment on this basis.',
    )
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { code, note, csv } = await runRetry(process.argv.slice(2))
  console.error(note)
  if (csv) process.stdout.write(csv)
  process.exitCode = code
}
