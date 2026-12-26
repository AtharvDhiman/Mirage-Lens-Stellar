// Isolated OCR tests have no preview server, live RPC, telemetry or saved images.
import { chromium, webkit, type Page } from '@playwright/test'
import { readFileSync, lstatSync, readdirSync } from 'node:fs'
import { join, extname, sep } from 'node:path'
import { header } from '../src/scan/images'
const base = 'http://127.0.0.1:4294/Mirage-Lens-Stellar/'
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
export function local(path: string, limit: number) {
  const stat = lstatSync(path)
  if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1 || stat.size > limit) throw Error()
  return readFileSync(path)
}

export async function openImage(page: Page, path: string) {
  await openBuffer(page, local(path, 4194304), extname(path))
}
export async function openBuffer(page: Page, buffer: Buffer, ext: string) {
  if (!['.png', '.jpg', '.jpeg'].includes(ext.toLowerCase())) throw Error('Unsupported image')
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
}
export async function offlineScanner(
  run: (page: Page) => Promise<void>,
  engine: 'chromium' | 'webkit' = 'chromium',
) {
  const assets = new Map<string, string>()
  for (const f of readdirSync('dist', { recursive: true, encoding: 'utf8' })) {
    const path = join('dist', f)
    if (lstatSync(path).isFile() && types[extname(path)])
      assets.set(base + (f === 'index.html' ? '' : f.split(sep).join('/')), path)
  }
  let blocked = 0
  const browser = await (engine === 'webkit' ? webkit : chromium).launch()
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

    await run(page)
  } finally {
    await browser.close()
  }
  if (blocked) throw Error()
}
