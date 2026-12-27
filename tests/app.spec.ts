import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
const archive: typeof import('../evidence/varial/archive.json') = JSON.parse(
  readFileSync('evidence/varial/archive.json', 'utf8'),
)
const config = JSON.parse(readFileSync('deployments/testnet.json', 'utf8'))
const live = !!process.env.LENS_LIVE
test('investigator separates refund lookup, payout review and the approval replay', async ({ page }) => {
  await page.goto('#/demo/partial')
  const refund = page.getByRole('link', { name: 'Check a refund', exact: true })
  await expect(refund).toBeInViewport()
  await refund.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('main h1')).toHaveText('Check my refund')
  await page.goBack()
  await page.getByRole('link', { name: 'Check payouts', exact: true }).click()
  await expect(page.locator('main h1')).toHaveText('Reconcile payout tickets')
  await page.goBack()
  await page.getByRole('link', { name: 'Approval only' }).click()
  await expect(page.locator('.toggle [aria-current="true"]')).toHaveText('Approval only')
  await expect(page.locator('.amount b')).toHaveText(['40', '0', '40'])
  await page.getByRole('link', { name: '2. First payout' }).click()
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  await expect(page.locator('.toggle [aria-current="true"]')).toHaveText('Completed case')
})

test('no-wallet walkthrough, exclusions, masked pack, deep links, import and reset', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))
  await page.goto('#/demo/partial')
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
  await expect(page.getByRole('heading', { name: 'Approved refund paid' })).toBeVisible()
  await expect(page.locator('.mobile-result strong')).toHaveText('Approved refund paid')
  await expect(page.locator('.verdict')).toContainText('Net purchase cost before fees · 60 XLM')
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
  await page.getByRole('link', { name: 'Check a refund' }).click()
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
test('only a full-price return gets the fully refunded verdict', async ({ page }) => {
  // Serve the recorded Varial order to the lookup UI without relying on live Testnet history.
  const { instance, state, transactions } = archive
  await page.route('https://soroban-testnet.stellar.org/**', async (route) => {
    const { id, method, params } = route.request().postDataJSON()
    let result: unknown
    switch (method) {
      case 'getNetwork':
        result = { passphrase: config.network }
        break
      case 'getLedgerEntries':
        result = {
          latestLedger: state.latestLedger,
          entries: [instance, ...state.entries].filter((entry) => params.keys.includes(entry.key)),
        }
        break
      case 'getEvents':
        result = {
          events: transactions
            .filter((tx) => tx.ledger === params.startLedger)
            .map(({ hash, ledger }) => ({ txHash: hash, ledger })),
        }
        break
      case 'getTransaction':
        result = transactions.find((tx) => tx.hash === params.hash)
        break
      default:
        throw Error('Unexpected lookup method ' + method)
    }
    await route.fulfill({ json: { jsonrpc: '2.0', id, result } })
  })
  await page.goto('#/verify')
  await page.getByRole('button', { name: 'Varial purchase' }).click()
  await expect(page.locator('.amount b')).toHaveText(['100', '100', '0'])
  await expect(page.getByRole('heading', { name: 'Fully refunded' })).toBeVisible()
  await expect(page.locator('.mobile-result strong')).toHaveText('Fully refunded')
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
  for (const width of [360, 390, 768, 860, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of [
      'demo/partial',
      'demo/complete',
      'demo/usdc',
      'verify',
      'merchant',
      'customer',
      'scan',
    ]) {
      await page.goto('#/' + route)
      await page.locator('main h1').first().waitFor()
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(150)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width + ' ' + route,
      ).toBeLessThanOrEqual(width)
      if (route === 'demo/usdc') {
        const units = page.locator('#review .amount span:last-child')
        await expect(units).toHaveText(['USDC', 'USDC', 'USDC'])
        expect(
          await units.evaluateAll((nodes) =>
            nodes.every((el) => {
              const range = document.createRange()
              range.selectNodeContents(el)
              return range.getClientRects().length === 1
            }),
          ),
        ).toBe(true)
      }
    }
  }
})
test('investigator layout, keyboard zoom, receipt download and mobile result shortcut', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1440, height: 1024 })
  await page.goto('#/demo')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mirage Lens')
  await expect(page.locator('nav [aria-current]')).toHaveText('Lens')
  await expect(page.locator('.optics')).toBeVisible()
  const source = page.locator('.source')
  const verdict = page.locator('#review')
  const left = await source.boundingBox()
  const right = await verdict.boundingBox()
  expect(left!.x + left!.width).toBeLessThanOrEqual(right!.x + 1)
  const open = page.getByRole('button', { name: 'Enlarge' })
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(open).toBeFocused()
  const image = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Save image' }).click()
  expect(readFileSync(await (await image).path()).equals(readFileSync('public/receipt.png'))).toBe(true)
  await page.setViewportSize({ width: 390, height: 844 })
  const mobile = page.getByRole('button', { name: /Testnet replay.*15 XLM/ })
  await mobile.click()
  await expect(verdict).toBeFocused()
  await expect(verdict).toBeInViewport()
  await page.getByRole('button', { name: 'Inspect evidence' }).click()
  await expect(page.locator('#detail')).toBeFocused()
  await page.getByRole('button', { name: 'Dispute pack' }).click()
  await expect(page.locator('#report')).toBeFocused()
  await page.getByRole('link', { name: /Customer/ }).click()
  await expect(page.locator('main h1')).toHaveText('Create a Testnet order')
  await page.getByRole('link', { name: 'Merchant', exact: true }).click()
  await expect(page.locator('main h1')).toHaveText('Merchant refunds')
  await page.getByRole('link', { name: 'Verify on Testnet' }).click()
  await expect(page.locator('main h1')).toHaveText('Check my refund')
})
if (live)
  test('fresh RPC from public origin, both orders and hash lookup', async ({ page }) => {
    test.setTimeout(180000)
    await page.goto('#/demo/partial')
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
test('Circle USDC replay, masked report, import and issuer comparison work offline', async ({
  page,
}) => {
  const rpc: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('soroban-testnet')) rpc.push(r.url())
  })
  await page.goto('#/demo')
  await page.getByRole('link', { name: 'USDC', exact: true }).click()
  await expect(page.locator('.amount b')).toHaveText(['2', '2', '0'])
  await expect(page.locator('.verdict')).toContainText('3 USDC')
  await expect(page.getByRole('heading', { name: 'Approved refund paid' })).toBeVisible()
  await expect(page.locator('.verdict')).toContainText('Net purchase cost before fees · 1 USDC')
  await page.getByText('1. Approval').click()
  await expect(page.locator('.amount b')).toHaveText(['2', '0', '2'])
  await page.getByText('2. First payout').click()
  await expect(page.locator('.amount b')).toHaveText(['2', '1', '1'])
  await page.reload()
  await expect(page.getByRole('heading', { name: '1 USDC still outstanding' })).toBeVisible()
  await page.getByText('3. Final payout').click()
  await expect(page.getByRole('button', { name: /Refund installment/ })).toHaveCount(2)
  await page.getByText('Order, parties & asset details').click()
  await expect(page.locator('#parties')).toContainText(
    'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
  )
  await page.getByText('Full transaction details').click()
  await expect(page.locator('#detail')).toContainText('sender −1 USDC, recipient +1 USDC')
  const masked = page.waitForEvent('download')
  await page.getByText('Masked JSON').click()
  const content = readFileSync(await (await masked).path(), 'utf8')
  expect(content).not.toContain(config.usdc)
  expect(JSON.parse(content).returned).toBe('2 USDC')
  await page.getByText('Share full public proof').click()
  const proof = page.waitForEvent('download')
  await page.getByText('Export USDC replay').click()
  const bytes = readFileSync(await (await proof).path())
  await page.getByRole('link', { name: 'Check a refund' }).click()
  await page
    .locator('.import input')
    .setInputFiles({ name: 'record.json', mimeType: 'application/json', buffer: bytes })
  await expect(page.locator('.amount b')).toHaveText(['2', '2', '0'])
  await expect(page.locator('.verdict')).toContainText('3 USDC')
  expect(rpc).toEqual([])
})
if (live)
  test('verified Circle USDC and real Varial orders on the public network', async ({ page }) => {
    test.setTimeout(160000)
    await page.goto('#/verify')
    await page.getByRole('button', { name: 'Circle USDC' }).click()
    await expect(page.locator('.amount b')).toHaveText(['2', '2', '0'], { timeout: 65000 })
    await expect(page.locator('.verdict')).toContainText('2 USDC')
    await expect(page.getByRole('heading', { name: 'Approved refund paid' })).toBeVisible()
    await page.getByRole('button', { name: 'Varial purchase' }).click()
    await expect(page.locator('.amount b')).toHaveText(['100', '100', '0'], { timeout: 65000 })
    await expect(page.locator('.verdict')).toContainText('100 XLM')
    await expect(page.getByRole('heading', { name: 'Fully refunded' })).toBeVisible()
  })
