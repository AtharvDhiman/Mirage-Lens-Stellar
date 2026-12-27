import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('retry evidence shows route changes, keeps identifiers private and clears outdated evidence', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await page.goto('#/pilot/retry')
  const pane = page.getByRole('region', { name: 'Retry evidence' })
  await expect(pane).toContainText('Status conflict')
  const requests: string[] = []
  page.on('request', (req) => {
    const url = new URL(req.url())
    if (
      req.resourceType() === 'font' &&
      req.method() === 'GET' &&
      !req.postData() &&
      url.origin === new URL(page.url()).origin &&
      !url.search &&
      url.pathname.endsWith('.woff2') &&
      !url.pathname.includes('pilot-canary')
    )
      return
    requests.push(req.url())
  })
  const record = page.getByRole('button', { name: /Record 5/ })
  await record.click()
  await expect(pane).toContainText('Routing ID 43')
  await expect(pane).toContainText('Routing ID 42')
  await pane.locator('summary').click()
  await expect(pane).toContainText('27727982445473794')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Masked review' }).click(),
  ])
  const saved = await readFile(await file.path(), 'utf8')
  expect(saved).toContain('Testnet replay,5,Route changed,0,1')
  expect(saved).not.toMatch(/ticket-|277279824|[a-f0-9]{64}/)
  const [sample] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Sample CSV' }).click(),
  ])
  const csv = await readFile(await sample.path(), 'utf8')
  await page.getByText('Evidence and limits').click()
  const sender = await page.locator('.pilot-audit code').innerText()
  await page.getByText('Use your export').click()
  await page.getByLabel('Distribution account at the time').fill(sender)
  await page.locator('input[type=file]').setInputFiles({
    name: 'history.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv.replaceAll('ticket-B', 'pilot-canary')),
  })
  await expect(page.locator('.batch-control')).toContainText('6 records')
  await expect(page.locator('body')).not.toContainText('pilot-canary')
  expect(requests).toEqual([])
  await page.route('https://horizon-testnet.stellar.org/**', (r) => r.abort())
  await page.getByText('Check on Testnet').click()
  await expect(page.getByRole('alert')).toContainText('Results withheld')
  await expect(pane).toHaveCount(0)
  expect(requests.every((url) => url === 'https://horizon-testnet.stellar.org/')).toBeTruthy()
  await page.getByText('Clear history').click()
  await expect(page.getByLabel('Distribution account at the time')).toHaveValue('')
  await expect(page.getByText('Check on Testnet')).toBeDisabled()
  await page.getByText('Return to sample').click()
  await expect(pane).toContainText('Status conflict')
})

if (process.env.LENS_LIVE)
  test('retry history agrees on Testnet through Horizon and RPC', async ({ page }) => {
    await page.goto('#/pilot/retry')
    await page.getByText('Check on Testnet').click()
    await expect(page.locator('.retry-status')).toContainText('Horizon + RPC Testnet · 3 of 5', {
      timeout: 65000,
    })
    await page.getByRole('button', { name: /Record 5/ }).click()
    await expect(page.locator('.retry-proof')).toContainText('Routing ID 42')
  })
