// Fixed paths, aggregate results only. Fulfil static requests directly from the build.
// No preview server, real origin, persistent browser profile, trace or screenshots.
import { type Page } from '@playwright/test'
import { readFileSync, lstatSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { breakdown, labels, manifest, measure, unique, type Outcome, type Label } from './field-score'
import { local, openImage, offlineScanner } from './offline-scanner'
import { statuses } from '../src/scan/claims'

const fixture = process.argv[2] === '--self-test'
const dir = '.local/field'
function sources() {
  if (fixture) {
    const expected: [string, Label][] = JSON.parse(readFileSync('fixtures/ocr/expected.json', 'utf8'))
    return expected
      .filter(([, v]) => labels.includes(v))
      .map(([f, expected]) => ({ path: join('fixtures/ocr', f), expected }))
  }
  for (const p of ['.local', dir])
    if (!lstatSync(p).isDirectory() || lstatSync(p).isSymbolicLink()) throw Error()
  const answers = manifest(JSON.parse(local(join(dir, 'labels.json'), 1024 * 1024).toString('utf8')))
  const names = new Set(readdirSync(dir))
  if (names.size !== answers.length + 1) throw Error()
  return answers.map((expected, i) => {
    const files = ['.png', '.jpg'].map((ext) => String(i + 1) + ext).filter((name) => names.has(name))
    if (files.length !== 1) throw Error()
    return { path: join(dir, files[0]), expected }
  })
}
async function scan(page: Page, path: string, expected: Label): Promise<Outcome> {
  await openImage(page, path)
  const value = await page.locator('.scan dt').first().textContent()
  const status = statuses.find((s) => value === 'OCR · ' + s)
  if (!status) throw Error()
  let assisted: string | null = status
  const button = page.getByRole('button', { name: 'Check unclear wording' })
  if (status === 'Unclear' && (await button.count())) {
    await button.click()
    const feedback = page.locator('.scan-wording [role=status]')
    await feedback.filter({ hasText: /./ }).waitFor({ timeout: 14000 })
    const result = await feedback.innerText()
    assisted = result.startsWith('No reliable')
      ? 'Unclear'
      : (['Failed', 'Approved', 'Reversed', 'Initiated'].find((s) =>
          result.startsWith('Suggested status · ' + s + '.'),
        ) ?? null)
  }
  return { expected, rules: status, assisted }
}
async function main() {
  if (process.argv.length !== (fixture ? 3 : 2)) throw Error()
  const rows = sources()
  const seen = new Set<string>()
  for (const { path } of rows) unique(local(path, 4194304), seen)
  const results: Outcome[] = []
  await offlineScanner(async (page) => {
    for (const { path, expected } of rows) {
      try {
        results.push(await scan(page, path, expected))
      } catch {
        results.push({ expected, rules: null, assisted: null })
      }
      await page.reload()
      await page.getByTestId('receipt-input').waitFor({ state: 'attached' })
    }
  })
  const summary = { rules: measure(results, 'rules'), assisted: measure(results, 'assisted') }
  console.log(
    fixture
      ? 'Synthetic smoke test only'
      : 'Operator-supplied labels · independent provenance requires human review',
  )
  console.table(summary)
  console.log(
    'Percentages · 95% Wilson bounds assume independent samples. Mean recall needs all classes.',
  )
  console.table({ rules: breakdown(results, 'rules'), assisted: breakdown(results, 'assisted') })
  console.table(
    Object.fromEntries(
      labels.map((label) => {
        const subset = results.filter((r) => r.expected === label)
        return [label, subset.length ? measure(subset, 'assisted') : { n: 0 }]
      }),
    ),
  )
  if (fixture && (summary.rules.exact !== 8 || summary.assisted.exact !== 8 || results.length !== 8))
    throw Error()
}
main().catch(() => {
  console.error(
    'Field check incomplete. Check the build, Chromium, permissions, file sizes, duplicate files and manifest. See docs/FIELD-VALIDATION.md.',
  )
  process.exitCode = 1
})
