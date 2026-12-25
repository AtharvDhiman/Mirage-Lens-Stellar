import { chromium } from '@playwright/test'
import { readFileSync, existsSync, writeFileSync } from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
const root = '.local/sroie/test/'
const labels = JSON.parse(readFileSync(root + 'labels.json', 'utf8'))
assert.equal(labels.length, 361)
import { preview } from 'vite'
const server = await preview({
  configFile: false,
  base: '/Mirage-Lens-Stellar/',
  preview: { host: '127.0.0.1', port: 4291, strictPort: true },
})
const base = 'http://127.0.0.1:4291/Mirage-Lens-Stellar/'
const concurrency = process.argv.includes('--workers=3') ? 3 : 2
const fields = ['refund', 'paid', 'change']
const checksum = createHash('sha256')
for (const path of [
  'src/scan/reader.ts',
  'src/scan/ink.ts',
  'src/scan/Scan.tsx',
  'src/scan/ContextNote.tsx',
  'dist/index.html',
  'src/scan/receipt-context.ts',
  'src/scan/context-weights.json',
  'src/scan/context-features.ts',
  'src/scan/images.ts',
  'scripts/sroie-bench.mjs',
])
  checksum.update(readFileSync(path))
const progress = root + 'scores-' + checksum.digest('hex').slice(0, 16) + '.json'
// Local resume stores only predictions and preprocessing flags. The browser receives no labels.
const rows =
  process.argv.includes('--resume') && existsSync(progress)
    ? JSON.parse(readFileSync(progress, 'utf8'))
    : {}
const browser = await chromium.launch()
let cursor = 0
const start = Date.now()
async function session() {
  const page = await browser.newPage()
  let network = 0,
    errors = 0
  await page.route('**/*', (r) => {
    const req = r.request()
    if (
      !req.url().startsWith(base) ||
      req.method() !== 'GET' ||
      req.postData() ||
      new URL(req.url()).search
    ) {
      network++
      return r.abort()
    }
    return r.continue()
  })
  page.on('pageerror', () => errors++)
  await page.goto(base + '#/scan')
  const input = page.getByTestId('receipt-input')
  await input.waitFor({ state: 'attached' })
  while (cursor < labels.length) {
    const id = cursor++
    if (rows[id]) continue
    let buffer = readFileSync(root + id + '.jpg')
    const image = await loadImage(buffer)
    const scale = Math.min(1, 920 / image.width, 1920 / image.height)
    if (scale < 1 || buffer.length > 4194304) {
      const canvas = createCanvas(Math.round(image.width * scale), Math.round(image.height * scale))
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
      buffer = canvas.toBuffer('image/jpeg', 95)
    }
    await input.setInputFiles({ name: 'scan.jpg', mimeType: 'image/jpeg', buffer })
    await page
      .getByTestId('scan-status')
      .filter({ hasText: /^1 scanned/ })
      .waitFor({ timeout: 115000 })
    const note = page.getByTestId('context-note')
    const result = (await note.count())
      ? await note.evaluate((n) =>
          Object.fromEntries(
            Object.entries(n.dataset)
              .filter(([k]) => k !== 'testid')
              .map(([k, v]) => [k, v === 'true']),
          ),
        )
      : null
    if (result) for (const name of fields) assert.equal(typeof result[name], 'boolean')
    rows[id] = { result, scaled: scale < 1 }
    const total = Object.keys(rows).length
    await page.getByRole('button', { name: 'Clear images' }).click()
    assert.equal(network, 0)
    assert.equal(errors, 0)
    writeFileSync(progress, JSON.stringify(rows))
    if (total % 20 === 0 || total === 3)
      console.log('Read', total, 'in', Math.round((Date.now() - start) / 1000), 's')
  }
  await page.close()
}
try {
  console.log('Chromium', browser.version())
  await Promise.all(Array.from({ length: concurrency }, session))
} finally {
  await browser.close()
  await server.close()
}
assert.equal(Object.keys(rows).length, labels.length)
const score = (field) => {
  let tp = 0,
    tn = 0,
    fp = 0,
    fn = 0,
    failures = 0
  for (const [i, label] of labels.entries()) {
    const found = rows[i].result
    if (!found) failures++
    else if (label[field]) {
      if (found[field]) tp++
      else fn++
    } else if (found[field]) fp++
    else tn++
  }
  return {
    tp,
    tn,
    fp,
    fn,
    failures,
    positives: labels.filter((l) => l[field]).length,
    correct: tp + tn,
    n: labels.length,
  }
}
console.table(Object.fromEntries(fields.map((f) => [f, score(f)])))
console.log(
  'Scaled',
  Object.values(rows).filter((r) => r.scaled).length,
  'all three correct',
  labels.filter((v, i) => fields.every((f) => v[f] === rows[i].result?.[f])).length,
  'of',
  labels.length,
)
