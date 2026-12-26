import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
const fixture = JSON.parse(
  readFileSync('evidence/settlement/batch.json', 'utf8'),
) as typeof import('../evidence/settlement/batch.json')

const host = 'https://horizon-testnet.stellar.org'
const demo = {
  tickets: readFileSync('evidence/settlement/tickets.csv', 'utf8'),
  payouts: readFileSync('evidence/settlement/payouts.csv', 'utf8'),
}

async function routes(page: Page) {
  const paths: string[] = []
  await page.route(host + '/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname
    paths.push(path + url.search)
    if (req.method() !== 'GET' || req.postData()) return route.abort()
    const op = fixture.operations.find((o) => path === '/operations/' + o.id)
    const json =
      path === '/'
        ? { network_passphrase: 'Test SDF Network ; September 2015' }
        : op
          ? { ...op, transaction: fixture.transaction }
          : path === '/transactions/' + fixture.transaction.hash
            ? fixture.transaction
            : path === '/transactions/' + fixture.transaction.hash + '/operations'
              ? { _embedded: { records: fixture.operations } }
              : null
    await route.fulfill({
      status: json ? 200 : 404,
      json,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })
  return paths
}

test('merchant compares six exact operation slots and exports only line numbers', async ({ page }) => {
  const visits = await routes(page)
  await page.goto('#/merchant')
  await page.getByRole('link', { name: /Check a payout CSV/ }).click()
  await expect(page.locator('.batch-summary')).toContainText('6 / 6')
  await page.getByText('Why one hash can hide six payments').click()
  await expect(page.getByRole('status')).toContainText('5 distinct groups')
  await page.getByRole('button', { name: /Operation ID/ }).click()
  await expect(page.getByRole('status')).toContainText('6 distinct groups')
  expect(visits).toEqual([])
  await page.getByRole('button', { name: 'Find operations' }).click()
  await expect(page.getByRole('heading', { name: 'Horizon Testnet' })).toBeVisible()
  await expect(page.locator('.batch-candidates details')).toHaveCount(6)
  await page.getByText('Why one hash can hide six payments').click()
  await page.getByRole('button', { name: 'Exceptions only' }).click()
  await expect(page.locator('.ticket-list button')).toHaveCount(4)
  await page.getByRole('button', { name: /R-105/ }).click()
  await expect(page.locator('#ticket-evidence')).toContainText('Wrong recipient')
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Masked results' }).click(),
  ])
  const csv = await readFile(await file.path(), 'utf8')
  expect(csv).toContain('Testnet replay,3,Asset-1,7,0,unknown,Shared operation')
  expect(csv).not.toMatch(/R-10|G[A-Z2-7]{55}|277254741845|[a-f0-9]{64}/)
})

test('a narrow screen can import two files locally and recheck only operation IDs', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 670 })
  const requests = await routes(page)
  await page.goto('#/settlement/import')
  const submit = page.getByRole('button', { name: 'Check live payments' })
  await expect(submit).toBeDisabled()
  for (const [n, text] of [demo.tickets, demo.payouts].entries()) {
    await page
      .locator('input[type=file]')
      .nth(n)
      .setInputFiles({ name: 'example.csv', mimeType: 'text/csv', buffer: Buffer.from(text) })
  }
  await expect(submit).toBeEnabled()
  expect(requests).toEqual([])
  await submit.click()
  await expect(page.locator('.batch-control')).toContainText('Horizon Testnet')
  await expect(page.locator('.batch-summary')).toContainText('6 / 6')
  expect(requests.sort()).toEqual(
    ['/', ...fixture.operations.map((o) => '/operations/' + o.id + '?join=transactions')].sort(),
  )
  for (const width of [320, 390, 680, 1024]) {
    await page.setViewportSize({ width, height: 640 })
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await page.locator('#table-0').fill('broken')
  await expect(submit).toBeDisabled()
  await expect(page.getByText('Masked results')).toHaveCount(0)
  await page.getByText('Clear files').click()
  await expect(page.locator('#table-1')).toHaveValue('')
})

test('cancelling a merchant lookup cannot surface an older decision', async ({ page }) => {
  await page.route(host + '/**', (route) => route.fulfill({ status: 429, body: '' }))
  await page.goto('#/settlement/import')
  await page.getByText('Fill with sample').click()
  await page.getByText('Check live payments').click()
  await expect(page.getByRole('alert')).toContainText('interrupted')
  await page.unrouteAll({ behavior: 'wait' })
  let done!: () => void
  const wait = new Promise<void>((resolve) => {
    done = resolve
  })
  await page.route(host + '/**', async (route) => {
    await wait
    await route.abort().catch(() => {})
  })
  await page.getByText('Check live payments').click()
  await page.getByRole('button', { name: 'Cancel check' }).click()
  done()
  await expect(page.locator('.batch-control')).toContainText('Local preview')
  await expect(page.locator('.batch-summary')).toHaveCount(0)
})
