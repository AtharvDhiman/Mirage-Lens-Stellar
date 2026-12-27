import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const batch = JSON.parse(
  readFileSync('evidence/settlement/batch.json', 'utf8'),
) as typeof import('../evidence/settlement/batch.json')
const csv = readFileSync('evidence/settlement/sdp-payments.csv', 'utf8')
const endpoint = 'https://horizon-testnet.stellar.org'
const transaction = '/transactions/' + batch.transaction.hash

test.use({ viewport: { width: 320, height: 680 }, hasTouch: true })

async function openPilot(page: Page, unavailable = false) {
  const visits: string[] = []
  const unexpected: string[] = []
  await page.route('**/*', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin !== endpoint) {
      if (
        req.method() !== 'GET' ||
        req.postData() ||
        url.toString().includes('pilot-canary') ||
        (!req.isNavigationRequest() && url.origin !== new URL(page.url()).origin)
      ) {
        unexpected.push(req.method() + ' ' + url.origin)
        return route.abort()
      }
      return route.continue()
    }
    visits.push(req.method() + ' ' + url.pathname + url.search)
    if (req.postData()) return route.abort()
    const json =
      url.pathname === '/'
        ? { network_passphrase: 'Test SDF Network ; September 2015' }
        : unavailable
          ? null
          : url.pathname === transaction
            ? batch.transaction
            : url.pathname === transaction + '/operations'
              ? { _embedded: { records: batch.operations } }
              : null
    await route.fulfill({
      status: json ? 200 : 404,
      json,
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })
  await page.goto('#/pilot')
  await expect(page.locator('#pilot-proof')).toBeVisible()
  expect(visits).toEqual([])
  return { visits, unexpected }
}
const record = (page: Page, n: number) =>
  page.locator('.ticket-list button').filter({ has: page.getByText('Record ' + n, { exact: true }) })
const totals = (page: Page) => page.locator('.batch-summary strong')

test('the pilot holds competing claims and detects operation reuse across equal transfers', async ({
  page,
}) => {
  const { visits, unexpected } = await openPilot(page)
  await expect(totals(page)).toHaveText(['9', '3', '6', '0'])
  for (const n of [6, 8]) {
    await record(page, n).tap()
    await expect(page.locator('#pilot-proof')).toBeFocused()
    await expect(page.locator('#pilot-proof h2')).toHaveText('Too few payments')
    await expect(page.locator('#pilot-proof .pilot-op')).toHaveCount(1)
    await expect(page.locator('#pilot-proof input')).toHaveCount(0)
  }
  await expect(record(page, 9)).toContainText('No candidate')
  await expect(record(page, 10)).toContainText('Not successful')
  await record(page, 2).tap()
  await expect(page.locator('#pilot-proof .pilot-op')).toHaveCount(2)
  const firstReference = page.getByLabel('Operation ID for record 2')
  await firstReference.fill(batch.operations[0].id)
  await expect(record(page, 2)).toContainText('Reference agrees')
  await expect(firstReference).toBeFocused()
  await expect(record(page, 5)).toContainText('Several candidates')
  await record(page, 5).tap()
  const reference = page.getByLabel('Operation ID for record 5')
  await reference.fill('op_' + batch.operations[0].id)
  for (const n of [2, 5]) await expect(record(page, n)).toContainText('Reference reused')
  await reference.fill(batch.operations[3].id)
  await expect(totals(page)).toHaveText(['9', '3', '4', '2'])
  await expect(reference).toBeFocused()
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  expect(visits).toEqual([])
  expect(unexpected).toEqual([])
})

