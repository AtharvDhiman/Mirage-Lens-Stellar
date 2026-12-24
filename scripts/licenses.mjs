import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
const packages = JSON.parse(readFileSync('package-lock.json')).packages
let txt = readFileSync('NOTICES.md', 'utf8')
const seen = new Set()
for (const [key, info] of Object.entries(packages)) {
  if (!key || info.dev || !existsSync(key)) continue
  const file = readdirSync(key).find((n) => /^(license|licence|copying)(\.(txt|md))?$/i.test(n))
  const name = key.split('node_modules/').at(-1)
  txt += '\n\n## ' + name + ' ' + info.version + ' · ' + info.license + '\n'
  if (!file) continue
  const contents = readFileSync(key + '/' + file, 'utf8')
  if (!seen.has(contents)) {
    txt += contents
    seen.add(contents)
  }
}
writeFileSync('public/NOTICES.txt', txt)
