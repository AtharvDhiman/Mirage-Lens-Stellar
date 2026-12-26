import { test, expect } from '@playwright/test'
import { gzipSync } from 'node:zlib'

test('Verify defers heavy tools and a missing archive can be left safely', async ({ page }) => {
  const scripts: Promise<number>[] = []
  const unexpected: string[] = []
  let blocked = 0,
    measuring = true
  await page.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (
      request.method() !== 'GET' ||
      (!request.isNavigationRequest() && new URL(page.url()).origin !== url.origin)
    ) {
      unexpected.push(url.origin)
      await route.abort()
    } else if (url.pathname.includes('/usdcReplay-')) {
      blocked++
      await route.abort()
    } else await route.continue()
  })
  page.on('response', (r) => {
    if (measuring && r.request().resourceType() === 'script')
      scripts.push(r.body().then((bytes) => gzipSync(bytes).length))
  })
  await page.goto('#/verify')
  await expect(page.locator('.lookup')).toBeVisible()
  measuring = false
  expect(scripts.length).toBeGreaterThan(0)
  expect((await Promise.all(scripts)).reduce((s, n) => s + n, 0)).toBeLessThan(105 * 1024)
  await page.goto('#/demo/usdc')
  await expect(page.getByRole('alert')).toContainText('Reloading clears local work')
  expect(blocked).toBeGreaterThan(0)
  await page.goto('#/demo/partial')
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  expect(unexpected).toEqual([])
})
