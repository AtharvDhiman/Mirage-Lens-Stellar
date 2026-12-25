import { expect, test, type Page } from '@playwright/test'

const portrait = { width: 320, height: 640 }
const landscape = { width: 640, height: 320 }

test.use({ viewport: portrait, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })

async function pageFits(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(page.viewportSize()!.width)
}

async function checkTargets(page: Page) {
  const undersized = await page
    .locator(
      '.bar a:visible, main a:visible, main button:visible, main summary:visible, main select:visible, main label:has(input[type=checkbox]):visible, .foot a:visible',
    )
    .evaluateAll((nodes) =>
      nodes.flatMap((node) => {
        const { width, height } = node.getBoundingClientRect()
        return width < 44 || height < 44
          ? [node.getAttribute('aria-label') ?? node.textContent?.trim().slice(0, 45)]
          : []
      }),
    )
  expect(undersized).toEqual([])
}

test('touch review keeps the selected exclusion and order in view across rotation', async ({ page }) => {
  await page.goto('#/demo/partial')
  await page.getByRole('button', { name: /15 XLM still outstanding/ }).tap()
  await expect(page.locator('#review')).toBeFocused()
  await pageFits(page)
  await checkTargets(page)
  await page.getByRole('button', { name: 'Evidence timeline' }).tap()
  await expect(page.locator('#evidence')).toBeFocused()
  const exclusion = page.getByRole('button', { name: /Transfer to another wallet/ })
  await exclusion.tap()
  const detail = page.locator('#detail')
  await expect(detail).toBeFocused()
  await expect(detail).toBeInViewport()
  await expect(detail).toContainText('Wrong wallet')
  await page.setViewportSize(landscape)
  await expect(exclusion).toHaveAttribute('aria-pressed', 'true')
  await expect(detail).toContainText('Wrong wallet')
  await detail.getByText('Full transaction details').tap()
  await expect(detail.locator('code').first()).toHaveText(/^[a-f0-9]{64}$/i)
  await pageFits(page)
  await checkTargets(page)
  await page.setViewportSize(portrait)
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  await page.getByRole('button', { name: 'Dispute pack' }).tap()
  await expect(page.locator('#report')).toBeFocused()
  await expect(page.locator('#report')).toBeInViewport()
})

test('receipt enlargement pans within the viewer and keeps Close available', async ({ page }) => {
  await page.goto('#/demo/partial')
  await page.getByRole('button', { name: 'Enlarge' }).tap()
  const dialog = page.getByRole('dialog', { name: 'Example receipt' })
  const image = dialog.getByRole('region', { name: /Receipt image/ })
  const close = dialog.getByRole('button', { name: 'Close', exact: true })
  await expect(dialog).toBeVisible()
  await image.locator('img').evaluate((el) => (el as HTMLImageElement).decode())
  expect(await image.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
  for (const viewport of [portrait, landscape]) {
    await page.setViewportSize(viewport)
    await image.evaluate((el) => el.scrollTo(el.scrollWidth, el.scrollHeight))
    await expect.poll(() => image.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
    await expect(close).toBeInViewport({ ratio: 1 })
    await expect(dialog).toBeInViewport({ ratio: 0.99 })
    await pageFits(page)
  }
  await close.tap()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
})

test('a 24px minimum text size reflows navigation, currency labels and receipt lookup', async ({
  page,
}) => {
  for (const [route, title] of [
    ['demo/usdc', 'Mirage Lens'],
    ['verify', 'Check my refund'],
    ['merchant', 'Merchant refunds'],
    ['study', 'Try a refund review'],
  ]) {
    await page.goto('#/' + route)
    await expect(page.locator('main h1').first()).toHaveText(title)
    await page.evaluate(() => {
      // Simulate enlarged text while preserving the existing size of larger headings.
      const nodes = [...document.querySelectorAll<HTMLElement>('body *')].filter(
        (node) => node instanceof HTMLElement,
      )
      const sizes = nodes.map((node) => parseFloat(getComputedStyle(node).fontSize))
      nodes.forEach((node, i) => {
        if (sizes[i] > 0 && sizes[i] < 24) node.style.fontSize = '24px'
      })
    })
    await pageFits(page)
    await checkTargets(page)
    if (route === 'demo/usdc') {
      const units = page.locator('#review .amount span:last-child')
      await expect(units).toHaveText(['USDC', 'USDC', 'USDC'])
      expect(
        await units.evaluateAll((nodes) =>
          nodes.every((node) => {
            const range = document.createRange()
            range.selectNodeContents(node)
            return (
              range.getClientRects().length === 1 && node.getBoundingClientRect().right <= innerWidth
            )
          }),
        ),
      ).toBe(true)
    }
    if (route === 'verify') {
      await page.getByText('Confirm the recipient against my purchase receipt').tap()
      await expect(page.getByLabel('Expected customer')).toBeVisible()
      await pageFits(page)
      await checkTargets(page)
    }
  }
})

test('a correction stays legible while inspecting a full receipt across rotation', async ({ page }) => {
  await page.goto('#/scan')
  await page.getByRole('button', { name: 'Try sample receipt' }).tap()
  await expect(page.getByTestId('scan-comparison')).toContainText('15 XLM above', { timeout: 60000 })
  await page.getByText('Inspect full source', { exact: true }).tap()
  await page.getByText('Correct this line', { exact: true }).tap()
  const claim = page.getByLabel('Claim amount')
  await claim.fill('12345.1234567')
  await page.getByRole('button', { name: 'Apply correction' }).tap()
  const amount = page.locator('.scan dd').first()
  await expect(amount).toHaveText('12345.1234567 XLM')
  for (const size of ['default', '24px']) {
    if (size === '24px') {
      await page.locator('.scan dl :is(dd, dt)').evaluateAll((nodes) => {
        for (const node of nodes) (node as HTMLElement).style.fontSize = '24px'
      })
    }
    await pageFits(page)
    expect(
      await amount.evaluate((node) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return range.getClientRects().length
      }),
    ).toBe(1)
  }

  const full = page.getByRole('region', { name: 'Original receipt at source resolution' })
  for (const viewport of [landscape, { width: 926, height: 428 }]) {
    await page.setViewportSize(viewport)
    await pageFits(page)
    for (const pane of [full, page.locator('.scan pre')])
      await expect
        .poll(() => pane.evaluate((node) => node.getBoundingClientRect().height))
        .toBeLessThanOrEqual(Math.ceil(viewport.height * 0.6))
    await full.evaluate((node) => node.scrollTo(node.scrollWidth, node.scrollHeight))
    await expect
      .poll(() => full.evaluate((node) => node.scrollLeft > 0 && node.scrollTop > 0))
      .toBe(true)
    await expect(claim).toHaveCSS('font-size', '16px')
    await expect(page.getByLabel('Source line')).toHaveCSS('font-size', '16px')
    await expect(amount).toHaveText('12345.1234567 XLM')
    await expect(page.locator('.scan dd').last()).toHaveText('25 XLM')
  }
  await page.getByRole('button', { name: 'Undo edits' }).tap()
  await expect(page.getByTestId('scan-comparison')).toContainText('15 XLM above')
})
