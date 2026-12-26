// Anonymous public screenshots only. Never print references, OCR text, filenames or per-order outcomes.
import { lstatSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { header } from '../src/scan/images'
import { local, offlineScanner, openBuffer } from './offline-scanner'
import { cases, imageId, summarizeRecords, type RecordOutcome } from './record-score'
const dir = '.local/records'
async function detail(source: Buffer) {
  const { w, h } = header(Uint8Array.from(source).buffer)
  if (source[0] !== 137) throw Error()
  const image = await loadImage(source)
  if (image.width !== w || image.height !== h) throw Error()
  const y = Math.floor(h * 0.45)
  const c = createCanvas(w, h - y)
  c.getContext('2d').drawImage(image, 0, -y)
  return c.toBuffer('image/png')
}
async function main() {
  const args = process.argv.slice(2)
  const cropped = args.includes('--detail')
  const engine = args.includes('--webkit') ? 'webkit' : 'chromium'
  if (args.length !== Number(cropped) + Number(engine === 'webkit')) throw Error()
  for (const p of ['.local', dir])
    if (!lstatSync(p).isDirectory() || lstatSync(p).isSymbolicLink()) throw Error()
  const { task, labels } = cases(
    JSON.parse(local(join(dir, 'labels.json'), 1024 * 1024).toString('utf8')),
  )
  if (cropped && task !== 'history') throw Error()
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
      const source = local(path, 4194304)
      const bytes = cropped ? await detail(source) : source
      const image = imageId(bytes)
      let observed: string | null = null
      try {
        await openBuffer(page, bytes, '.png')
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
  console.log('Public record OCR · ' + task + ' · ' + engine + (cropped ? ' · lower 55%' : ''))
  console.table({ all: report.all, distinctImages: report.distinctImages })
  console.table(report.byClass)
  if (!report.all.scanned) throw Error()
}
main().catch(() => {
  console.error('Public record check incomplete. See docs/PUBLIC-RECORDS.md.')
  process.exitCode = 1
})
