import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { offlineScanner, openBuffer } from './offline-scanner'
import { parse } from '../src/scan/claims'
import { externalStage } from '../src/scan/external-stage'
import { assistedStatus } from '../src/scan/assisted-status'

// Render single-line notifications locally at a readable size. Retain every
// unreadable image in the denominator. Images and OCR output are never stored.
const source = readFileSync(new URL('../fixtures/dec27/transfer.json', import.meta.url))
assert.equal(
  createHash('sha256').update(source).digest('hex'),
  '0b913cfe12b44600a68cf3f5840d06252e150a2a922e0395e77f75084188a1f0',
)
const rows: { text: string; label: string }[] = JSON.parse(source.toString())
assert.equal(rows.length, 72)
function render(line: string, index: number) {
  const c = createCanvas(2000, 148)
  const ctx = c.getContext('2d')
  ctx.fillStyle = index % 2 ? '#f9f4ed' : '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.fillStyle = '#17171a'
  ctx.font = index % 2 ? 'bold 29px Arial' : '31px Arial'
  ctx.fillText(line, 40, 86, 1920)
  return c.toBuffer('image/png')
}
let scanned = 0,
  printed = 0,
  assisted = 0,
  falsePrintedPaid = 0,
  falseAssistedPaid = 0
const browser = process.argv.includes('--webkit') ? 'webkit' : 'chromium'
await offlineScanner(async (page) => {
  for (const [i, r] of rows.entries()) {
    await openBuffer(page, render(r.text, i), '.png')
    const status = page.getByTestId('ocr-text')
    if (await status.count()) {
      const line = await status.innerText()
      if (line.trim()) {
        scanned++
        const claim = parse(line).status
        assert.equal(await status.getAttribute('data-ocr-status'), claim)
        const shown = claim === 'Other rail' ? externalStage(line) : claim
        const extra = assistedStatus(line)
        const target = r.label === 'Review' ? 'Unclear' : r.label
        if (shown === target) printed++
        else if (shown === 'Paid') falsePrintedPaid++
        if (extra === target) assisted++
        else if (extra === 'Paid') falseAssistedPaid++
      }
    }
    await page.reload()
    await page.getByTestId('receipt-input').waitFor({ state: 'attached' })
  }
}, browser)
console.log(
  JSON.stringify({
    browser,
    total: rows.length,
    scanned,
    printed,
    assisted,
    falsePrintedPaid,
    falseAssistedPaid,
  }),
)
