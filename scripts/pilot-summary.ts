import { closeSync, constants, fstatSync, lstatSync, openSync, readSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import {
  fields,
  group,
  keys,
  parseFeedback,
  responseLimit,
  type Feedback,
} from '../src/settlement/feedback'

function readLocal(path: string) {
  if (!/\.json$/i.test(path)) return
  const file = lstatSync(path)
  if (!file.isFile() || file.size > responseLimit) return
  const fd = openSync(
    path,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
  )
  try {
    const info = fstatSync(fd)
    if (!info.isFile() || info.size > responseLimit || file.ino !== info.ino || file.dev !== info.dev)
      return
    const buffer = Buffer.alloc(responseLimit + 1)
    const n = readSync(fd, buffer, 0, buffer.length, 0)
    if (n !== info.size) return
    return parseFeedback(buffer.toString('utf8', 0, n))
  } finally {
    closeSync(fd)
  }
}

export function summarizePilot(records: Feedback[]) {
  const labels = {
    first: 'First visit · self-reported operator',
    repeat: 'Returning · self-reported operator',
    practice: 'Practice or project team',
    unrelated: 'Other or undisclosed role',
  }
  const groups = { first: [], repeat: [], practice: [], unrelated: [] } as Record<
    keyof typeof labels,
    Feedback[]
  >
  for (const r of records) groups[group(r)].push(r)
  const lines = Object.entries(labels).map(
    ([code, name]) => name + ' files · ' + groups[code as keyof typeof labels].length,
  )
  for (const visit of ['first', 'repeat'] as const) {
    const files = groups[visit]
    if (!files.length) continue
    lines.push('', labels[visit] + ' · all files including incomplete visits')
    for (const field of keys) {
      if (field === 'context') continue
      const values = Object.entries(fields[field].choices).map(
        ([code, name]) => name + ' ' + files.filter((r) => r[field] === code).length,
      )
      lines.push(fields[field].question + ' ' + values.join(' / '))
    }
    const tried = files.filter((r) => r.outcome === 'complete')
    lines.push(
      'Reported a finished review and would try another batch · ' +
        tried.filter((r) => r.repeat === 'yes').length +
        ' of ' +
        tried.length,
    )
  }
  return lines.join('\n')
}

export function pilotSummary(files: string[]) {
  if (!files.length || files.length > 200)
    return {
      code: 2,
      text: 'Supply 1 to 200 local response files. Example command — npx tsx scripts/pilot-summary.ts one.json two.json',
    }
  const seen = new Set<string>()
  const records: Feedback[] = []
  let rejected = 0,
    repeats = 0
  for (const file of files) {
    const path = resolve(file)
    if (seen.has(path)) {
      repeats++
      continue
    }
    seen.add(path)
    try {
      const r = readLocal(path)
      if (r) {
        records.push(r)
        continue
      }
    } catch {
      /* Never include paths or raw file data in the summary. */
    }
    rejected++
  }
  const text = [
    'Private pilot summary · ' +
      records.length +
      ' valid · ' +
      rejected +
      ' rejected · ' +
      repeats +
      ' repeated paths skipped',
    summarizePilot(records),
    '',
    'Counts describe response files. Identity, role, repeat visits and independence are unverified. Different files can represent the same person. Deduplicate with the facilitator before analysis.',
    'Reported completion does not establish correctness. Pilot interest does not establish adoption. Keep small groups private.',
  ].join('\n')
  return { code: rejected ? 1 : 0, text }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = pilotSummary(process.argv.slice(2))
  console.log(result.text)
  process.exitCode = result.code
}
