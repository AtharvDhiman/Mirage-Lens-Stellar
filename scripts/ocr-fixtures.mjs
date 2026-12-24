import { createCanvas } from '@napi-rs/canvas'
import { writeFile } from 'node:fs/promises'
import { StrKey } from '@stellar/stellar-sdk'
import { createHash } from 'node:crypto'

const other = StrKey.encodeEd25519PublicKey(createHash('sha256').update('fictional recipient').digest())
const cases = [
  ['A', 'Refund paid   40 XLM', 'Purchase 100 XLM', 'LOCALCANARY763'],
  ['B', 'Refund initiated   15 XLM', 'Order  cf0319...', 'Date 2026-12-24'],
  ['C', 'Refund approved   40 XLM', 'Balance 207 XLM', 'Fee 1 XLM'],
  ['D', 'Refund failed   10 USDC', 'Refund ID  B434', 'Retry pending'],
  ['E', 'Refund credited   15 XLM', 'To ' + other, 'Wallet statement'],
  ['F', 'Refund reversed   2.5 XLM', 'Balance 90 XLM', 'Date 2026-12-19'],
  ['G', 'Refund posted   25 XLM', 'Order  b649ca21', 'Refund ID   R2234'],
  ['H', 'Refund received   30 INR', 'Bank transfer', 'UPI'],
]

for (const [letter, headline, extra, tail] of cases) {
  const w = letter === 'E' ? 1480 : letter === 'C' ? 660 : 900,
    h = 392
  const canvas = createCanvas(w, h),
    ctx = canvas.getContext('2d')
  ctx.fillStyle = letter === 'F' ? '#e7dcca' : '#fcfbf9'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#145039'
  ctx.font = 'bold 27px Arial'
  ctx.fillText('SYNTHETIC   /   TEST RECEIPT', 40, 65)
  ctx.fillStyle = '#141719'
  ctx.font = 'bold ' + (letter === 'C' ? '38' : '49') + 'px ' + (letter === 'D' ? 'Georgia' : 'Arial')
  ctx.fillText(headline, 40, 162, w - 80)
  ctx.font = letter === 'E' ? '32px "Courier New"' : '35px Arial'
  ctx.fillText(extra, 40, 246, w - 80)
  ctx.fillText(tail, 40, 307, w - 80)
  if (letter === 'F') {
    let seed = 12345
    const random = () => {
      seed = (48271 * seed) % 2147483647
      return seed / 2147483647
    }
    ctx.fillStyle = 'rgba(100,80,60,0.24)'
    for (let i = 0; i < 20000; i++) ctx.fillRect(random() * w, random() * h, 1, 1)
  }
  const path = 'fixtures/ocr/' + letter
  if (letter === 'F') await writeFile(path + '.jpg', canvas.toBuffer('image/jpeg', 82))
  else await writeFile(path + '.png', canvas.toBuffer('image/png'))
  if (letter === 'A') {
    const scaled = createCanvas(w * 0.7, Math.floor(h * 0.7))
    scaled.getContext('2d').drawImage(canvas, 0, 0, scaled.width, scaled.height)
    await writeFile('fixtures/ocr/I.png', scaled.toBuffer('image/png'))
  }
}
