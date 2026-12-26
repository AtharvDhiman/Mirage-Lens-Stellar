import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
const pooled = JSON.parse(
  readFileSync('evidence/settlement/pooled.json', 'utf8'),
) as typeof import('../evidence/settlement/pooled.json')
test.use({ viewport: { width: 320, height: 750 }, hasTouch: true })

test('balanced totals expose both directions with exact IDs and a voluntary two-source check', async ({
  page,
}) => {
  const tx = pooled.transaction
  const calls: unknown[] = []
  let mismatch = false
  await page.route('https://horizon-testnet.stellar.org/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({
      json:
        path === '/'
          ? { network_passphrase: 'Test SDF Network ; September 2015' }
          : path.endsWith('/operations')
            ? { _embedded: { records: pooled.operations } }
            : tx,
    })
  })
  await page.route('https://soroban-testnet.stellar.org/**', (route) => {
    const body = route.request().postDataJSON()
    calls.push([body.method, body.params])
    return route.fulfill({
      json: {
        jsonrpc: '2.0',
        id: 1,
        result:
          body.method === 'getNetwork'
            ? { passphrase: 'Test SDF Network ; September 2015' }
            : {
                status: 'SUCCESS',
                txHash: tx.hash,
                ledger: tx.ledger,
                applicationOrder: mismatch ? 4 : 3,
                feeBump: true,
                createdAt: '1798303280',
                envelopeXdr: tx.envelope_xdr,
                resultXdr: tx.result_xdr,
              },
      },
    })
  })
  await page.goto('#/pilot/balance')
  const panel = page.getByLabel('Two-way payment check')
  await expect(panel.locator('dd')).toHaveText(['3 XLM', '3 XLM', '1 XLM', '1 XLM'])
  await expect(panel.locator('.coverage-gap').first()).toContainText('Routing ID 43')
  await expect(panel.locator('.coverage-gap').last()).toContainText('Routing ID 42')
  await panel.getByText('Inspect record 3').tap()
  await expect(page.locator('#pilot-proof')).toBeFocused()
  await expect(page.locator('#pilot-proof h2')).toHaveText('No candidate')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  const opt = page.getByRole('checkbox', { name: /Require RPC/ })
  await expect(opt).not.toBeChecked()
  const button = page.getByRole('button', { name: 'Check on Testnet' })
  await button.tap()
  await expect(page.locator('.batch-control')).toContainText('Horizon Testnet')
  expect(calls).toEqual([])
  await opt.check()
  await expect(panel).toHaveCount(0)
  await button.tap()
  await expect(page.locator('.batch-control')).toContainText('Horizon + RPC Testnet')
  expect(calls).toEqual([
    ['getNetwork', undefined],
    ['getTransaction', { hash: tx.hash }],
  ])
  await expect(panel.locator('dd')).toHaveText(['3 XLM', '3 XLM', '1 XLM', '1 XLM'])
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByText('Masked CSV', { exact: true }).tap(),
  ])
  const report = await readFile(await file.path(), 'utf8')
  expect(report).toContain('Horizon + RPC Testnet,3,SUCCESS,1,0,No candidate')
  expect(report).not.toMatch(/route-|[GM][A-Z2-7]{55}|[a-f0-9]{64}|Routing ID|XLM/)
  mismatch = true
  await button.tap()
  await expect(page.getByRole('alert')).toContainText('Results withheld')
  await expect(panel).toHaveCount(0)
  await expect(page.getByText('Masked CSV', { exact: true })).toHaveCount(0)
})
