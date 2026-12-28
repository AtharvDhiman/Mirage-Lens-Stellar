import { readdirSync, lstatSync, readFileSync } from 'node:fs'
let count = 0
for (const path of readdirSync('dist', { recursive: true })) {
  const f = String(path).replaceAll('\\', '/')
  const full = 'dist/' + f,
    stat = lstatSync(full)
  if (stat.isSymbolicLink()) throw Error('Unexpected symlink')
  if (stat.isDirectory()) continue
  if (
    !/^(index\.html|NOTICES\.txt|receipt\.png|lens\.svg|mirage-(lens|icon)\.svg|mirage-touch\.png|assets\/[a-z0-9_.-]+\.(js|css|woff2|wasm)|ocr\/[a-z0-9_.-]+\.(txt|js|gz))$/i.test(
      f,
    )
  )
    throw Error('Unexpected payload ' + f)
  if (
    /\.(js|css|html|txt|svg)$/.test(f) &&
    /(?:\bS[A-Z2-7]{55}\b|github_pat_[a-zA-Z\d_]{22,}|ghp_[\w]{24,}|BEGIN [A-Z ]*PRIVATE KEY|testnet\.secret|[A-Z]:[\\/]Users[\\/])/.test(
      readFileSync(full, 'utf8'),
    )
  )
    throw Error('Unexpected sensitive value in ' + f)
  count++
}
console.log('Checked', count, 'static files')
