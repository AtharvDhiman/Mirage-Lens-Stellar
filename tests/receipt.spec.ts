import { test, expect } from '@playwright/test'
import { createCanvas } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
const config = JSON.parse(readFileSync('deployments/testnet.json', 'utf8'))

function image(text: string) {
  const c = createCanvas(1040, 150)
  const ctx = c.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.fillStyle = '#17191a'
  ctx.font = '34px Arial'
  ctx.fillText(text, 32, 94)
  return { name: 'private-string.png', mimeType: 'image/png', buffer: c.toBuffer('image/png') }
}

test('receipt sample and opt-in wording worker are private and do not change a payout', async ({
  page,
}) => {
  const urls: string[] = []
  const requests: string[] = []
  page.on('request', (r) => {
    urls.push(r.url())
    if (
      r.method() !== 'GET' ||
      r.postData() ||
      /private-string|localcanary/i.test(r.url() + JSON.stringify(r.headers()))
    )
      requests.push('unexpected transfer')
  })
  await page.goto('#/demo/partial')
  await page.getByRole('button', { name: 'Scan receipt' }).click()
  await page.getByRole('button', { name: 'Try sample receipt' }).click()
  await expect(page.getByTestId('scan-status')).toContainText('1 scanned', { timeout: 45000 })
  await expect(page.getByTestId('scan-comparison')).toContainText('15 XLM above')
  await expect(page.getByTestId('payout-match')).toContainText('missing transaction hash')
  await page.getByRole('button', { name: 'Clear images' }).click()
  await page.getByTestId('receipt-input').setInputFiles(image('Refund request 25 XLM LOCALCANARY'))
  await expect(page.getByTestId('scan-status')).toContainText('1 scanned', { timeout: 45000 })
  await expect(page.locator('.scan dt').first()).toHaveText('OCR · Unclear')
  const before = await page.getByTestId('ocr-text').innerText()
  expect(urls.some((u) => u.includes('wording.worker'))).toBe(false)
  await page.getByRole('button', { name: 'Check unclear wording' }).click()
  await expect(page.locator('.scan-wording [role=status]')).toContainText(
    /No reliable suggestion|Suggested status/,
  )
  await expect(page.getByTestId('ocr-text')).toHaveText(before)
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  await expect(page.locator('.scan dt').first()).toHaveText('OCR · Unclear')
  await page.getByRole('button', { name: 'Clear images' }).click()
  expect(urls.some((u) => /huggingface|soroban-testnet|vision.worker/.test(u))).toBe(false)
  expect(requests).toEqual([])
})

test('two identical USDC amounts require references and edits are never added to the report', async ({
  page,
}) => {
  const circle = JSON.parse(readFileSync('evidence/testnet/usdc.json', 'utf8'))
  await page.setViewportSize({ width: 360, height: 860 })
  await page.goto('#/demo/usdc')
  await expect(page.locator('.verdict')).toContainText('Net purchase cost before fees · 1 USDC')
  await page.getByRole('button', { name: 'Scan receipt' }).click()
  await page.getByTestId('receipt-input').setInputFiles(image('Refund settled 1 USDC'))
  await expect(page.getByTestId('payout-match')).toContainText('different payouts', { timeout: 45000 })
  await page.getByText('Correct this line').click()
  await page.getByLabel('Transaction hash', { exact: true }).fill(circle.transactions[2].hash)
  await page.getByLabel('Order ID', { exact: true }).fill(config.usdc)
  const buyer = (
    await page
      .locator('#scanner details p')
      .filter({ hasText: /Original buyer · G[A-Z2-7]{55}/ })
      .textContent()
  )?.match(/Original buyer · (G[A-Z2-7]{55})/)?.[1]
  expect(buyer).toBeTruthy()
  await page.getByLabel('Recipient', { exact: true }).fill(buyer!)
  await page.getByRole('button', { name: 'Apply correction' }).click()
  await expect(page.getByTestId('payout-match')).toContainText('Payout reference matches')
  await page.getByLabel('Claim amount').fill('1.01')
  await page.getByRole('button', { name: 'Apply correction' }).click()
  await expect(page.getByTestId('payout-match')).toContainText('amount on this line differs')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  const file = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Masked JSON' }).click()
  const masked = readFileSync(await (await file).path(), 'utf8')
  for (const token of [buyer!, config.usdc, circle.transactions[2].hash, '1.01', 'settled 1 USDC'])
    expect(masked).not.toContain(token)
  expect(JSON.parse(masked).returned).toBe('2 USDC')
})

test.describe('Touch scanner', () => {
  test.use({ isMobile: true, hasTouch: true, viewport: { width: 360, height: 780 } })
  test('a refund policy stays separate from payments and clears with the image', async ({ page }) => {
    await page.goto('#/demo/partial')
    await page.getByRole('button', { name: 'Scan receipt' }).tap()
    await page.getByTestId('receipt-input').setInputFiles(image('STRICTLY NO CASH REFUND'))
    await expect(page.getByTestId('context-note')).toContainText('Refund wording', { timeout: 45000 })
    await expect(page.locator('.scan dt').first()).toHaveText('OCR · Refund policy')
    await expect(page.getByTestId('scan-comparison')).toContainText('store policy')
    await expect(page.getByTestId('payout-match')).toHaveCount(0)
    await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.getByRole('button', { name: 'Clear images' }).tap()
    await expect(page.getByTestId('context-note')).toHaveCount(0)
  })
})
