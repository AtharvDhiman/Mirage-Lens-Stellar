import { chromium, webkit } from '@playwright/test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:4173/Mirage-Lens-Stellar/')
const labels = JSON.parse(await readFile('fixtures/ocr/expected.json', 'utf8'))
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  const errors = []
  const requests = []
  try {
    const page = await browser.newPage({
      viewport: { width: engine === webkit ? 390 : 1440, height: 870 },
    })
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (m) => {
      if (m.type() === 'error' || /LOCALCANARY/i.test(m.text())) errors.push('Unexpected browser log')
    })
    page.on('request', (r) => {
      if (!/^(blob|data):/.test(r.url())) requests.push(r)
    })
    await page.goto(new URL('#/scan', base).href)
    const area = page.getByRole('region', { name: 'Receipt comparison' })
    const picker = area.getByTestId('receipt-input')
    const status = area.getByTestId('scan-status')
    const line = area.getByLabel('Source image')
    await picker.waitFor({ state: 'attached' })
    const started = Date.now()
    await picker.setInputFiles(labels.map(([name]) => 'fixtures/ocr/' + name))
    await status
      .filter({ hasText: /^9 scanned/ })
      .or(area.getByRole('alert'))
      .first()
      .waitFor({ timeout: 150000 })
    const elapsed = Date.now() - started
    const results = []
    console.log(engine.name(), browser.version(), elapsed + 'ms for ' + labels.length + ' files')
    for (const [i, [file, expected, amount, symbol, reason]] of labels.entries()) {
      await line.selectOption(String(i))
      const kind = await area.locator('dt').first().innerText()
      const detected = await area.locator('dd').first().innerText()
      const comparison = await area.getByTestId('scan-comparison').innerText()
      const actualAmount = amount ? amount + ' ' + symbol : 'Needs review'
      const ok = kind === 'OCR · ' + expected && detected === actualAmount && comparison.includes(reason)
      results.push(ok)
      console.log(file, ok ? 'PASS' : 'FAIL', kind, detected, comparison)
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
        'horizontal overflow',
      )
    }
    console.log(results.filter(Boolean).length + ' / ' + results.length + ' OCR expectations matched')
    assert.equal(results.every(Boolean), true)
    // Check both warnings independently so one cannot mask a missing indicator.
    const repeated = area.getByTestId('trail-image-9')
    assert.equal(await repeated.getAttribute('data-state'), 'duplicate')
    assert.match(await repeated.innerText(), /Compare with image 1\./)
    await area.getByText(/^Possible duplicate of an earlier image\./).waitFor()
    await line.selectOption('0')
    await area.getByText('Correct this line').click()
    await area.getByLabel('Claim amount').fill('25')
    await area.getByRole('button', { name: 'Apply correction' }).click()
    assert.match(await area.getByTestId('scan-comparison').innerText(), /Same amount/)
    await area.getByRole('button', { name: 'Undo edits' }).click()
    assert.match(await area.getByTestId('scan-comparison').innerText(), /15 XLM above/)
    await area.getByRole('button', { name: 'Clear images' }).click()
    assert.equal(await area.getByTestId('ocr-text').count(), 0)
    await picker.setInputFiles({
      name: 'fake.png',
      mimeType: 'image/png',
      buffer: Buffer.from('<svg>not an image</svg>'),
    })
    await area.getByText(/complete PNG/).waitFor()
    await picker.setInputFiles('fixtures/ocr/A.png')
    await area.getByRole('button', { name: 'Cancel scan' }).click()
    await area.getByText('Scan canceled.').waitFor()
    assert.equal(await area.getByTestId('ocr-text').count(), 0)
    for (const req of requests) {
      const url = new URL(req.url())
      assert.equal(req.method(), 'GET')
      assert.equal(url.origin, base.origin)
      assert(url.pathname.startsWith(base.pathname))
      assert(
        !url.search &&
          !req.postData() &&
          !/LOCALCANARY/i.test(req.url() + JSON.stringify(req.headers())),
      )
    }
    assert(requests.some((r) => r.url().endsWith('worker.min.js')))
    assert(requests.some((r) => r.url().endsWith('eng.traineddata.gz')))
    assert(requests.some((r) => r.url().endsWith('lstm.wasm.js')))
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
}
