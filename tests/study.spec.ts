import { readFile } from 'node:fs/promises'
import { test, expect, type Page } from '@playwright/test'

test.use({ viewport: { width: 360, height: 780 }, hasTouch: true })

async function ready(page: Page, task: string) {
  await page.goto('#/study')
  await page.getByLabel('Which task will you try?').selectOption(task)
  await page.getByLabel('Which device are you using?').selectOption('phone')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Start task' }).tap()
  await expect(page.locator('#study-title')).toBeFocused()
}
async function openExample(page: Page, route: string) {
  const [example] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Open example' }).tap(),
  ])
  await expect(example).toHaveURL(new URL(route, page.url()).href)
  await expect(example.locator('main h1')).toBeVisible()
  await example.close()
  await page.bringToFront()
}
async function review(page: Page, mode: string, barrier: string) {
  const choices = page.getByRole('combobox')
  await choices.first().selectOption(mode)
  await choices.last().selectOption(barrier)
  await page.getByRole('button', { name: 'Review response' }).tap()
  await expect(page.getByRole('heading', { name: 'Your response' })).toBeFocused()
  await page.getByText('Preview the exact JSON').tap()
  return JSON.parse(await page.locator('.study pre').innerText())
}

test('buyer sees no answer key before debrief, opts in, reviews and controls the only export', async ({
  page,
  context,
  baseURL,
}) => {
  const unexpected: string[] = []
  await context.route('**/*', async (route) => {
    const req = route.request()
    if (req.method() !== 'GET' || new URL(req.url()).origin !== new URL(baseURL!).origin) {
      unexpected.push(req.url())
      return route.abort()
    }
    await route.continue()
  })
  await page.goto('#/study')
  await page.getByLabel('Which task will you try?').selectOption('buyer')
  await page.getByLabel('Which device are you using?').selectOption('phone')
  await page.getByRole('button', { name: 'Start task' }).tap()
  await expect(page.getByRole('link', { name: 'Open example' })).toHaveCount(0)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Start task' }).tap()
  await expect(page.locator('.study')).not.toContainText('25 XLM')
  await openExample(page, '#/demo/partial')
  await page.getByLabel('What would you do?').selectOption('close')
  await page.getByLabel('How much reached').selectOption('xlm40')
  await page.getByLabel('How did you treat').selectOption('credited')
  await page.getByRole('button', { name: 'Record answers' }).tap()
  await expect(page.locator('.study')).not.toContainText('Keep the ticket open')
  const preview = await review(page, 'independent', 'proof')
  await expect(page.locator('.study')).toContainText('Keep the ticket open')
  expect(preview).toEqual({
    schema: 'mirage-study-v1',
    task: 'buyer',
    device: 'phone',
    answers: { ticket: 'close', amount: 'xlm40', transfer: 'credited' },
    outcome: 'independent',
    barrier: 'proof',
    elapsedSeconds: expect.any(Number),
  })
  await page.setViewportSize({ width: 320, height: 670 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download response' }).tap()
  const file = await pending
  expect(file.suggestedFilename()).toBe('mirage-study.json')
  expect(JSON.parse(await readFile(await file.path(), 'utf8'))).toEqual(preview)
  await page.getByRole('button', { name: 'Discard and clear' }).tap()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByLabel('Which task will you try?')).toHaveValue('')
  await expect(page.locator('.study pre')).toHaveCount(0)
  expect(await page.evaluate(() => [sessionStorage.length, localStorage.length])).toEqual([0, 0])
  expect(unexpected).toEqual([])
})

test('merchant queue preserves assisted outcomes and clears state on reload', async ({ page }) => {
  await ready(page, 'queue')
  await openExample(page, '#/merchant')
  await page.getByLabel('How much is due?').selectOption('partial')
  await page.getByLabel('How many orders').selectOption('one')
  await page.getByRole('button', { name: 'Record answers' }).tap()
  expect(await review(page, 'assisted', 'download')).toMatchObject({
    task: 'queue',
    answers: { due: 'partial', rows: 'one' },
    outcome: 'assisted',
    barrier: 'download',
  })
  await page.reload()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByRole('button', { name: 'Download response' })).toHaveCount(0)
})

test('blocked and abandoned attempts stay distinct, unfinished answers are dropped', async ({
  page,
}) => {
  await ready(page, 'support')
  await page.getByRole('button', { name: 'I couldn’t finish' }).tap()
  expect(await review(page, 'technical', 'navigation')).toMatchObject({
    task: 'support',
    outcome: 'technical',
    elapsedSeconds: null,
    answers: {},
  })
  await page.getByRole('button', { name: 'Discard and clear' }).tap()
  await ready(page, 'usdc')
  await openExample(page, '#/demo/usdc')
  await page.getByLabel('What did the payment records show?').selectOption('repeat')
  await page.getByRole('button', { name: 'I couldn’t finish' }).tap()
  expect(await review(page, 'abandoned', 'controls')).toMatchObject({
    task: 'usdc',
    outcome: 'abandoned',
    answers: {},
    elapsedSeconds: expect.any(Number),
  })
})
