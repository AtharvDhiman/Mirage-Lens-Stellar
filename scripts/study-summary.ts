import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  answeredOutcomes,
  barriers,
  devices,
  easeRatings,
  previousSchema,
  schema,
  stoppedOutcomes,
  tasks,
} from '../src/study/tasks'

const limit = 4096
const fields = ['schema', 'task', 'device', 'answers', 'outcome', 'barrier', 'elapsedSeconds']
const currentFields = [...fields, 'ease']
const minimumGroup = 5
function exact(value: unknown, keys: string[]): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  )
}
function code<T extends object>(labels: T, value: unknown): value is keyof T {
  return typeof value === 'string' && Object.hasOwn(labels, value)
}

function parse(text: string) {
  if (Buffer.byteLength(text) > limit) return
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return
  }
  if (!exact(data, fields) && !exact(data, currentFields)) return
  const legacy = data.schema === previousSchema
  if (legacy ? Object.hasOwn(data, 'ease') : data.schema !== schema || !Object.hasOwn(data, 'ease'))
    return
  // All exported strings are fixed codes without spaces. Reject duplicate keys and noncanonical numbers.
  if (JSON.stringify(data) !== text.replace(/[ \t\r\n]/g, '')) return
  const { task: taskId, device, barrier, outcome, answers, elapsedSeconds: seconds } = data
  const task = tasks.find((t) => t.id === taskId)
  if (!task || !code(devices, device) || !code(barriers, barrier)) return
  if (
    legacy &&
    (task.id === 'scan' ||
      task.id === 'anchor' ||
      task.id === 'trace' ||
      task.id === 'batch' ||
      barrier === 'scan')
  )
    return
  if (!code(answeredOutcomes, outcome) && !code(stoppedOutcomes, outcome)) return
  const answered = code(answeredOutcomes, outcome)
  if (
    seconds === null
      ? answered
      : typeof seconds !== 'number' || !Number.isSafeInteger(seconds) || seconds < 0
  )
    return
  const ease = legacy ? null : data.ease
  if (
    ease !== null &&
    (seconds === null ||
      typeof ease !== 'number' ||
      !Number.isInteger(ease) ||
      !Object.hasOwn(easeRatings, ease))
  )
    return
  if (!exact(answers, answered ? task.questions.map((q) => q.id) : [])) return
  let wrong = false,
    unsure = false
  if (answered)
    for (const q of task.questions) {
      const answer = answers[q.id]
      if (answer === 'unsure') unsure = true
      else if (!code(q.options, answer)) return
      else if (answer !== q.expected) wrong = true
    }
  return {
    task,
    device,
    barrier,
    outcome,
    seconds,
    eligible: !legacy && seconds !== null,
    ease,
    wrong,
    unsure,
    closed: task.id === 'buyer' && answers.ticket === 'close',
    assumesLink: task.id === 'trace' && ['first', 'last', 'both'].includes(String(answers.selection)),
    trustsText: task.id === 'scan' && (answers.proof === 'image' || answers.proof === 'edit'),
    // Group by task, then by validated response values in fixed order. Never emit these keys.
    pattern: JSON.stringify([
      device,
      outcome,
      barrier,
      seconds,
      ease,
      ...task.questions.map((q) => answers[q.id]),
    ]),
  }
}

// Small groups can expose individual responses. Repeated files can still represent the same person.
function median(values: number[]) {
  if (values.length < minimumGroup) return null
  values.sort((a, b) => a - b)
  const middle = Math.floor(values.length / 2)
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2
}

function zeros(labels: object): Record<string, number> {
  return Object.fromEntries(Object.keys(labels).map((key) => [key, 0]))
}

export function summarize(files: Iterable<string>) {
  const groups = tasks.map(() => ({
    patterns: new Set<string>(),
    ratings: [] as number[],
    correctSoloTimes: [] as number[],
  }))
  const rows = tasks.map((t) => ({
    task: t.id,
    files: 0,
    possibleRepeats: 0,
    independent: 0,
    assisted: 0,
    correctIndependent: 0,
    correctAssisted: 0,
    technical: 0,
    abandoned: 0,
    wrong: 0,
    unsure: 0,
    eligible: 0,
    rated: 0,
  }))
  const report = {
    valid: 0,
    rejected: 0,
    unsafeClosures: 0,
    trustsText: 0,
    assumesLink: 0,
    devices: zeros(devices),
    barriers: zeros(barriers),
  }
  for (const text of files) {
    const response = parse(text)
    if (!response) {
      report.rejected++
      continue
    }
    const { task, outcome, wrong, unsure } = response
    const index = tasks.indexOf(task)
    const row = rows[index]
    const group = groups[index]
    report.valid++
    report.devices[response.device]++
    report.barriers[response.barrier]++
    if (response.closed) report.unsafeClosures++
    if (response.assumesLink) report.assumesLink++
    if (response.trustsText) report.trustsText++
    // Coinciding exports might come from different people. Count every valid file,
    // but identical patterns cannot unlock or dominate a median.
    const repeat = group.patterns.has(response.pattern)
    if (repeat) row.possibleRepeats++
    else group.patterns.add(response.pattern)
    row.files++
    if (response.eligible) row.eligible++
    if (response.ease !== null) {
      row.rated++
      if (!repeat) group.ratings.push(response.ease)
    }
    row[outcome]++
    if (wrong) row.wrong++
    if (unsure) row.unsure++
    if (!wrong && !unsure) {
      if (outcome === 'independent' && typeof response.seconds === 'number') {
        row.correctIndependent++
        if (!repeat) group.correctSoloTimes.push(response.seconds)
      }
      if (outcome === 'assisted') row.correctAssisted++
    }
  }
  return {
    ...report,
    rows: rows.map((row, i) => {
      const time = median(groups[i].correctSoloTimes)
      return {
        ...row,
        timePatterns: groups[i].correctSoloTimes.length,
        ratingPatterns: groups[i].ratings.length,
        medianEase: median(groups[i].ratings),
        medianCorrectSoloSeconds: time === null ? null : Math.round(time / 5) * 5,
      }
    }),
  }
}

