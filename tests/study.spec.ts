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
async function review(page: Page, mode: string, barrier: string, rating?: string) {
  await page.getByLabel(/How did you answer|Why did you stop/).selectOption(mode)
  await page.getByLabel('What was the biggest obstacle?').selectOption(barrier)
  if (rating) await page.getByLabel('Overall, how easy').selectOption(rating)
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
  const preview = await review(page, 'independent', 'proof', '2')
  await expect(page.locator('.study')).toContainText('Keep the ticket open')
  await expect(page.locator('.study')).toContainText('Compare the destination with the original buyer.')
  await expect(page.locator('.study dd').last()).toHaveText('2 · Difficult')
  expect(preview).toEqual({
    schema: 'mirage-study-v2',
    task: 'buyer',
    device: 'phone',
    answers: { ticket: 'close', amount: 'xlm40', transfer: 'credited' },
    outcome: 'independent',
    barrier: 'proof',
    ease: 2,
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
  await expect(page.getByLabel('Overall, how easy')).toHaveValue('')
  expect(await review(page, 'assisted', 'download')).toMatchObject({
    task: 'queue',
    answers: { due: 'partial', rows: 'one' },
    outcome: 'assisted',
    barrier: 'download',
    ease: null,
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
  await expect(page.getByLabel('Overall, how easy')).toHaveCount(0)
  expect(await review(page, 'technical', 'navigation')).toMatchObject({
    task: 'support',
    outcome: 'technical',
    elapsedSeconds: null,
    ease: null,
    answers: {},
  })
  await page.getByRole('button', { name: 'Discard and clear' }).tap()
  await ready(page, 'usdc')
  await openExample(page, '#/demo/usdc')
  await page.getByLabel('What did the payment records show?').selectOption('repeat')
  await page.getByRole('button', { name: 'I couldn’t finish' }).tap()
  expect(await review(page, 'abandoned', 'controls', '1')).toMatchObject({
    task: 'usdc',
    outcome: 'abandoned',
    answers: {},
    elapsedSeconds: expect.any(Number),
    ease: 1,
  })
})

test('untimed practice never creates a volunteer response or exposes a download', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 670 })
  await page.goto('#/study')
  const practice = page.getByRole('button', { name: 'Try a practice run' })
  await expect(practice).toBeDisabled()
  await page.getByLabel('Which task will you try?').selectOption('support')
  await practice.tap()
  await expect(page.locator('.study')).toContainText('This practice run is untimed.')
  await openExample(page, '#/demo/partial')
  await page.getByLabel('Which file did you save?').selectOption('image')
  await page.getByLabel('What would you request?').selectOption('unsure')
  await expect(page.locator('.study')).not.toContainText('A receipt image or full replay could expose')
  await page.getByRole('button', { name: 'Check practice answers' }).tap()
  await expect(page.getByRole('heading', { name: 'Practice results' })).toBeFocused()
  await expect(page.locator('.study')).toContainText('Choose Masked JSON.')
  await expect(page.locator('.study')).toContainText('Approval already exists.')
  await expect(page.getByRole('button', { name: 'Download response' })).toHaveCount(0)
  await expect(page.locator('.study pre')).toHaveCount(0)
  await expect(page.getByLabel('Overall, how easy')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Discard and clear' }).tap()
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await expect(page.getByLabel('Which task will you try?')).toHaveValue('')
})

test('scanner exercise separates the receipt claim from the checked return without exporting the image', async ({
  page,
}) => {
  await ready(page, 'scan')
  await expect(page.locator('.study')).toContainText('Try sample receipt')
  await expect(page.locator('.study')).not.toContainText('25 XLM')
  const [example] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Open example' }).tap(),
  ])
  await expect(example).toHaveURL(new URL('#/scan', page.url()).href)
  await example.getByRole('button', { name: 'Try sample receipt' }).tap()
  await expect(example.getByTestId('scan-comparison')).toContainText('15 XLM above', { timeout: 60000 })
  await example.close()
  await page.bringToFront()
  await page.getByText('Example didn’t open?').tap()
  await expect(page.getByRole('link', { name: 'Reopen example' })).toHaveAttribute('href', '#/scan')
  await page.getByLabel('What does the receipt').selectOption('xlm40')
  await page.getByLabel('How much does the app').selectOption('xlm25')
  await page.getByLabel('Which evidence would').selectOption('image')
  await page.getByRole('button', { name: 'Record answers' }).tap()
  const preview = await review(page, 'independent', 'scan', '3')
  expect(preview).toEqual({
    schema: 'mirage-study-v2',
    task: 'scan',
    device: 'phone',
    answers: { claim: 'xlm40', returned: 'xlm25', proof: 'image' },
    barrier: 'scan',
    outcome: 'independent',
    ease: 3,
    elapsedSeconds: expect.any(Number),
  })
  await expect(page.locator('.study')).toContainText('Text alone cannot show funds arrived.')
  await expect(page.locator('.study')).toContainText('use only mirage-study.json')
  await page.setViewportSize({ width: 320, height: 680 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Discard and clear' }).tap()
  await expect(page.locator('.study pre')).toHaveCount(0)
})

test('trace exercise leaves consent optional and exports only study codes', async ({ page }) => {
  await page.goto('#/study/trace')
  await expect(page.getByLabel('Which task will you try?')).toHaveValue('trace')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await page.getByLabel('Which device are you using?').selectOption('phone')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Start task' }).tap()
  await openExample(page, '#/demo/usdc')
  await page.getByLabel('How many combinations').selectOption('two')
  await page.getByLabel('What would you link').selectOption('wait')
  await page.getByLabel('How much did this order').selectOption('two')
  await page.getByRole('button', { name: 'Record answers' }).tap()
  expect(await review(page, 'independent', 'none')).toMatchObject({
    task: 'trace',
    answers: { possibilities: 'two', selection: 'wait', total: 'two' },
  })
})

test('the anchor exercise deep link preselects only the task and keeps consent optional', async ({
  page,
}) => {
  await page.goto('#/study/anchor')
  await expect(page.getByLabel('Which task will you try?')).toHaveValue('anchor')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await page.getByLabel('Which device are you using?').selectOption('phone')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Start task' }).tap()
  await openExample(page, '#/scan')
  await page.getByLabel('How much matches').selectOption('xlm25')
  await page.getByLabel('What would you do with the outside payment?').selectOption('check')
  await page.getByLabel('How much of the fee').selectOption('none')
  await page.getByRole('button', { name: 'Record answers' }).tap()
  expect(await review(page, 'independent', 'none')).toMatchObject({
    schema: 'mirage-study-v2',
    task: 'anchor',
    answers: { matched: 'xlm25', action: 'check', fees: 'none' },
  })
})

test('batch volunteers inspect allocations and export only study choices', async ({ page }) => {
  await page.goto('#/study/batch')
  await expect(page.getByLabel('Which task will you try?')).toHaveValue('batch')
  await expect(page.getByRole('checkbox')).not.toBeChecked()
  await page.getByLabel('Which device are you using?').selectOption('phone')
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Start task' }).tap()

  const [batch] = await Promise.all([
    page.waitForEvent('popup'),
    page.getByRole('link', { name: 'Open example' }).tap(),
  ])
  await expect(batch).toHaveURL(new URL('#/settlement', page.url()).href)
  const details = batch.locator('#ticket-evidence')
  await expect(details).toContainText('R-102')
  await expect(details).toContainText('Shared operation')
  await batch.getByRole('button', { name: /R-103/ }).click()
  await expect(details).toContainText('R-103')
  await expect(details).toContainText('Shared operation')
  await batch.getByRole('button', { name: /R-104/ }).click()
  await expect(details).toContainText('Below expected')
  await expect(details.getByText('2 XLM', { exact: true })).toBeVisible()
  await batch.getByRole('button', { name: /R-101/ }).click()
  await expect(details).toContainText('Amount matched')
  await batch.close()
  await page.bringToFront()

  await page.getByLabel('How would you handle').selectOption('hold')
  await page.getByLabel('How much is unaccounted').selectOption('two')
  await page.getByLabel('What is the next step').selectOption('confirm')
  await page.getByRole('button', { name: 'Record answers' }).tap()
  await expect(page.locator('.study')).not.toContainText(
    'One Stellar transaction can contain multiple payments.',
  )
  expect(await review(page, 'independent', 'none', '6')).toEqual({
    schema: 'mirage-study-v2',
    task: 'batch',
    device: 'phone',
    answers: { allocation: 'hold', gap: 'two', closure: 'confirm' },
    outcome: 'independent',
    barrier: 'none',
    ease: 6,
    elapsedSeconds: expect.any(Number),
  })
  await expect(page.locator('.study')).toContainText(
    'One Stellar transaction can contain multiple payments.',
  )
})
