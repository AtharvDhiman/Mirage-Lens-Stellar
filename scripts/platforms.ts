// No remote image fetch. Accept only the predeclared non-sensitive test sections.
// Keep missing files and OCR failures in the denominator, including controls.
import { createHash } from 'node:crypto'
import { existsSync, lstatSync } from 'node:fs'
import { local, offlineScanner, openImage } from './offline-scanner'
import cases from '../fixtures/platforms.json'
import { stages } from '../src/scan/printed-stage'
const folder = '.local/platforms'
const engine = process.argv[2] === '--webkit' ? 'webkit' : 'chromium'
async function main() {
  if (process.argv.length !== (engine === 'webkit' ? 3 : 2)) throw Error()
  for (const path of ['.local', folder]) {
    const stats = lstatSync(path)
    if (!stats.isDirectory() || stats.isSymbolicLink()) throw Error()
  }
  if (new Set(cases.map((c) => c.sha256)).size !== cases.length) throw Error()
  const rows = new Map<
    string,
    { n: number; matched: number; missing: number; failed: number; falseIssued: number }
  >()
  let words = 0,
    matchedWords = 0,
    all = 0
  await offlineScanner(async (page) => {
    for (const [i, r] of cases.entries()) {
      if (r.stage !== 'None' && !Object.hasOwn(stages, r.stage)) throw Error()
      const key = r.group === 'Sale' ? 'Retail controls' : r.group + ' · ' + r.brand
      const score = rows.get(key) ?? { n: 0, matched: 0, missing: 0, failed: 0, falseIssued: 0 }
      rows.set(key, score)
      score.n++
      const keywords = Object.entries(r.keywords ?? {})
      words += keywords.length
      const path = folder + '/' + (i + 1) + '.png'
      if (!existsSync(path)) {
        score.missing++
        continue
      }
      if (createHash('sha256').update(local(path, 4194304)).digest('hex') !== r.sha256) throw Error()
      try {
        await openImage(page, path)
        const data = await page.getByTestId('context-note').evaluate((n) => ({ ...n.dataset }))
        if (data.history || data.operation || data.badge || data.refund === undefined) throw Error()
        const actual = data.stage ?? 'None'
        if (actual === r.stage) score.matched++
        if (actual === 'Issued' && r.stage !== 'Issued') score.falseIssued++
        const exact = keywords.filter(([k, v]) => String(v) === data[k]).length
        matchedWords += exact
        if (keywords.length && exact === keywords.length) all++
      } catch {
        score.failed++
        await page.reload()
        continue
      }
      await page.getByRole('button', { name: 'Clear images' }).click()
      if (await page.getByTestId('context-note').count()) throw Error()
    }
  }, engine)
  console.log('Merchant wording · ' + engine)
  console.table(Object.fromEntries(rows))
  console.log(
    'Retail keyword decisions',
    matchedWords,
    '/',
    words,
    '· all three correct',
    all,
    '/',
    words / 3,
  )
  if ([...rows.values()].some((r) => r.falseIssued || r.missing || r.failed)) throw Error()
}
main().catch(() => {
  console.error('Platform check incomplete or unsafe. See docs/PLATFORMS.md.')
  process.exitCode = 1
})
