// Anonymous public screenshots only. Never print references, OCR text, filenames or per-order outcomes.
import { lstatSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { local, offlineScanner, openImage } from './offline-scanner'
import { cases, imageId, summarizeRecords, type RecordOutcome } from './record-score'
const dir = '.local/records'
async function main() {
  const engine = process.argv[2] === '--webkit' ? 'webkit' : 'chromium'
  if (process.argv.length !== (engine === 'webkit' ? 3 : 2)) throw Error()
  for (const p of ['.local', dir])
    if (!lstatSync(p).isDirectory() || lstatSync(p).isSymbolicLink()) throw Error()
  const { task, labels } = cases(
    JSON.parse(local(join(dir, 'labels.json'), 1024 * 1024).toString('utf8')),
  )
  const files = new Set(readdirSync(dir))
  for (const name of files)
    if (
      name !== 'labels.json' &&
      (!/^[1-9]\d*\.png$/.test(name) || Number(name.split('.')[0]) > labels.length)
    )
      throw Error()
  const results: RecordOutcome[] = []
  await offlineScanner(async (page) => {
    for (const [i, expected] of labels.entries()) {
      const name = String(i + 1) + '.png'
      if (!files.has(name)) {
        results.push({ expected, observed: null, image: null })
        continue
      }
      const path = join(dir, name)
      const image = imageId(local(path, 4194304))
      let observed: string | null = null
      try {
        await openImage(page, path)
        const note = page.getByTestId('context-note')
        observed = await note.getAttribute(task === 'history' ? 'data-history' : 'data-badge')
      } catch {
        observed = null
      }
      results.push({ expected, observed, image })
      await page.reload()
      await page.getByTestId('receipt-input').waitFor({ state: 'attached' })
    }
  }, engine)
  const report = summarizeRecords(task, results)
  console.log('Public record OCR · ' + task + ' · ' + engine)
  console.table({ all: report.all, distinctImages: report.distinctImages })
  console.table(report.byClass)
  if (!report.all.scanned) throw Error()
}
main().catch(() => {
  console.error('Public record check incomplete. See docs/PUBLIC-RECORDS.md.')
  process.exitCode = 1
})
