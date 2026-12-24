import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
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
for (const family of ['inter', 'manrope']) {
  GlobalFonts.registerFromPath(
    'node_modules/@fontsource-variable/' + family + '/files/' + family + '-latin-wght-normal.woff2',
    family,
  )
}

const canvas = createCanvas(1220, 1000)
const c = canvas.getContext('2d')
const paper = '#fcf6e9',
  ink = '#36291e',
  rust = '#ae451d'
const left = 84,
  right = canvas.width - left

function text(label, x, y, font, color = ink, align = 'left', tracking = 0) {
  c.font = font
  c.textAlign = align
  c.letterSpacing = tracking + 'px'
  c.fillStyle = color
  c.fillText(label, x, y, right - left)
}

function rule(y, color, weight = 2, dashes = []) {
  c.beginPath()
  c.strokeStyle = color
  c.lineWidth = weight
  c.setLineDash(dashes)
  c.moveTo(left, y)
  c.lineTo(right, y)
  c.stroke()
  c.setLineDash([])
}

function row(y, label, value) {
  text(label, left, y, '500 48px inter')
  text(value, right, y, '650 48px inter', ink, 'right')
}

c.fillStyle = paper
c.fillRect(0, 0, canvas.width, canvas.height)
c.fillStyle = rust
c.fillRect(0, 0, canvas.width, 18)
text('TESTNET RECEIPT', left, 91, '700 28px inter', rust, 'left', 2.7)
text('FICTIONAL EXAMPLE', right, 91, '700 28px inter', rust, 'right', 2.7)

// Draw the fictional merchant's mark directly in the receipt.
c.fillStyle = rust
c.beginPath()
c.moveTo(123, 147)
c.bezierCurveTo(108, 161, 108, 178, 123, 192)
c.bezierCurveTo(138, 178, 138, 161, 123, 147)
c.moveTo(85, 179)
c.bezierCurveTo(86, 200, 100, 213, 119, 214)
c.bezierCurveTo(119, 195, 106, 181, 85, 179)
c.moveTo(161, 179)
c.bezierCurveTo(160, 200, 146, 213, 127, 214)
c.bezierCurveTo(127, 195, 140, 181, 161, 179)
c.fill()
c.fillRect(93, 222, 60, 8)
text('Clay & Pine', 186, 222, '750 77px manrope', ink, 'left', -3.6)
rule(281, '#795234', 3)
row(364, 'Purchase (XLM)', '100')
rule(412, '#dccbb5')
row(492, 'Approved (XLM)', '40')
rule(539, '#dccbb5')
row(619, 'Date', date)
rule(668, '#aa7957', 3, [10, 6])

c.beginPath()
c.roundRect(69, 709, 1082, 107, 8)
c.fillStyle = '#fee4cb'
c.fill()
c.strokeStyle = '#ffbe8d'
c.lineWidth = 4
c.stroke()
text('Refund paid', left, 783, '700 66px inter', '#5d341b', 'left', -1.6)
text('40 XLM', right, 783, '700 66px inter', rust, 'right', -1.6)
rule(852, '#dccbb5')
text('Order   ' + id, left, 901, '28px Consolas', ink, 'left', 0)
text('Buyer   ' + buyer, left, 949, '500 25px inter', ink, 'left', 0.6)
await mkdir('public', { recursive: true })
await writeFile('public/receipt.png', canvas.toBuffer('image/png'))
