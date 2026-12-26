import { test, expect } from '@playwright/test'
import { createCanvas } from '@napi-rs/canvas'
test.use({ isMobile: true, hasTouch: true, viewport: { width: 360, height: 780 } })
test('a clipped history points to the source and never credits a fee', async ({ page }) => {
  const canvas = createCanvas(1120, 448)
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, 1120, 448)
  c.font = '34px Arial'
  c.fillStyle = '#111'
  const lines = [
    'Refund of contribution',
    'Received by the buyer on Friday',
    'Host fee',
    'Paid by the collective on Friday',
    'Received by the host on Saturday',
    'Refund of the next contribution',
  ]
  lines.forEach((line, i) => c.fillText(line, 28, 58 + 66 * i))
  await page.goto('#/scan')
  await page
    .getByTestId('receipt-input')
    .setInputFiles({ name: 'activity.png', mimeType: 'image/png', buffer: canvas.toBuffer('image/png') })
  const note = page.getByTestId('context-note')
  await expect(note).toHaveAttribute('data-history', 'Refund entry', { timeout: 45000 })
  await expect(note).toContainText('header missing')
  await expect(note).toContainText('last refund row is incomplete')
  await page.getByText('Inspect activity lines', { exact: false }).tap()
  const fee = page.locator('.activity-map').getByRole('button', { name: /Fee/ })
  await fee.tap()
  await expect(fee).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('ocr-text')).toContainText(/host fee/i)
  await expect(page.getByLabel('Source line')).toBeFocused()
  await expect(page.getByTestId('payout-match')).toHaveCount(0)
  await expect(page.getByTestId('scan-comparison')).toContainText('provider record')
  await expect(page.locator('.scan dt').filter({ hasText: 'Returned' }).locator('..')).toContainText(
    '25 XLM',
  )
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Clear images' }).tap()
  await expect(note).toHaveCount(0)
  await expect(page.locator('.activity-map')).toHaveCount(0)
})
