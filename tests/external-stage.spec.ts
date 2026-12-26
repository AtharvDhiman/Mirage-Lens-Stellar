import { test, expect } from '@playwright/test'
import { createCanvas } from '@napi-rs/canvas'

test('a reported card credit cannot add a Stellar payout', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const canvas = createCanvas(1050, 130)
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 1050, 130)
  c.font = '36px Arial'
  c.fillStyle = '#111'
  c.fillText('Refund posted to your card', 30, 78)
  await page.goto('#/scan')
  await page
    .getByTestId('receipt-input')
    .setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: canvas.toBuffer('image/png') })
  const panel = page.getByTestId('external-stage')
  await expect(panel).toContainText('Credit reported', { timeout: 45000 })
  await expect(panel).toContainText('cannot establish a Stellar payment')
  await expect(page.locator('.scan dt').first()).toHaveText('OCR · Other rail')
  await expect(page.getByTestId('payout-match')).toHaveCount(0)
  await expect(page.locator('.scan dt').filter({ hasText: 'Returned' }).locator('..')).toContainText(
    '25 XLM',
  )
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Clear images' }).click()
  await expect(panel).toHaveCount(0)
})
