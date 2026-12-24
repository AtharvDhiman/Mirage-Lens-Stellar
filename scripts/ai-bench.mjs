import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'

const base = 'http://127.0.0.1:5189/Mirage-Lens-Stellar/'
const source =
  'https://huggingface.co/qvac/VisionPsy2-490M-GGUF/resolve/6cf5815fe06c87445e4870523d0d27b4225416c9/'
const files = ['VisionPsy2-490M-q4_k_m-imat.gguf', 'mmproj-VisionPsy2-490M-q8.gguf']
const testingLocal = process.argv.includes('--local-weights')
if (!testingLocal && !process.argv.includes('--allow-download'))
  throw Error(
    'Use --allow-download to fetch 358 MB from Hugging Face or --local-weights for pinned files.',
  )
const inputs = [
  ['Refund request   15 XLM', 'Unclear'],
  ['Refund denied   15 XLM', 'Failed'],
  ['Refund in progress   15 XLM', 'Initiated'],
  ['Refund settled   15 XLM', 'Paid'],
]
function image(line) {
  const canvas = createCanvas(840, 190)
  const c = canvas.getContext('2d')
  c.fillStyle = 'white'
  c.fillRect(0, 0, 840, 190)
  c.font = 'bold 42px Arial'
  c.fillStyle = 'black'
  c.fillText(line, 42, 83)
  c.font = '26px Arial'
  c.fillText('Synthetic example', 42, 145)
  return canvas.toBuffer('image/png')
}

// A one-run cache of the two official GGUF files. The browser worker still
// checks the pinned size and digest on every separate call.
const weights = new Map()
let allowed = false
const server = await createServer({
  cacheDir: '.local/ai-vite-cache',
  server: { host: '127.0.0.1', port: 5189, strictPort: true, hmr: false, watch: null },
  plugins: [
    {
      name: 'paired-status',
      enforce: 'pre',
      transform(code, id) {
        if (!id.split('?')[0].endsWith('/src/scan/vision.worker.ts')) return
        if (!code.includes(source)) throw Error('Model source changed')
        return code.replace(source, new URL('/local-model/', base).href)
      },
      configureServer(s) {
        s.middlewares.use(async (req, res, next) => {
          const file = files.find((name) => req.url === '/local-model/' + name)
          if (!file) return next()
          if (!allowed || req.method !== 'GET') {
            res.writeHead(403)
            res.end()
            return
          }
          try {
            if (!weights.has(file)) {
              if (testingLocal) weights.set(file, await readFile('.local/ai-' + file))
              else {
                const r = await fetch(source + file, {
                  credentials: 'omit',
                  referrerPolicy: 'no-referrer',
                })
                if (!r.ok) throw Error('Model unavailable')
                weights.set(file, Buffer.from(await r.arrayBuffer()))
              }
            }
            res.writeHead(200, {
              'Content-Type': 'application/octet-stream',
              'Cache-Control': 'no-store',
            })
            res.end(weights.get(file))
          } catch {
            res.writeHead(502)
            res.end()
          }
        })
      },
    },
  ],
})
let browser
const rows = []
try {
  await server.listen()
  browser = await chromium.launch()
  console.log('Chromium', browser.version())
  const page = await browser.newPage()
  const unexpected = []
  page.on('pageerror', (e) => unexpected.push(e.name))
  await page.context().route('https://**', async (route) => {
    unexpected.push('unexpected external request')
    return route.abort()
  })
  await page.goto(base + '#/scan')
  for (const [index, [line, expected]] of inputs.entries()) {
    allowed = false
    const started = Date.now()
    await page
      .getByTestId('receipt-input')
      .setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: image(line) })
    await page
      .getByTestId('scan-status')
      .filter({ hasText: /1 scanned/ })
      .waitFor({ timeout: 95000 })
    const ocrMs = Date.now() - started
    const ocr = (await page.locator('.scan dt').first().innerText()).split(' · ')[1]
    const original = await page.getByTestId('ocr-text').innerText()
    const comparison = await page.getByTestId('scan-comparison').innerText()
    const ai = page.locator('.scan-ai')
    let suggestion = ocr
    let aiMs = 0
    if (await ai.count()) {
      await ai.locator('summary').click()
      assert(await ai.locator('button').isDisabled())
      await ai.locator('input').check()
      assert.deepEqual(unexpected, [])
      allowed = true
      const before = Date.now()
      await ai.locator('button').click()
      await ai.locator('b,[role="alert"]').first().waitFor({ timeout: 370000 })
      suggestion = (await ai.locator('b').count())
        ? (await ai.locator('b').innerText()).split(' · ')[1]
        : 'Rejected'
      aiMs = Date.now() - before
      if (suggestion === 'Rejected') {
        const problem = await ai.getByRole('alert').innerText()
        // This message is exclusively emitted by the Paid guard, never a parse failure.
        if (problem.startsWith('Manual review required.')) suggestion = 'Manual review'
        else console.log(problem)
      }
    }
    assert.equal(await page.getByTestId('ocr-text').innerText(), original)
    assert.equal(await page.getByTestId('scan-comparison').innerText(), comparison)
    assert.deepEqual(unexpected, [])
    const row = {
      sample: index + 1,
      expected,
      ocr,
      modelLabel: suggestion === 'Manual review' ? 'Paid' : suggestion,
      suggestion,
      ocrMs,
      aiMs,
    }
    rows.push(row)
    console.log(JSON.stringify(row))
    await page.getByRole('button', { name: 'Clear images' }).click()
  }
  assert.equal(weights.size, 2)
  assert(rows.every((r) => r.aiMs > 0))
  assert(
    rows.every((r) => r.suggestion !== 'Paid'),
    'An unverified payment suggestion escaped review',
  )
  assert(
    rows.every((r) => r.suggestion !== 'Rejected'),
    'At least one model call failed validation',
  )
  console.log(
    'OCR matches',
    rows.filter((r) => r.ocr === r.expected).length,
    'Model matches',
    rows.filter((r) => r.modelLabel === r.expected).length,
    'Manual holds',
    rows.filter((r) => r.suggestion === 'Manual review').length,
    'of',
    rows.length,
  )
} finally {
  await browser?.close()
  await server.close()
}
