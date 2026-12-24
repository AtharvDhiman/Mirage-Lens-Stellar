import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
const config = JSON.parse(readFileSync('deployments/testnet.json', 'utf8'))
const live = !!process.env.LENS_LIVE
test('no-wallet walkthrough, exclusions, masked pack, deep links, import and reset', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.goto('./')
  await expect(page.getByRole('heading', { name: '15 XLM still outstanding' })).toBeVisible()
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  await expect(page.locator('#detail')).toContainText('Event 0 · 25 XLM')
  await expect(page.locator('#detail a')).toHaveAttribute(
    'href',
    /^https:\/\/stellar.expert\/explorer\/testnet\/tx\/[a-f0-9]{64}$/,
  )
  await page.getByRole('button', { name: /Transfer to another wallet/ }).click()
  await expect(page.locator('#detail')).toContainText('Expected buyer')
  await page.getByRole('button', { name: /Repeated receipt/ }).click()
  await expect(page.locator('#detail')).toContainText('already checked')
  await page.getByRole('button', { name: /Refund initiated/ }).click()
  await expect(page.locator('#detail')).toContainText('No second payout')
  await page.getByRole('button', { name: /Screenshot claims/ }).click()
  await expect(page.locator('.difference')).toContainText('15 XLM')
  await page.getByText('What happens on a retry or overpayment?').click()
  await expect(page.getByText(/Repeated the 25/)).toBeVisible()
  await expect(page.getByText(/Tried 16/)).toBeVisible()
  await page.getByText('Try the completed case').click()
  await expect(page.locator('.amount b')).toHaveText(['40', '40', '0'])
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Fully refunded' })).toBeVisible()
  await page.getByRole('link', { name: '1. Approval' }).click()
  await expect(page.locator('.amount b')).toHaveText(['40', '0', '40'])
  await page.getByText('2. First payout').click()
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  await page.goBack()
  await expect(page.locator('.amount b')).toHaveText(['40', '0', '40'])
  await page.getByText('3. Final payout').click()
  const dl = page.waitForEvent('download')
  await page.getByText('Masked JSON').click()
  const data = readFileSync(await (await dl).path(), 'utf8')
  expect(data).not.toContain(config.complete)
  expect(JSON.parse(data).installments.length).toBe(2)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.summary')).toBeHidden()
  await expect(page.locator('#report p').first()).toBeVisible()
  await page.emulateMedia({ media: 'screen' })
  await page.getByText('Reset investigation').click()
  await page.getByText('Check my refund').click()
  await page.locator('.import input').setInputFiles({
    name: 'fake.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"verified":true,"name":"<script>bad</script>"}'),
  })
  await expect(page.getByRole('alert')).toContainText('Invalid')
  await page.locator('.import input').setInputFiles('evidence/testnet/bundle.json')
  await expect(page.getByText(/Published replay checksum/)).toBeVisible()
  expect(
    requests.filter(
      (u) => u.includes('soroban-testnet') || u.includes('/ocr/') || u.includes('huggingface'),
    ),
  ).toEqual([])
  expect(errors).toEqual([])
})
test('receipt scan, local editing and undo never change returned funds', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('#/demo/partial')
  await page.getByRole('button', { name: 'Scan receipt' }).click()
  await page.getByTestId('receipt-input').setInputFiles('public/receipt.png')
  await expect(page.getByTestId('scan-status')).toContainText('1 scanned', { timeout: 60000 })
  await expect(page.getByLabel('Claim amount')).toHaveValue('40')
  await page.getByText('Correct this line').click()
  await page.getByLabel('Claim amount').fill('30')
  await page
    .getByRole('button', { name: /Apply|Save correction/i })
    .first()
    .click()
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  await page.getByRole('button', { name: /Undo/ }).first().click()
  await expect(page.getByLabel('Claim amount')).toHaveValue('40')
  await page.getByRole('button', { name: 'Clear & close' }).click()
  await expect(page.locator('.scan')).toHaveCount(0)
  expect(errors).toEqual([])
})
test('responsive pages', async ({ page }) => {
  for (const width of [360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of ['demo/partial', 'demo/complete', 'verify', 'merchant', 'customer', 'scan']) {
      await page.goto('#/' + route)
      await page.locator('main h1').first().waitFor()
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(150)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width + ' ' + route,
      ).toBeLessThanOrEqual(width)
    }
  }
})
if (live)
  test('fresh RPC from public origin, both orders and hash lookup', async ({ page }) => {
    test.setTimeout(180000)
    await page.goto('./')
    await page.getByRole('button', { name: 'Check on Testnet' }).click()
    await expect(page.locator('.livebar')).toBeVisible({ timeout: 60000 })
    await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
    await page.goto('#/verify/' + config.complete)
    await page.reload()
    await page.getByRole('button', { name: 'Check on Testnet' }).click()
    await expect(page.locator('.amount b')).toHaveText(['40', '40', '0'], { timeout: 60000 })
    await page.getByLabel('Reference type').selectOption({ label: 'Transaction hash' })
    await page
      .getByLabel('Public reference')
      .fill(JSON.parse(readFileSync('evidence/testnet/bundle.json', 'utf8')).transactions[2].hash)
    await page.getByRole('button', { name: 'Check on Testnet' }).click()
    await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'], { timeout: 60000 })
  })
