import { test, expect } from '@playwright/test'

test('Mirage is the front door, and the replay and tools keep their own deep links', async ({
  page,
}) => {
  const errors: string[] = []
  const requests: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => requests.push(r.url()))
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('One refund.')
  await expect(page.locator('.orbit-first canvas')).toBeVisible()
  await expect(page.locator('.amount')).toHaveCount(0)
  expect(
    requests.filter(
      (u) => !u.startsWith(new URL(page.url()).origin + '/') || /ocr\/|xlmReplay-|usdcReplay-/.test(u),
    ),
  ).toEqual([])
  await page.getByRole('button', { name: 'Pause motion' }).click()
  await expect(page.getByRole('button', { name: 'Resume motion' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app', exact: true }).click()
  await expect(page).toHaveURL(/#\/demo\/partial$/)
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  await page.getByRole('link', { name: 'Mirage Lens', exact: true }).click()
  await expect(page).toHaveURL(/#\/mirage$/)
  await page.locator('.orbit-first').getByRole('link', { name: 'Check a refund' }).click()
  await expect(page.locator('main h1')).toHaveText('Check my refund')
  await page.goBack()
  await page.locator('.orbit-bar').getByRole('link', { name: 'Scan receipt' }).click()
  await expect(page.locator('main h1')).toHaveText('Scan a receipt')
  expect(errors).toEqual([])
})

test('the mobile story works with touch, keyboard and reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('#/mirage')
  const chapters = page.getByRole('navigation', { name: 'Story chapters' })
  await expect(chapters).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pause motion' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Scroll to explore' }).click()
  const layers = page.getByRole('slider', { name: 'Rotate refund layers' })
  await expect(layers).toBeInViewport()
  const original = await layers.getAttribute('aria-valuenow')
  await layers.press('ArrowLeft')
  await expect(layers).not.toHaveAttribute('aria-valuenow', original!)
  await page.getByRole('button', { name: 'Follow the transfers' }).click()
  await expect(chapters.locator('[aria-current]')).toHaveText('Transfers')
  await page.getByRole('button', { name: 'See what’s missing' }).click()
  await expect(chapters.locator('[aria-current]')).toHaveText('The gap')
  await expect(page.locator('.ml-tile')).toHaveCount(40)
  await expect(page.locator('.ml-lit')).toHaveCount(25)
  await page.getByRole('button', { name: 'Open menu' }).click()
  const menu = page.getByRole('dialog', { name: 'Mirage menu' })
  await expect(menu).toBeVisible()
  await menu.getByRole('button', { name: 'The receipt' }).click()
  await expect(menu).toBeHidden()
  await expect(page.locator('.orbit-first h1')).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await menu.getByRole('link', { name: 'Merchant', exact: true }).click()
  await expect(page.locator('main h1')).toHaveText('Merchant refunds')
})
