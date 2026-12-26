// Deterministic L2-regularized binary logistic regressions on manual and OCR versions of SROIE training receipts.
// This tool reads training data only. No test images, user data or raw strings enter the artifact.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { features, terms } from '../src/scan/context-features'

const validation = process.argv.slice(2).filter((arg) => arg.startsWith('--validate'))
const validate = validation.length > 0
if (validate && (validation.length !== 1 || !/^--validate(?:=[0-4])?$/.test(validation[0])))
  throw Error('Choose one validation fold from 0 through 4')
const fold = Number(validation[0]?.split('=')[1] ?? 0)
if (validate && process.argv.includes('--write'))
  throw Error('Validation cannot publish partial weights')
const source: { words: string[]; labels: Record<string, boolean> }[] = JSON.parse(
  readFileSync('.local/sroie/training.json', 'utf8'),
)
if (source.length !== 626) throw Error('Unexpected SROIE train split')
// Keep identical OCR samples together. Fit neither version of held-out rows.
const rows = source.map((r, i) => {
  const ocr = readFileSync('.local/sroie/train/ocr/' + i + '.txt', 'utf8')
  const reserved = validate && createHash('sha256').update(ocr).digest()[0] % 5 === fold
  return { ...r, ocr, reserved }
})
const training = rows.filter((r) => !r.reserved)
const held = rows.filter((r) => r.reserved)
if (validate && (!held.length || !training.length)) throw Error('Invalid training split')
const misses = held.map(() => 0)
const weights = terms.map((term) => {
  const train = training.flatMap((r) =>
    [r.words.join('\n'), r.ocr].map((text) => ({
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
  const coefficients = w.map((v) => Number(v.toFixed(7)))
  if (validate) {
    let positives = 0,
      hits = 0,
      falseAlarms = 0
    for (const [i, row] of held.entries()) {
      // Match the lexical guard in receiptContext for the first OCR pass.
      const x = features(row.ocr, term)
      const lexical = x.slice(1, 7).some(Boolean) || x.slice(7, -6).filter(Boolean).length >= 2
      const predicted = lexical && coefficients.reduce((sum, v, j) => sum + v * x[j], 0) > 0
      if (row.labels[term]) positives++
      if (predicted) {
        if (row.labels[term]) hits++
        else falseAlarms++
      }
      if (predicted !== row.labels[term]) misses[i]++
    }
    console.log(term, { positives, hits, falseAlarms })
  }
  return [term, coefficients]
})
if (validate) {
  console.log('Internal validation on training OCR', {
    fold,
    fit: training.length,
    held: held.length,
    allCorrect: misses.filter((n) => n === 0).length,
  })
} else {
  const model = JSON.stringify(Object.fromEntries(weights), null, 2) + '\n'
  if (process.argv.includes('--write')) writeFileSync('src/scan/context-weights.json', model)
  else if (
    JSON.stringify(JSON.parse(readFileSync('src/scan/context-weights.json', 'utf8'))) !==
    JSON.stringify(Object.fromEntries(weights))
  )
    throw Error('Different model')
  console.log('Checked 3 context models on 626 training records')
}
