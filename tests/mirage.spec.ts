import { test, expect } from '@playwright/test'

test('Mirage is the front door, and the replay and tools keep their own deep links', async ({
  page,
}) => {
  const errors: string[] = []
  const requests: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => requests.push(r.url()))
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('One refund.')
  await expect(page.locator('.orbit-first canvas.orbit-weave')).toBeVisible()
  await expect(
    page.locator('.orbit-first .celestials, .orbit-first .lumens, .orbit-first .prism'),
  ).toHaveCount(0)
  await expect(page.locator('.amount')).toHaveCount(0)
  expect(
    requests.filter(
      (u) => !u.startsWith(new URL(page.url()).origin + '/') || /ocr\/|xlmReplay-|usdcReplay-/.test(u),
    ),
  ).toEqual([])
  await page.getByRole('button', { name: 'Pause motion' }).click()
  await expect(page.getByRole('button', { name: 'Resume motion' })).toBeVisible()
  await page.getByRole('link', { name: 'Open app', exact: true }).click()
  await expect(page).toHaveURL(/#\/demo\/partial$/)
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  await expect(page.locator('.optics .laser').first()).toHaveCSS('animation-play-state', 'paused')
  await page.getByRole('button', { name: 'Resume motion' }).click()
  await expect(page.locator('.optics .laser').first()).toHaveCSS('animation-play-state', 'running')
  await page.getByRole('link', { name: 'Mirage Lens', exact: true }).click()
  await expect(page).toHaveURL(/#\/mirage$/)
  await page.locator('.orbit-first').getByRole('link', { name: 'Check a refund' }).click()
  await expect(page.locator('main h1')).toHaveText('Check my refund')
  await page.goBack()
  await page.locator('.orbit-bar').getByRole('link', { name: 'Scan receipt' }).click()
  await expect(page.locator('main h1')).toHaveText('Scan a receipt')
  expect(errors).toEqual([])
})

test('the story and tools share the same backdrop and primary action colors', async ({ page }) => {
  await page.goto('#/mirage')
  const colors = (surface: string, action: string) =>
    page.locator(surface).evaluate(
      (element, selector) => ({
        backdrop: getComputedStyle(element, '::before').backgroundImage,
        base: getComputedStyle(element).backgroundColor,
        text: getComputedStyle(element).color,
        button: getComputedStyle(element.querySelector(selector)!).backgroundColor,
      }),
      action,
    )
  await expect(page.locator('.orbit-first .orbit-cta')).toBeVisible()
  const palette = await colors('.mirage-story', '.orbit-first .orbit-cta')
  expect(palette.backdrop).toContain('radial-gradient')
  for (const [route, action] of [
    ['demo/partial', '.refund-link'],
    ['verify', '.lookup .primary'],
    ['customer', '.dw-top .dw-solid'],
    ['merchant', '.dw-top:has(.batch-link) .dw-solid'],
    ['scan', '.scan-drop button'],
    ['settlement', '.settlement .primary'],
    ['pilot', '.pilot .primary'],
    ['study', '.study .primary'],
    ['device', '.device .primary'],
  ]) {
    await page.goto('#/' + route)
    await expect(page.locator(action).first()).toBeVisible()
    await expect(page.locator('.workspace .orbit-grain')).toBeVisible()
    expect(await colors('.workspace', action), route).toEqual(palette)
  }
})

test('the mobile story works with touch, keyboard and reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('#/mirage')
  const chapters = page.getByRole('navigation', { name: 'Story chapters' })
  await expect(chapters).toBeVisible()
  await expect(page.getByRole('button', { name: 'Pause motion' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Scroll to explore' }).click()
  const layers = page.getByRole('slider', { name: 'Rotate refund layers' })
  await expect(layers).toBeInViewport()
  const original = await layers.getAttribute('aria-valuenow')
  await layers.press('ArrowLeft')
  await expect(layers).not.toHaveAttribute('aria-valuenow', original!)
  await page.getByRole('button', { name: 'Follow the transfers' }).click()
  await expect(chapters.locator('[aria-current]')).toHaveText('Transfers')
  await page.getByRole('button', { name: 'See what’s missing' }).click()
  await expect(chapters.locator('[aria-current]')).toHaveText('The gap')
  await expect(page.locator('.ml-tile')).toHaveCount(40)
  await expect(page.locator('.ml-lit')).toHaveCount(25)
  await page.getByRole('button', { name: 'Open menu' }).click()
  const menu = page.getByRole('dialog', { name: 'Mirage menu' })
  await expect(menu).toBeVisible()
  await menu.getByRole('button', { name: 'The receipt' }).click()
  await expect(menu).toBeHidden()
  await expect(page.locator('.orbit-first h1')).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await menu.getByRole('link', { name: 'Merchant', exact: true }).click()
  await expect(page.locator('main h1')).toHaveText('Merchant refunds')
  await expect(page.locator('.wallet-art .wa-hover').first()).toHaveCSS('animation-name', 'none')
  await expect(page.locator('.motion-switch')).toHaveCount(0)
})

test('motion controls follow tool changes without changing the selected refund', async ({ page }) => {
  await page.goto('#/verify')
  const beam = page.locator('.verify-art .va-beam').first()
  await expect(beam).toHaveCSS('animation-name', 'va-scan')
  await page.getByRole('button', { name: 'Pause motion' }).click()
  await expect(beam).toHaveCSS('animation-play-state', 'paused')
  const nav = page.getByRole('navigation', { name: 'Workspace' })
  await nav.getByRole('link', { name: /Customer/ }).click()
  await expect(page.locator('.wallet-art .wa-hover').first()).toHaveCSS('animation-play-state', 'paused')
  await nav.getByRole('link', { name: 'Merchant' }).click()
  const progress = page.getByRole('meter', { name: 'Paid share of approved refund' })
  await expect(progress).toHaveAttribute('aria-valuenow', '62.5')
  await page.getByRole('button', { name: 'Resume motion' }).click()
  await expect(page.locator('.wallet-art .wa-stream').first()).toHaveCSS(
    'animation-play-state',
    'running',
  )
  await expect(progress).toHaveAttribute('aria-valuenow', '62.5')
  await page.locator('.dw-row').filter({ hasText: '3 USDC' }).click()
  await expect(progress).toHaveAttribute('aria-valuenow', '100')
  await page.getByRole('link', { name: /Check a payout CSV/ }).click()
  await expect(page.locator('.payout-flow').first()).toHaveCSS('animation-name', 'payout-flow')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.payout-flow').first()).toHaveCSS('animation-name', 'none')
  await expect(page.locator('.motion-switch')).toHaveCount(0)
})

test('Mirage Lens branding fits compact headers and links back home', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 650 })
  await page.goto('#/mirage')
  const brand = page.getByRole('button', { name: 'Mirage home' })
  await expect(brand).toHaveText('Mirage Lens')
  await expect(brand).toBeInViewport()
  const mark = brand.locator('.brand-optics')
  await expect(mark.locator('.brand-lens')).toHaveCount(3)
  await expect(mark).toBeInViewport()
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', /mirage-tab\.svg$/)
  await page.getByRole('link', { name: 'Open app', exact: true }).click()
  const home = page.getByRole('link', { name: 'Mirage Lens', exact: true })
  await expect(home.locator('.brand-optics')).toBeInViewport()
  await expect(home.locator('.brand-lens')).toHaveCount(3)
  await home.click()
  await expect(brand).toBeInViewport()
  for (const width of [320, 375, 390, 412, 1280]) {
    await page.setViewportSize({ width, height: 720 })
    const right = await page
      .locator('.orbit-menu')
      .first()
      .evaluate((el) => el.getBoundingClientRect().right)
    expect(right).toBeLessThanOrEqual(width)
  }
})

test('lens motion pauses across routes and respects the system setting', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('#/mirage')
  const lens = page.locator('.brand-lens').first()
  const light = page.locator('.brand-glint').first()
  await expect(lens).toHaveCSS('animation-name', 'lens-focus')
  await expect(light).toHaveCSS('animation-name', 'lens-reflection')
  await page.getByRole('button', { name: 'Pause motion' }).click()
  for (const element of [lens, light]) await expect(element).toHaveCSS('animation-play-state', 'paused')
  await page.getByRole('link', { name: 'Open app', exact: true }).click()
  for (const element of [lens, light]) await expect(element).toHaveCSS('animation-play-state', 'paused')
  await page.getByRole('button', { name: 'Resume motion' }).click()
  for (const element of [lens, light]) await expect(element).toHaveCSS('animation-play-state', 'running')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const element of [lens, light]) await expect(element).toHaveCSS('animation-name', 'none')
  await expect(light).toHaveCSS('opacity', '0')
  await expect(lens).toHaveCSS('transform', 'none')
})
