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

test('merchant inspects both archived orders, invalid IDs and a 360px screen without wallet prompts', async ({
  page,
}) => {
  const issues: string[] = []
  page.on('pageerror', (error) => issues.push(error.message))
  await page.setViewportSize({ width: 360, height: 790 })
  await page.goto('#/merchant')
  const desk = page.locator('.desk')
  await expect(desk.getByRole('heading', { name: '15 XLM remaining' })).toBeVisible()
  await desk.getByLabel('Filter orders by status').selectOption({ label: 'Refunded' })
  await expect(desk.getByRole('heading', { name: '0 XLM remaining' })).toBeVisible()
  await expect(desk.getByText('Installments · 2')).toBeVisible()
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
