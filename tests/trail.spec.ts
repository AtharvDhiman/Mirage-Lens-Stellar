import { test, expect } from '@playwright/test'
import { createCanvas } from '@napi-rs/canvas'
import { readFileSync } from 'node:fs'
function sample(s: string) {
  const canvas = createCanvas(960, 138)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 960, 138)
  ctx.fillStyle = '#16181c'
  ctx.font = 'bold 34px Arial'
  ctx.fillText(s, 35, 88)
  return { name: 'private-canary.png', mimeType: 'image/png', buffer: canvas.toBuffer('image/png') }
}
test('a repeated receipt is flagged and can be inspected from the sample on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto('#/demo/partial')
  await page.getByRole('button', { name: 'Scan receipt' }).click()
  await page.getByRole('button', { name: 'Try 3 receipts' }).click()
  await expect(page.getByTestId('scan-status')).toContainText('3 scanned', { timeout: 60000 })
  await expect(page.getByTestId('trail-image-1')).toContainText('Approval alone')
  await expect(page.getByTestId('trail-image-2')).toContainText('Amount only')
  await expect(page.getByTestId('trail-image-3')).toContainText('Possible duplicate')
  await expect(page.getByTestId('trail-summary')).toContainText('0 of 1')
  await page.getByRole('button', { name: 'Review image 3' }).click()
  await expect(page.getByLabel('Source image')).toHaveValue('2')
  await expect(page.getByTestId('ocr-text')).toContainText('25 XLM')
  await expect(page.getByText(/^Possible duplicate of an earlier image\./)).toBeVisible()
  await expect(page.getByTestId('trail-image-3')).toContainText('Compare with image 2.')
  await expect(page.getByLabel('Source line', { exact: true })).toBeFocused()
  await expect(page.locator('.amount b')).toHaveText(['40', '25', '15'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button', { name: 'Clear images' }).click()
  await expect(page.getByTestId('receipt-trail')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Try 3 receipts' })).toBeVisible()
})
test('external status and two equal payouts stay separate in a local, masked review', async ({
  page,
}) => {
  await page.goto('#/demo/usdc')
  const outgoing: string[] = []
  page.on('request', (r) => {
    if (
      !/^(?:blob|data):/.test(r.url()) &&
      (r.method() !== 'GET' ||
        !r.url().startsWith(new URL('./', page.url()).href) ||
        r.url().includes('canary') ||
        r.postData())
    )
      outgoing.push(r.method())
  })
  await page.getByRole('button', { name: 'Scan receipt' }).click()
  await page
    .getByTestId('receipt-input')
    .setInputFiles([
      sample('Refund request submitted'),
      sample('Refund paid 1 USDC'),
      sample('Refund has been issued'),
      sample('Refund request is now pending'),
    ])
  await expect(page.getByTestId('scan-status')).toContainText('4 scanned', { timeout: 60000 })
  await expect(page.getByTestId('context-note')).toHaveAttribute('data-stage', 'Requested')
  await expect(page.getByTestId('trail-image-2')).toContainText('Same amount, different payouts')
  await page.getByRole('button', { name: 'Review image 3' }).click()
  await expect(page.getByTestId('context-note')).toHaveAttribute('data-stage', 'Issued')
  await expect(page.getByTestId('scan-comparison')).toContainText('unchanged')
  await expect(page.getByTestId('payout-match')).toHaveCount(0)
  await page.getByRole('button', { name: 'Review image 4' }).click()
  const read = await page.getByTestId('ocr-text').innerText()
  await expect(page.getByTestId('context-note')).toHaveAttribute(
    'data-stage',
    /\bnow\b/i.test(read) ? 'Requested' : 'Review',
  )
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download masked comparison' }).click()
  const note = readFileSync(await (await download).path(), 'utf8')
  expect(note).toContain('Image 3 · Status only')
  expect(note).not.toMatch(/canary|1 USDC|pending|has been issued|[a-f0-9]{64}|G[A-Z2-7]{55}/i)
  await page.getByRole('button', { name: 'Review image 2' }).click()
  await page.getByText('Correct this line').click()
  await page.getByLabel('Claim amount').fill('2')
  await page.getByRole('button', { name: 'Apply correction' }).click()
  await expect(page.getByTestId('trail-image-2')).toContainText('Edited image')
  await expect(page.getByTestId('trail-summary')).toContainText('0 of 2')
  await expect(page.locator('.amount b')).toHaveText(['2', '2', '0'])
  expect(outgoing).toEqual([])
})