test('a local Payments import discards contact columns and sends one public hash only on request', async ({
  page,
}) => {
  const { visits, unexpected } = await openPilot(page)
  await page.getByText('Use your export').tap()
  const sender = page.getByLabel('Expected distribution account')
  const canary = 'pilot-canary'
  const input = csv.replace('Test wallet,,,,,', 'Test wallet,,1234567890,pilot-canary@example.invalid,,')
  expect(input).toContain(canary)
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'sample.csv', mimeType: 'text/csv', buffer: Buffer.from(input) })
  const check = page.getByRole('button', { name: 'Check on Testnet' })
  await expect(check).toBeDisabled()
  await sender.fill(batch.operations[0].from)
  await expect(check).toBeEnabled()
  expect(visits).toEqual([])
  await check.tap()
  await expect(page.locator('.batch-control')).toContainText('Horizon Testnet')
  await expect(totals(page)).toHaveText(['9', '3', '6', '0'])
  await expect(page.locator('body')).not.toContainText(canary)
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByText('Masked CSV').tap()])
  const masked = await readFile(await file.path(), 'utf8')
  expect(masked).toContain('Horizon Testnet,6,SUCCESS,2,1,Too few payments,')
  expect(masked).not.toMatch(/demo-|pilot-canary|1234567890|G[A-Z2-7]{55}|[0-9a-f]{64}|277254741845/)
  expect(visits).toEqual(['GET /', 'GET ' + transaction, 'GET ' + transaction + '/operations?limit=100'])
  expect(unexpected).toEqual([])
  await page.getByText('Clear export').tap()
  await expect(sender).toHaveValue('')
  await expect(page.getByText('Review locally')).toBeDisabled()
  await expect(page.locator('#pilot-proof')).toHaveCount(0)
})
test('missing Horizon evidence replaces archived candidates and never suggests another payment', async ({
  page,
}) => {
  const { unexpected } = await openPilot(page, true)
  await page.getByRole('button', { name: 'Check on Testnet' }).tap()
  await expect(page.getByRole('alert')).toContainText('Missing transaction evidence')
  await expect(totals(page)).toHaveText(['9', '0', '9', '0'])
  await expect(record(page, 2)).toContainText('No evidence')
  await expect(record(page, 10)).toContainText('Not successful')
  await expect(page.locator('#pilot-proof input')).toHaveCount(0)
  expect(unexpected).toEqual([])
})

test('feedback saves a coded response and keeps public copy separate and opt-in', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          document.body.dataset.copied = text
        },
      },
    })
  })
  const { visits, unexpected } = await openPilot(page)
  await page.getByText('Give feedback').tap()
  await expect(page.locator('#feedback')).toBeFocused()
  const box = page.locator('.pilot-feedback')
  const save = box.getByText('Save private JSON'),
    opt = box.getByRole('checkbox')
  const copy = box.getByText('Copy public text')
  await expect(save).toBeDisabled()
  await expect(opt).not.toBeChecked()
  const choices = {
    context: 'practice',
    role: 'merchant',
    workflow: 'manual',
    outcome: 'technical',
    friction: 'mapping',
    pilot: 'approval',
    repeat: 'no',
  }
  for (const [i, value] of Object.values(choices).entries())
    await box.getByRole('combobox').nth(i).selectOption(value)
  const [file] = await Promise.all([page.waitForEvent('download'), save.tap()])
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual({
    schema: 'mirage-pilot-v1',
    ...choices,
  })
  await expect(copy).toHaveCount(0)
  await opt.check()
  await expect(page.locator('body')).not.toHaveAttribute('data-copied')
  await copy.tap()
  await expect(page.locator('body')).toHaveAttribute('data-copied', /Technical problem/)
  await expect(page.locator('body')).not.toHaveAttribute('data-copied', /mirage-pilot|@|[0-9]/)
  await box.getByRole('combobox').first().selectOption('first')
  await expect(opt).not.toBeChecked()
  await box.getByText('Clear answers').tap()
  await expect(save).toBeDisabled()
  expect(visits).toEqual([])
  expect(unexpected).toEqual([])
})
test('a sponsored transfer targets the exact muxed ID and cannot substitute a base account', async ({
  page,
}) => {
  const { visits } = await openPilot(page)
  await page.getByText('Try a pooled account with a fee sponsor').tap()
  await expect(page.locator('h3').filter({ hasText: 'One pooled account' })).toBeVisible()
  await expect(totals(page)).toHaveText(['4', '3', '1', '0'])
  await expect(record(page, 2)).toContainText('Routing ID 41')
  await expect(record(page, 3)).toContainText('Routing ID 42')
  await expect(record(page, 5)).toContainText('No candidate')
  await record(page, 4).tap()
  await page.locator('#pilot-proof input').fill('27727982445473793')
  await expect(record(page, 4)).toContainText('Reference differs')
  await page.locator('#pilot-proof input').fill('27727982445473795')
  await expect(record(page, 4)).toContainText('Reference agrees')
  await page.getByText('Compare the nine-record batch').tap()
  await expect(totals(page)).toHaveText(['9', '3', '6', '0'])
  expect(visits).toEqual([])
})
