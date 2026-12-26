import { chromium, webkit } from '@playwright/test'
import { createCanvas } from '@napi-rs/canvas'
import { strict as assert } from 'node:assert'
import { score, holdout } from './status-score'
import { externalStage } from '../src/scan/external-stage'
import { parse } from '../src/scan/claims'

const base = new URL(process.env.LENS_URL ?? 'http://127.0.0.1:4173/Mirage-Lens-Stellar/')

function render(line: string, i: number) {
  const canvas = createCanvas(1200, 142)
  const c = canvas.getContext('2d')
  c.fillStyle = i % 2 === 0 ? '#fff' : '#faf4ed'
  c.fillRect(0, 0, 1200, 142)
  c.fillStyle = '#202124'
  c.font = i % 2 === 0 ? '32px Arial' : 'bold 29px Arial'
  c.fillText(line, 30, 84, 1140)
  const jpeg = i % 3 === 0
  return {
    name: jpeg ? 'scan.jpg' : 'scan.png',
    mimeType: jpeg ? 'image/jpeg' : 'image/png',
    buffer: jpeg ? canvas.toBuffer('image/jpeg', 81) : canvas.toBuffer('image/png'),
  }
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: engine === webkit ? 390 : 1440, height: 900 },
    })
    const lines: string[] = []
    const unexpected: string[] = []
    page.on('pageerror', () => unexpected.push('uncaught error'))
    page.on('request', (r) => {
      if (/^(blob|data):/.test(r.url())) return
      const u = new URL(r.url())
      if (
        r.method() !== 'GET' ||
        u.origin !== base.origin ||
        !u.pathname.startsWith(base.pathname) ||
        u.search ||
        r.postData() ||
        /wording.worker|vision.worker/.test(u.pathname)
      )
        unexpected.push('unexpected request')
    })
    await page.goto(new URL('#/scan', base).href)
    const start = Date.now()
    let wrap = 0
    for (let i = 0; i < holdout.length; i += 12) {
      const batch = holdout.slice(i, i + 12)
      await page
        .getByTestId('receipt-input')
        .setInputFiles(batch.map(([line], j) => render(line, i + j)))
      await page
        .getByTestId('scan-status')
        .filter({ hasText: new RegExp('^' + batch.length + ' scanned') })
        .waitFor({ timeout: 180000 })
      for (let j = 0; j < batch.length; j++) {
        await page.getByLabel('Source image').selectOption(String(j))
        const line = await page.getByTestId('ocr-text').innerText()
        // The summary can describe the whole document. Compare the actual
        // selected OCR line to its own status, including non-Stellar rails.
        const current = await page.getByTestId('ocr-text').getAttribute('data-ocr-status')
        if (current !== parse(line).status)
          throw Error('Status differs from local build on row ' + (i + j))
        const stage = parse(line).status === 'Other rail' ? externalStage(line) : undefined
        const note = page.getByTestId('external-stage')
        if (stage) assert.equal(await note.getAttribute('data-stage'), stage)
        else assert.equal(await note.count(), 0)
        if ((await page.getByLabel('Source line').locator('option').count()) > 1) wrap++
        lines.push(line)
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      }
      await page.getByRole('button', { name: 'Clear images' }).click()
    }
    assert.deepEqual(unexpected, [])
    console.log(
      engine.name(),
      browser.version(),
      lines.length + ' synthetic images',
      Date.now() - start + 'ms',
      wrap + ' with multiple OCR lines',
    )
    score(lines)
  } finally {
    await browser.close()
  }
}
