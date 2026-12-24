// Read only the training split. Training artifacts stay under .local.
import { createWorker } from 'tesseract.js'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
const dir = '.local/sroie/train/'
mkdirSync(dir + 'ocr', { recursive: true })
let next = 0
async function extract() {
  const worker = await createWorker('eng', 1, { langPath: resolve('public/ocr'), cacheMethod: 'none' })
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '6', user_defined_dpi: '250' })
    while (next < 626) {
      const id = next++
      const path = dir + 'ocr/' + id + '.txt'
      if (existsSync(path)) continue
      const image = await loadImage(readFileSync(dir + id + '.jpg'))
      const scale = Math.min(1, 920 / image.width, 1920 / image.height)
      const canvas = createCanvas(Math.round(image.width * scale), Math.round(image.height * scale))
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
      const { data } = await worker.recognize(canvas.toBuffer('image/png'))
      writeFileSync(path, data.text)
      if (id % 50 === 0) console.log('Training scan', id)
    }
  } finally {
    await worker.terminate()
  }
}
await Promise.all(Array.from({ length: 3 }, extract))
