import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import assert from 'node:assert/strict'

// Serve only the local build through Playwright. No network, wallet or account requests.
const builds = process.argv.slice(2)
if (!builds.length) builds.push('dist')
const pages = [
  ['demo/partial', '.amount b'],
  ['demo/usdc', '.amount b'],
  ['verify', '.lookup'],
  ['study', '.study'],
  ['device', 'main h1'],
  ['pilot', '.batch-summary'],
  ['merchant', '.dw-orders'],
]
const base = 'http://127.0.0.1/Mirage-Lens-Stellar/'
const types = {
  js: 'text/javascript',
  css: 'text/css',
  html: 'text/html',
  svg: 'image/svg+xml',
  png: 'image/png',
  woff2: 'font/woff2',
}
const cache = new Map()
function file(build, path) {
  const key = join(build, path)
  if (!cache.has(key)) {
    const body = readFileSync(key)
    cache.set(key, { body, gzip: path.endsWith('.js') ? gzipSync(body).length : 0 })
  }
  return cache.get(key)
}
const browser = await chromium.launch()
console.log('Chromium ' + browser.version())
try {
  for (const [route, selector] of pages) {
    const results = builds.map(() => [])
    for (let i = 0; i < 6; i++) {
      for (const index of i % 2 ? [...builds.keys()].reverse() : [...builds.keys()]) {
        const page = await browser.newPage()
        try {
          const scripts = []
          const blocked = []
          await page.route('**/*', (req) => {
            const url = req.request().url()
            const path = url.startsWith(base)
              ? url.slice(base.length).split(/[?#]/)[0] || 'index.html'
              : ''
            if (
              !/^(?:index\.html|lens\.svg|receipt\.png|assets\/[a-z0-9_.-]+\.(?:js|css|woff2))$/i.test(
                path,
              )
            ) {
              blocked.push(path)
              return req.abort()
            }
            const item = file(builds[index], path)
            if (item.gzip) scripts.push(item)
            return req.fulfill({ contentType: types[path.split('.').at(-1)], body: item.body })
          })
          await page.addInitScript((selector) => {
            const observer = new MutationObserver(() => {
              if (document.querySelector(selector)) {
                window.routeReady = performance.now()
                observer.disconnect()
              }
            })
            observer.observe(document, { subtree: true, childList: true })
          }, selector)
          await page.goto(base + '#/' + route, { waitUntil: 'domcontentloaded' })
          await page.locator(selector).first().waitFor({ timeout: 9000 })
          const ms = await page.evaluate(() => window.routeReady)
          assert(ms > 0)
          assert.deepEqual(blocked, [])
          if (i)
            results[index].push([
              scripts.length,
              scripts.reduce((n, s) => n + s.body.length, 0),
              scripts.reduce((n, s) => n + s.gzip, 0),
              ms,
            ])
        } finally {
          await page.close()
        }
      }
    }
    const metrics = results.map((r) => r.sort((a, b) => a[3] - b[3])[2].map(Math.round))
    console.log(route, JSON.stringify(metrics))
  }
} finally {
  await browser.close()
}
