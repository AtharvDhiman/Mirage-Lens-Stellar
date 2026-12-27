import { test, expect } from '@playwright/test'

test.use({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 720 } })

test('a corrected figure and a repeated report leave one checked payout and send no requests', async ({
  page,
}) => {
  await page.goto('#/scan')
  const panel = page.locator('.revisions')
  const toggle = panel.locator('summary')
  const result = panel.getByTestId('revision-result')
  const earlier = panel.getByLabel('Earlier refunds object')
  const later = panel.getByLabel('Later refunds object')
  await expect(toggle).toBeVisible()
  await expect(page.locator('textarea')).toHaveCount(1)
  await toggle.tap()
  await expect(earlier).toBeVisible()
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.method()))
  await panel.getByRole('button', { name: 'Try a correction' }).tap()
  await expect(result).toContainText('Amount changed')
  await expect(result).toContainText('25 XLM returned')
  await expect(result.locator('td')).toHaveText(['20', '25', '0.5', '0.5', '0', '25', '20', '0'])
  const data = JSON.parse(await later.inputValue())
  await expect(result).not.toContainText(data.payments[0].id)
  await expect(result).toContainText('Reference agrees')
  await expect(result).toContainText('Amount differs')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true)
  await panel.getByRole('button', { name: 'Try a repeat' }).tap()
  await expect(result).toContainText('Repeated notification')
  await expect(result.locator('td')).toHaveText(['25', '25', '0.5', '0.5', '25', '25', '0', '0'])
  await expect(result.locator('li')).toHaveCount(0)

  const confirm = panel.getByRole('checkbox')
  const compare = panel.getByRole('button', { name: 'Compare versions' })
  await later.fill(JSON.stringify({ ...data, amount_fee: '0' }))
  await expect(result).toHaveCount(0)
  await expect(compare).toBeDisabled()
  await confirm.check()
  await compare.tap()
  await expect(panel.getByRole('alert')).toContainText('Later version · Totals disagree')
  await later.fill(
    JSON.stringify({ ...data, amount_fee: '0.6', payments: [{ ...data.payments[0], fee: '0.6' }] }),
  )
  await expect(confirm).not.toBeChecked()
  await expect(panel.getByRole('alert')).toHaveCount(0)
  await confirm.check()
  await compare.tap()
  await expect(result).toContainText('Fee changed')
  await expect(result.locator('td')).toHaveText(['25', '25', '0.5', '0.6', '25', '25', '0', '0'])
  await earlier.fill(
    JSON.stringify({
      amount_refunded: '50',
      amount_fee: '1',
      payments: [...data.payments, ...data.payments],
    }),
  )
  await expect(result).toHaveCount(0)
  await expect(confirm).not.toBeChecked()
  await confirm.check()
  await compare.tap()
  await expect(panel.getByRole('alert')).toContainText('Earlier version · Duplicate reference')
  await panel.getByRole('button', { name: 'Clear both versions' }).tap()
  await expect(earlier).toHaveValue('')
  await expect(later).toHaveValue('')
  await earlier.fill('local-only-example')
  await toggle.tap()
  await expect(panel.locator('textarea')).toHaveCount(0)
  await toggle.tap()
  await expect(earlier).toHaveValue('')
  await expect(later).toHaveValue('')
  await expect(compare).toBeDisabled()
  expect(requests).toEqual([])
})
