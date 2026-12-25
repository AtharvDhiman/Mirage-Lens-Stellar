import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
const bundle = JSON.parse(readFileSync('evidence/testnet/bundle.json', 'utf8'))
const [purchase, approval, part, direct] = bundle.transactions
const link = (hash: string) => 'https://stellar.expert/explorer/testnet/tx/' + hash
const rpc = 'https://soroban-testnet.stellar.org/'
async function open(page: Page) {
  await page.goto('#/demo/partial')
  await page.getByRole('button', { name: 'Scan receipt' }).click()
  await page.getByRole('button', { name: 'Try sample receipt' }).click()
  await page.getByText('Check a transaction link', { exact: true }).click({ timeout: 45000 })
}
test('manual public link cross-check stays separate from OCR, signed actions and the report', async ({
  page,
}) => {
  const requests: string[] = []
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.name))
  page.on('request', (req) => {
    if (req.method() !== 'GET' && req.url() !== rpc) errors.push('unexpected write')
    if (req.url().startsWith('https://stellar.expert/')) errors.push('followed user link')
  })
  await page.route(rpc + '**', async (route) => {
    const { id, method, params } = route.request().postDataJSON()
    requests.push(method)
    let result: unknown
    if (method === 'getNetwork') result = { passphrase: bundle.network }
    if (method === 'getTransaction') {
      expect(Object.keys(params)).toEqual(['hash'])
      result = [purchase, approval, part, direct].find((x) => x.hash === params.hash)
    }
    if (!result) errors.push('unexpected RPC')
    await route.fulfill({ json: { jsonrpc: '2.0', id, result } })
  })
  await page.setViewportSize({ width: 360, height: 780 })
  await open(page)
  const input = page.getByLabel('Testnet transaction link or full hash')
  const check = page.getByRole('button', { name: 'Check transaction on Testnet' })
  await input.fill(link(part.hash).replace('testnet', 'public'))
  await expect(check).toBeDisabled()
  await input.fill(link(part.hash))
  await expect(page.getByTestId('reference-local')).toContainText('Installment · 25 XLM')
  expect(requests).toEqual([])
  await check.click()
  const result = page.getByTestId('reference-result')
  await expect(result).toContainText('already in the checked rows')
  await expect(result).toContainText('Amount or currency')
  expect(requests).toEqual(['getNetwork', 'getTransaction'])
  await input.fill(approval.hash)
  await expect(result).toHaveCount(0)
  await check.click()
  await expect(result).toContainText('No funds moved')
  await expect(result).toContainText('Printed payment status')
  await input.fill(link(direct.hash))
  await check.click()
  await expect(result).toContainText('Direct transfer outside')
  await expect(result.getByRole('link')).toHaveCount(0)
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Clear images' }).click()
  await expect(result).toHaveCount(0)
  await expect(input).toHaveCount(0)
  expect(errors).toEqual([])
})
test('replacing a pending reference cancels the request and clears old results', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const starting = page.waitForRequest((r) => r.url() === rpc)
  await page.route(rpc + '**', async (route) => {
    await gate
    await route
      .fulfill({ json: { jsonrpc: '2.0', id: 1, result: { passphrase: bundle.network } } })
      .catch(() => {})
  })
  await open(page)
  const input = page.getByLabel('Testnet transaction link or full hash')
  await input.fill(purchase.hash)
  await page.getByRole('button', { name: 'Check transaction on Testnet' }).click()
  await starting
  await page.getByRole('button', { name: 'Cancel lookup' }).click()
  await input.fill(approval.hash)
  release()
  await expect(page.getByTestId('reference-local')).toContainText('Approval')
  await page.getByText('Check a transaction link', { exact: true }).click()
  await expect(input).toHaveValue('')
  await expect(page.getByTestId('reference-result')).toHaveCount(0)
})
if (process.env.LENS_LIVE)
  test('actual Testnet transaction link independently identifies a purchase', async ({ page }) => {
    await page.goto('#/verify')
    await page.getByLabel('Public reference').fill(link(purchase.hash))
    await page.getByRole('button', { name: 'Check on Testnet' }).click()
    await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'], { timeout: 60000 })
  })
