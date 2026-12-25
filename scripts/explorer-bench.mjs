// Public Testnet transactions only. Score the text printed on the page, never an on-chain payment.
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const { records } = JSON.parse(readFileSync('evidence/testnet/manifest.json', 'utf8'))
const { transactions } = JSON.parse(readFileSync('evidence/varial/manifest.json', 'utf8'))
const cases = [
  ...records.map((r) => ({ hash: r.hash, method: r.label.split(' · ')[1]?.split(' ')[0] })),
  ...transactions,
]
const labels = {
  buy: 'Purchase',
  approve: 'Approval',
  approve_refund: 'Approval',
  pay: 'Installment',
  pay_part: 'Installment',
}
const url = process.env.LENS_URL || 'http://127.0.0.1:4173/Mirage-Lens-Stellar/'
const browser = await chromium.launch()
const scores = []
const mobile = process.argv.includes('--mobile')
const links = process.argv.includes('--links')
const phone = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
}
async function receipt(hash) {
  assert.match(hash, /^[0-9a-f]{64}$/)
  const p = await browser.newPage(
    mobile ? phone : { viewport: { width: 1370, height: 1170 }, deviceScaleFactor: 1.5 },
  )
  try {
    const r = await p.goto('https://stellar.expert/explorer/testnet/tx/' + hash, {
      waitUntil: 'domcontentloaded',
    })
    assert.equal(r.status(), 200)
    await p.getByText('Successful', { exact: true }).first().waitFor({ timeout: 20000 })
    assert((await p.locator('body').innerText()).includes(hash))
    await p.evaluate(() => document.fonts.ready)
    await p.waitForTimeout(500)
    return await p.screenshot()
  } finally {
    await p.close()
  }
}
try {
  const p = await browser.newPage(mobile ? phone : {})
  await p.goto(url + '#/scan')
  for (const [index, { hash, method }] of cases.entries()) {
    const expected = labels[method] ?? 'Other'
    const buffer = await receipt(hash)
    await p
      .getByTestId('receipt-input')
      .setInputFiles({ name: 'explorer.png', mimeType: 'image/png', buffer })
    await p
      .getByTestId('scan-status')
      .filter({ hasText: /^1 scanned/ })
      .waitFor({ timeout: 105000 })
    const note = p.getByTestId('context-note')
    const result = ((await note.count()) ? await note.getAttribute('data-operation') : null) ?? 'Unclear'
    let linked
    if (links && result === 'Unclear') {
      // Keep the original OCR score. Resolve only with a separate public input.
      const box = p.getByLabel('Testnet transaction link or full hash')
      if (!(await box.isVisible())) await p.locator('.ref-check summary').click()
      await box.fill('https://stellar.expert/explorer/testnet/tx/' + hash)
      await p.getByRole('button', { name: 'Check transaction on Testnet' }).click()
      await p
        .locator('.ref-check [role=status]')
        .filter({ hasText: /Ledger|Could not confirm/ })
        .waitFor({ timeout: 52000 })
      const checked = p.getByTestId('reference-result')
      linked = (await checked.count()) ? await checked.getAttribute('data-kind') : 'Unavailable'
    }
    scores.push({ index, expected, result, linked, development: [2, 3, 4, 5].includes(index) })
    await p.getByRole('button', { name: 'Clear images' }).click()
  }
} finally {
  await browser.close()
}
assert.equal(scores.length, 21)
console.table(scores)
for (const batch of [scores, scores.filter((r) => !r.development)])
  console.log(
    batch.filter((r) => r.result === r.expected).length,
    'of',
    batch.length,
    'printed operations match.',
    batch.filter((r) => r.result === 'Installment' && r.expected !== 'Installment').length,
    'false installments.',
  )
if (links) {
  const attempts = scores.filter((s) => s.result === 'Unclear')
  console.log(
    'Explicit Testnet links resolved',
    attempts.filter((s) => s.linked === s.expected).length,
    'of',
    attempts.length,
    'unclear screenshots.',
  )
}
