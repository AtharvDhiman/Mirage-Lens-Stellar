import { expect, test, type Page } from '@playwright/test'
import { createCanvas } from '@napi-rs/canvas'
async function open(page: Page) {
  const unexpected: string[] = []
  await page.goto('#/demo/partial')
  page.on('request', (r) => {
    if (
      !/^(?:blob|data):/.test(r.url()) &&
      (r.method() !== 'GET' ||
        !r.url().startsWith(new URL('./', page.url()).href) ||
        /private-receipt/.test(r.url()))
    )
      unexpected.push(r.method())
  })
  await page.getByRole('button', { name: 'Scan receipt' }).click()
  await page.getByTestId('receipt-input').waitFor({ state: 'attached' })
  return unexpected
}
async function scan(page: Page, buffer: Buffer) {
  await page
    .getByTestId('receipt-input')
    .setInputFiles({ name: 'private-receipt.png', mimeType: 'image/png', buffer })
  await expect(page.getByTestId('scan-status')).toContainText('1 scanned', { timeout: 45000 })
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
}
test('a refund row in contribution history is independent of the paid order header', async ({
  page,
}) => {
  const c = createCanvas(1100, 395)
  const ctx = c.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.fillStyle = 'black'
  ctx.font = 'bold 33px Arial'
  ;[
    'Financial contribution to Open Project',
    'Contribution 137',
    'From donor to project',
    'Paid with',
    'Refund of contribution',
    'Paid by the project',
  ].forEach((s, i) => ctx.fillText(s, 42, 45 + i * 58))
  const unexpected = await open(page)
  await scan(page, c.toBuffer('image/png'))
  await expect(page.getByTestId('context-note')).toHaveAttribute('data-history', 'Refund entry')
  await expect(page.getByTestId('ocr-text')).toContainText('Refund of')
  await expect(page.locator('.scan dt').first()).not.toHaveText('OCR · Paid')
  await page.getByRole('button', { name: 'Clear images' }).click()
  await expect(page.getByTestId('context-note')).toHaveCount(0)
  expect(unexpected).toEqual([])
})
test('a conspicuous label is read from its letters even on a different background', async ({ page }) => {
  const c = createCanvas(1090, 300),
    ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.fillStyle = '#142333'
  ctx.font = '30px Arial'
  ctx.fillText('Reimbursement', 28, 68)
  ctx.fillText('Submitted by a member', 28, 180)
  ctx.fillStyle = '#e6f9e1'
  ctx.fillRect(800, 30, 220, 60)
  ctx.fillStyle = '#12121b'
  ctx.font = 'bold 32px Arial'
  ctx.fillText('PENDING', 835, 72)
  const unexpected = await open(page)
  await scan(page, c.toBuffer('image/png'))
  await expect(page.getByTestId('context-note')).toHaveAttribute('data-badge', 'Pending')
  await expect(page.getByTestId('ocr-text')).toHaveText('PENDING')
  await expect(page.locator('.scan dt').first()).toHaveText('OCR · Initiated')
  await page.getByRole('button', { name: 'Clear images' }).click()
  await expect(page.getByTestId('context-note')).toHaveCount(0)
  expect(unexpected).toEqual([])
})