export function formatSummary(report: ReturnType<typeof summarize>) {
  const lines = ['Study response files · ' + report.valid + ' valid · ' + report.rejected + ' rejected']
  if (!report.valid) return [...lines, 'No valid responses to summarize.'].join('\n')
  lines.push(
    'Counts can include repeat submissions. Independent and assisted show all answers correct / answered.',
    'Task | Files | Independent | Assisted | Blocked | Abandoned | Any wrong | Any unsure',
  )
  for (const row of report.rows) {
    if (!row.files) continue
    lines.push(
      [
        row.task,
        row.files,
        row.independent ? row.correctIndependent + '/' + row.independent : '—',
        row.assisted ? row.correctAssisted + '/' + row.assisted : '—',
        row.technical,
        row.abandoned,
        row.wrong,
        row.unsure,
      ].join(' | '),
    )
  }
  lines.push(
    'Every valid file counts toward the next ratios, including blocked and abandoned attempts.',
    'Task | Answered / all | Correct without help / all | Possible repeats',
  )
  for (const row of report.rows) {
    if (!row.files) continue
    lines.push(
      [
        row.task,
        row.independent + row.assisted + '/' + row.files,
        row.correctIndependent + '/' + row.files,
        row.possibleRepeats,
      ].join(' | '),
    )
  }
  if (report.rows.some((row) => row.possibleRepeats))
    lines.push(
      'Check repeated responses before reporting results. Identical patterns can also occur by chance.',
    )
  lines.push(
    'Medians require at least ' +
      minimumGroup +
      ' distinct response patterns per group. Each pattern counts once.',
    'Ease runs from 1 (very difficult) to 7 (very easy). Eligible attempts include early stops after opening.',
    'Task | Rated / eligible | Median ease | Fully correct independent median (nearest 5 s) | Rating patterns | Time patterns',
  )
  for (const row of report.rows) {
    if (!row.files) continue
    lines.push(
      [
        row.task,
        row.eligible ? row.rated + '/' + row.eligible : '—',
        row.medianEase ?? '—',
        row.medianCorrectSoloSeconds ?? '—',
        row.ratingPatterns,
        row.timePatterns,
      ].join(' | '),
    )
  }
  const buyer = report.rows.find((r) => r.task === 'buyer')
  if (buyer && buyer.independent + buyer.assisted > 0)
    lines.push(
      'Incorrect buyer closures · ' +
        report.unsafeClosures +
        ' of ' +
        (buyer.independent + buyer.assisted) +
        ' buyer responses' +
        (report.unsafeClosures ? ' · Review before expanding the pilot.' : ''),
    )
  const trace = report.rows.find((r) => r.task === 'trace')
  if (trace && trace.independent + trace.assisted > 0)
    lines.push(
      'Linked by amount alone · ' +
        report.assumesLink +
        ' of ' +
        (trace.independent + trace.assisted) +
        ' trace responses',
    )
  const scanner = report.rows.find((r) => r.task === 'scan')
  if (scanner && scanner.independent + scanner.assisted > 0)
    lines.push(
      'Accepted receipt text as payment evidence · ' +
        report.trustsText +
        ' of ' +
        (scanner.independent + scanner.assisted) +
        ' scanner responses' +
        (report.trustsText ? ' · Review the difference between a claim and a checked payment.' : ''),
    )
  for (const [label, choices, counts] of [
    ['Device class', devices, report.devices],
    ['Reported obstacle', barriers, report.barriers],
  ] as const) {
    lines.push(
      label +
        ' · ' +
        Object.entries(choices)
          .filter(([key]) => counts[key])
          .map(([key, title]) => title + ' ' + counts[key])
          .join(' · '),
    )
  }
  return lines.join('\n')
}

function readExport(path: string) {
  const fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  try {
    const stat = fstatSync(fd)
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit) return ''
    const buffer = Buffer.alloc(limit + 1)
    const size = readSync(fd, buffer)
    if (size !== stat.size) return ''
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, size))
  } finally {
    closeSync(fd)
  }
}
function* localFiles() {
  const local = fileURLToPath(new URL('../.local', import.meta.url))
  const folder = join(local, 'study')
  for (const path of [local, folder]) {
    const info = lstatSync(path, { throwIfNoEntry: false })
    if (!info) return
    if (!info.isDirectory() || info.isSymbolicLink()) throw Error()
  }
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!entry.name.toLowerCase().endsWith('.json')) continue
    try {
      yield entry.isFile() ? readExport(join(folder, entry.name)) : ''
    } catch {
      yield ''
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length > 2) throw Error()
    const report = summarize(localFiles())
    console.log(formatSummary(report))
    if (report.rejected) process.exitCode = 1
  } catch {
    console.error(
      'Study summary unavailable. Use the default local study folder without links or arguments.',
    )
    process.exitCode = 1
  }
}
