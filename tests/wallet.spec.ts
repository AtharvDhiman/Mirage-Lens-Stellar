import { readFile } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'
import { Keypair, Networks } from '@stellar/stellar-sdk'

// The published Varial SDK is left in place. Only its extension message peer is a test double.
async function mockExtension(page: Page, result: 'cancel' | 'network' | 'connected') {
  const account = Keypair.random().publicKey()
  await page.addInitScript(
    ({ account, passphrase, cancel }) => {
      window.addEventListener('message', (event) => {
        const msg = event.data
        if (event.source !== window || msg?.source !== 'FREIGHTER_EXTERNAL_MSG_REQUEST') return
        if (msg.type === 'SUBMIT_TRANSACTION') throw Error('An unexpected signature was requested')
        window.postMessage(
          {
            source: 'FREIGHTER_EXTERNAL_MSG_RESPONSE',
            messagedId: msg.messageId,
            isConnected: true,
            publicKey: cancel ? '' : account,
            networkDetails: { network: 'TESTNET', networkPassphrase: passphrase },
          },
          location.origin,
        )
      })
    },
    {
      account,
      passphrase: result === 'network' ? Networks.PUBLIC : Networks.TESTNET,
      cancel: result === 'cancel',
    },
  )
  await page.route('https://soroban-testnet.stellar.org/**', async (route) => {
    const { id, method } = route.request().postDataJSON()
    if (method === 'sendTransaction') throw Error('Unexpected sendTransaction')
    await route.fulfill({
      json: {
        id,
        jsonrpc: '2.0',
        ...(method === 'getNetwork'
          ? { result: { passphrase: Networks.TESTNET, protocolVersion: '30' } }
          : { error: { code: -1, message: 'No test ledger' } }),
      },
    })
  })
}

test('merchant filters the queue, downloads masked rows and inspects each asset', async ({ page }) => {
  await page.route('https://soroban-testnet.stellar.org/**', (route) => route.abort())
  await page.goto('#/merchant')
  const desk = page.locator('.desk')
  const queue = desk.getByRole('region', { name: 'Refund queue' })
  await expect(queue).toContainText('Archived examples · 4 orders · 2 merchants')
  await expect(queue.getByRole('cell')).toHaveText(['180', '165', '15', '2', '2', '0'])
  await queue.getByRole('button', { name: '1 unpaid · View' }).click()
  await expect(desk.locator('.dw-row')).toHaveCount(1)
  await expect(queue.getByRole('cell')).toHaveText(['40', '25', '15'])
  const download = page.waitForEvent('download')
  await queue.getByRole('button', { name: 'Masked CSV' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('refund-examples-masked.csv')
  const csv = await readFile(await file.path(), 'utf8')
  expect(csv.trim().split('\r\n')).toHaveLength(2)
  expect(csv).toContain(',Partial,XLM,100,40,25,15,1')
  expect(csv).not.toMatch(/USDC|[a-f0-9]{64}|G[A-Z2-7]{55}/)
  await queue.getByRole('button', { name: 'Show all' }).click()
  await desk.locator('.dw-row').filter({ hasText: '3 USDC' }).click()
  await expect(desk.getByRole('heading', { name: '0 USDC remaining' })).toBeVisible()
  await desk.locator('.dw-row').filter({ hasText: 'Varial' }).click()
  await expect(desk.getByRole('heading', { name: '0 XLM remaining' })).toBeVisible()
  await expect(desk.locator('.dw-order')).toContainText('Installments · 2')
})

test('merchant inspects archived XLM orders, invalid IDs and a 360px screen without wallet prompts', async ({
  page,
}) => {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  await page.setViewportSize({ width: 360, height: 790 })
  await page.goto('#/merchant')
  const desk = page.locator('.desk')
  await expect(desk.getByRole('heading', { name: '15 XLM remaining' })).toBeVisible()
  const filter = desk.getByLabel('Filter orders by status')
  await filter.selectOption({ label: 'Settled' })
  await expect(filter).toHaveValue('Refunded')
  const rows = desk.locator('.dw-row')
  await expect(rows).toHaveCount(3)
  await expect(rows.filter({ hasText: '3 USDC' })).toContainText('Approval paid')
  await expect(rows.filter({ hasText: '100 XLM' }).filter({ hasText: 'Replay' })).toContainText(
    'Approval paid',
  )
  await expect(rows.filter({ hasText: 'Varial' })).toContainText('Fully refunded')
  await expect(desk.getByRole('heading', { name: '0 XLM remaining' })).toBeVisible()
  await expect(desk.getByText('Installments · 2')).toBeVisible()
  const download = page.waitForEvent('download')
  await desk.getByRole('button', { name: 'Masked CSV' }).click()
  const csv = await readFile(await (await download).path(), 'utf8')
  expect(csv).toContain(',Refunded,XLM,100,40,40,0,2')
  expect(csv).toContain(',Refunded,USDC,3,2,2,0,2')
  expect(csv).toContain(',Refunded,XLM,100,100,100,0,2')
  await desk.getByLabel('Load order by ID').fill('invalid')
  await desk.getByRole('button', { name: 'Load order', exact: true }).click()
  await expect(desk.getByRole('alert')).toContainText('64-character')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.reload()
  await expect(desk.getByText('15 XLM remaining')).toBeVisible()
  expect(issues).toEqual([])
})

for (const [result, notice] of [
  ['cancel', 'Connection cancelled'],
  ['network', 'Wrong network'],
] as const) {
  test('Varial peer double · ' + result, async ({ page }) => {
    await mockExtension(page, result)
    await page.goto('#/customer')
    const desk = page.locator('.desk')
    await desk
      .getByRole('combobox', { name: 'Asset', exact: true })
      .selectOption({ label: 'USDC · Circle' })
    await expect(desk.getByText('Circle Testnet issuer')).toBeVisible()
    await desk.getByRole('button', { name: 'Connect Varial' }).click()
    await expect(desk.getByRole('alert')).toContainText(notice)
  })
}

test('merchant rejects the wrong connected account', async ({ page }) => {
  await mockExtension(page, 'connected')
  await page.goto('#/merchant')
  const desk = page.locator('.desk')
  await desk.getByRole('button', { name: 'Connect Varial' }).click()
  await expect(desk.getByText('The connected account is not the original merchant.')).toBeVisible()
  await expect(desk.getByRole('button', { name: 'Review payout' })).toHaveCount(0)
})
