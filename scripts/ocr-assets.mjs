import { mkdir, copyFile } from 'node:fs/promises'

const folder = 'public/ocr'
await mkdir(folder, { recursive: true })
for (const file of [
  'tesseract.js/dist/worker.min.js',
  'tesseract.js/dist/worker.min.js.LICENSE.txt',
  '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  ...['', 'simd-', 'relaxedsimd-'].map(
    (mode) => 'tesseract.js-core/tesseract-core-' + mode + 'lstm.wasm.js',
  ),
]) {
  // The three .wasm.js files contain the corresponding Wasm, including the scalar fallback.
  await copyFile('node_modules/' + file, folder + '/' + file.split('/').at(-1))
}
await copyFile('node_modules/tesseract.js/LICENSE.md', folder + '/Apache-2.0.txt')
await copyFile('src/scan/NOTICES.txt', folder + '/NOTICES.txt')
for (const name of ['buffer', 'ieee754', 'regenerator-runtime']) {
  await copyFile('node_modules/' + name + '/LICENSE', folder + '/' + name + '-LICENSE.txt')
}
