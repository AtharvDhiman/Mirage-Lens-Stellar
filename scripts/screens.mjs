import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const base = process.argv[2] || 'http://127.0.0.1:4173/Mirage-Lens-Stellar/'
const browser = await chromium.launch()
mkdirSync('submission/screenshots', { recursive: true })
try {
  for (const [name, route, width, height, exclude] of [
    ['partial', 'demo/partial', 1440, 1100],
    ['mobile', 'demo/partial', 390, 844],
    ['excluded', 'demo/partial', 1280, 1030, true],
    ['complete', 'demo/complete', 1440, 1090],
    ['usdc', 'demo/usdc', 1440, 1150],
    ['usdc-mobile', 'demo/usdc-interim', 390, 844],
    ['merchant', 'merchant', 1440, 1200],
    ['merchant-mobile', 'merchant', 390, 844],
    ['scanner', 'scan', 1440, 1500],
    ['study-mobile', 'study', 390, 1020],
    ['mobile-proof', 'demo/partial', 390, 844, true],
  ]) {
    const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    p.on('pageerror', (e) => console.log('Error', e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') console.log('Console', m.text().slice(0, 180))
    })
    await p.goto(base + '#/' + route)
    await p.locator('main h1').first().waitFor({ timeout: 10000 })
    if (exclude) await p.getByRole('button', { name: /Transfer to another wallet/ }).click()
    if (exclude) await p.mouse.move(1, 1)
    if (name === 'excluded')
      await p.locator('#evidence').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await p.evaluate(() => document.fonts.ready)
    if (name === 'scanner') {
      await p.getByRole('button', { name: 'Try sample receipt' }).click()
      await p.getByTestId('scan-status').filter({ hasText: '1 scanned' }).waitFor({ timeout: 60000 })
      await p.getByTestId('scan-comparison').filter({ hasText: '15 XLM above' }).waitFor()
      await p.mouse.move(1, 1)
    }
    if (name === 'merchant-mobile')
      await p.locator('.dw-queue').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    if (name === 'usdc-mobile')
      await p.locator('#review').evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await p.waitForTimeout(350)
    console.log(
      name,
      await p.locator('h1').first().innerText(),
      await p.evaluate(() => document.documentElement.scrollWidth),
    )
    await p.screenshot({
      path: 'submission/screenshots/' + name + '.png',
      fullPage: ['mobile', 'study-mobile', 'scanner'].includes(name),
    })
    await p.close()
  }
} finally {
  await browser.close()
}
