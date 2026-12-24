import { createCanvas } from '@napi-rs/canvas'
import { writeFile, mkdir } from 'node:fs/promises'
import { StrKey } from '@stellar/stellar-sdk'

const [id, buyer, date] = process.argv.slice(2)
if (
  !/^[a-f0-9]{64}$/.test(id ?? '') ||
  !StrKey.isValidEd25519PublicKey(buyer ?? '') ||
  !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')
) {
  throw Error('Use node scripts/ocr-sample.mjs <partial-id> <buyer> <YYYY-MM-DD>')
}
const canvas = createCanvas(1220, 770)
const c = canvas.getContext('2d')
c.fillStyle = '#fbfaf5'
c.fillRect(0, 0, 1220, 770)
function line(text, y, font, color = '#182b26') {
  c.font = font
  c.fillStyle = color
  c.fillText(text, 64, y, 1092)
}
line('SYNTHETIC RECEIPT     /     STELLAR TESTNET', 86, 'bold 33px Arial', '#11654f')
line('Refund paid    40 XLM', 206, 'bold 72px Arial')
line('Date    ' + date, 295, '36px Arial')
line('Purchase    100 XLM', 354, '36px Arial')
c.strokeStyle = '#b3b6aa'
c.setLineDash([10, 7])
c.beginPath()
c.moveTo(64, 408)
c.lineTo(1156, 408)
c.stroke()
line('Order  ' + id, 490, '25px "Courier New"')
line('Buyer  ' + buyer, 550, '25px "Courier New"')
line('This example deliberately overstates the refund.', 674, 'bold 31px Arial', '#925b10')
line('Compare this claim with the payments on Testnet.', 718, '30px Arial')
await mkdir('public', { recursive: true })
await writeFile('public/receipt.png', canvas.toBuffer('image/png'))
