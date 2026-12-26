import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

test.use({ isMobile: true, hasTouch: true, viewport: { width: 375, height: 800 } })

test('device self-check reports only five local outcomes, rotation and a JSON round trip', async ({
  page,
  baseURL,
}) => {
  const requests: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' || (!r.url().startsWith(baseURL!) && !r.url().startsWith('blob:')))
      requests.push(r.method())
  })
  await page.goto('#/device')
  const start = page.getByRole('button', { name: 'Start device check' })
  await start.tap()
  const panel = page.getByTestId('device-panel')
  const result = (label: string) => panel.locator('dl > div').filter({ hasText: label }).locator('dd')
  await expect(result('Portrait')).toHaveText('Passed')
  await expect(result('Sample OCR')).toHaveText('Passed', { timeout: 50000 })
  await panel.getByText('Tap or activate').tap()
  await expect(result('Input method')).toHaveText('Touch')
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(result('Landscape')).toHaveText('Passed')
  const file = panel.locator('input[type=file]')
  await file.setInputFiles({
    name: 'unrelated.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{}'),
  })
  await expect(result('File round trip')).toHaveText('Review')
  async function save(label: string, name: string) {
    const download = page.waitForEvent('download')
    await panel.getByText(label).tap()
    const record = await download
    expect(record.suggestedFilename()).toBe(name)
    return await record.path()
  }
  await file.setInputFiles(await save('Save test file', 'mirage-check.json'))
  await expect(result('File round trip')).toHaveText('Passed')
  const report = JSON.parse(readFileSync(await save('Save device report', 'mirage-device.json'), 'utf8'))
  expect(report).toEqual({
    schema: 'mirage-device-v1',
    portrait: 'Passed',
    landscape: 'Passed',
    ocr: 'Passed',
    file: 'Passed',
    input: 'Touch',
  })
  await panel.getByText('Clear and restart').tap()
  await expect(start).toBeVisible()
  expect(requests).toEqual([])
})

test('mixed refund compares only matching payouts and never submits the report', async ({ page }) => {
  await page.goto('#/scan')
  const summary = page.getByText('Compare an anchor refund report', { exact: false })
  await summary.tap()
  const box = page.locator('.provider')
  const result = page.getByTestId('anchor-result')
  const input = box.locator('textarea')
  const confirm = box.getByRole('checkbox')
  const compare = box.getByRole('button', { name: 'Compare references' })
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.method()))
  await box.getByText('Try a mixed refund').tap()
  await expect(result).toContainText('Review unmatched payments')
  await expect(result.locator('dd')).toHaveText(['40 XLM', '0.5 XLM', '25 XLM', '15 XLM'])
  await expect(result).toContainText('External')
  const data = JSON.parse(await input.inputValue())
  await input.fill(JSON.stringify({ ...data, amount_fee: '0' }))
  await expect(result).toHaveCount(0)
  await expect(compare).toBeDisabled()
  await confirm.check()
  await compare.tap()
  await expect(result).toContainText('Totals disagree')
  await input.fill(
    JSON.stringify({ amount_fee: '0', amount_refunded: '25', payments: [data.payments[0]] }),
  )
  await expect(confirm).not.toBeChecked()
  await confirm.check()
  await compare.tap()
  await expect(result).toContainText('All references agree')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true)
  await input.fill('{"ignored":"private-example"}')
  await confirm.check()
  await compare.tap()
  await expect(box.getByRole('alert')).toContainText('Could not read')
  await expect(result).toHaveCount(0)
  await summary.tap()
  await expect(input).toHaveValue('')
  await summary.tap()
  await expect(compare).toBeDisabled()
  expect(requests).toEqual([])
})
