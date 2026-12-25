// Fixed paths, aggregate results only. Fulfil static requests directly from the build.
// No preview server, real origin, persistent browser profile, trace or screenshots.
import { chromium, type Page } from '@playwright/test'
import { readFileSync, lstatSync, readdirSync } from 'node:fs'
import { extname, join, sep } from 'node:path'
import { breakdown, labels, manifest, measure, unique, type Outcome, type Label } from './field-score'
import { header } from '../src/scan/images'
import { statuses } from '../src/scan/claims'

const base = 'http://127.0.0.1:4294/Mirage-Lens-Stellar/'
const fixture = process.argv[2] === '--self-test'
const dir = '.local/field'
const types: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.gz': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}
function local(path: string, limit: number) {
  const stat = lstatSync(path)
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > limit) throw Error()
  return readFileSync(path)
}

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
  const ext = extname(path)
  const buffer = local(path, 4194304)
  header(Uint8Array.from(buffer).buffer)
  await page.getByTestId('receipt-input').setInputFiles({
    name: 'receipt' + ext,
    mimeType: ext === '.png' ? 'image/png' : 'image/jpeg',
    buffer,
  })
  await page
    .locator('[data-testid="scan-status"]')
    .filter({ hasText: /^1 scanned/ })
    .or(page.locator('.scan-drop [role="alert"]'))
    .first()
    .waitFor({ timeout: 105000 })
  if (!(await page.getByTestId('context-note').count())) throw Error()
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
  const assets = new Map<string, string>()
  for (const f of readdirSync('dist', { recursive: true, encoding: 'utf8' })) {
    const path = join('dist', f)
    if (lstatSync(path).isFile() && types[extname(path)])
      assets.set(base + (f === 'index.html' ? '' : f.split(sep).join('/')), path)
  }
  let blocked = 0
  const results: Outcome[] = []
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: false })
    await context.routeWebSocket('**/*', (ws) => {
      blocked++
      void ws.close()
    })
    await context.route('**/*', (route) => {
      const req = route.request()
      const path = assets.get(req.url())
      if (!path || req.method() !== 'GET' || req.postData()) {
        blocked++
        return route.abort()
      }
      return route.fulfill({ path, contentType: types[extname(path)] })
    })
    const page = await context.newPage()
    await page.goto(base + '#/scan')
    await page.getByTestId('receipt-input').waitFor({ state: 'attached' })
    for (const { path, expected } of rows) {
      try {
        results.push(await scan(page, path, expected))
      } catch {
        results.push({ expected, rules: null, assisted: null })
      }
      if (blocked) throw Error()
      await page.reload()
      await page.getByTestId('receipt-input').waitFor({ state: 'attached' })
    }
  } finally {
    await browser.close()
  }
  if (blocked) throw Error()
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
