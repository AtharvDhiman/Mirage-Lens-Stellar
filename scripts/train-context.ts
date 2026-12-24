// Deterministic L2-regularized binary logistic regressions on manual and OCR versions of SROIE training receipts.
// This tool reads training data only. No test images, user data or raw strings enter the artifact.
import { readFileSync, writeFileSync } from 'node:fs'
import { features, terms } from '../src/scan/context-features'

const source = JSON.parse(readFileSync('.local/sroie/training.json', 'utf8'))
if (source.length !== 626) throw Error('Unexpected SROIE train split')
const weights = terms.map((term) => {
  const train = source.flatMap((r: { words: string[]; labels: Record<string, boolean> }, i: number) =>
    [r.words.join('\n'), readFileSync('.local/sroie/train/ocr/' + i + '.txt', 'utf8')].map((text) => ({
      x: features(text, term),
      y: Number(r.labels[term]),
    })),
  )
  const w: number[] = new Array(train[0].x.length).fill(0)
  for (let step = 0; step < 900; step++) {
    const gradient = w.map((v, i) => (i ? v * 0.15 : 0))
    for (const { x, y } of train) {
      const diff = 1 / (1 + Math.exp(-w.reduce((s, v, i) => s + v * x[i], 0))) - y
      for (let i = 0; i < w.length; i++) gradient[i] += diff * x[i]
    }
    for (let i = 0; i < w.length; i++) w[i] -= (gradient[i] * 0.55) / train.length
  }
  return [term, w.map((v) => Number(v.toFixed(7)))]
})
const model = JSON.stringify(Object.fromEntries(weights), null, 2) + '\n'
if (process.argv.includes('--write')) writeFileSync('src/scan/context-weights.json', model)
else if (
  JSON.stringify(JSON.parse(readFileSync('src/scan/context-weights.json', 'utf8'))) !==
  JSON.stringify(Object.fromEntries(weights))
)
  throw Error('Different model')
console.log('Checked 3 context models on 626 training records')
