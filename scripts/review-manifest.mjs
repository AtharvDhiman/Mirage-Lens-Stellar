// Run after rebuilding in a clean checkout. Only public release inputs
// and products enter the manifest. Nothing is written or uploaded.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const git = (...args) =>
  execFileSync('git', ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: '' },
  }).trim()

// Reject linked directories and special files before opening any artifact.
function check(path, directory = false) {
  const stat = lstatSync(root + path)
  if (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1) throw Error()
}
function browserFiles() {
  const paths = []
  for (const dir of ['dist', 'dist/assets', 'dist/ocr']) {
    check(dir, true)
    for (const name of readdirSync(root + dir)) {
      if (dir === 'dist' && (name === 'assets' || name === 'ocr')) continue
      const path = dir + '/' + name
      if (
        !/^dist\/(?:index\.html|NOTICES\.txt|receipt\.png|lens\.svg|assets\/[a-z0-9_.-]+\.(?:js|css|woff2|wasm)|ocr\/[a-z0-9_.-]+\.(?:js|txt|gz))$/i.test(
          path,
        )
      )
        throw Error()
      paths.push(path)
    }
  }
  if (
    !paths.includes('dist/index.html') ||
    !paths.some((p) => p.startsWith('dist/assets/index-') && p.endsWith('.js')) ||
    !paths.includes('dist/ocr/eng.traineddata.gz')
  )
    throw Error()
  return paths
}
function manifest() {
  const commit = git('rev-parse', '--verify', 'HEAD')
  if (!/^[0-9a-f]{40}$/.test(commit) || git('rev-parse', '--show-prefix')) throw Error()
  const clean = !git('status', '--porcelain', '--untracked-files=normal')
  for (const dir of [
    'deployments',
    'evidence',
    'evidence/testnet',
    'evidence/varial',
    'target',
    'target/wasm32v1-none',
    'target/wasm32v1-none/release',
  ])
    check(dir, true)
  const wasm = 'target/wasm32v1-none/release/refund_lens.wasm'
  const files = []
  function record(path) {
    check(path)
    const bytes = readFileSync(root + path)
    const sha256 = hash(bytes)
    files.push({ path, bytes: bytes.length, sha256 })
    return { bytes, sha256 }
  }
  const json = (path) => JSON.parse(record(path).bytes.toString('utf8'))
  const compact = (path) => hash(JSON.stringify(json(path)))
  const pins = json('deployments/testnet.json')
  const wallet = json('evidence/varial/manifest.json')
  const matches = {
    contract: record(wasm).sha256 === pins.wasm,
    xlm: compact('evidence/testnet/bundle.json') === pins.checksum,
    usdc: compact('evidence/testnet/usdc.json') === pins.usdcChecksum,
    wallet: compact('evidence/varial/archive.json') === wallet.archiveSha256,
  }
  for (const path of ['Cargo.lock', 'package-lock.json', ...browserFiles()]) record(path)
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  if (!clean || !Object.values(matches).every(Boolean)) process.exitCode = 1
  return { version: 1, commit, clean, matches, files }
}
try {
  console.log(JSON.stringify(manifest(), null, 2))
} catch {
  console.error('Review manifest incomplete. Check Git, build outputs and required public files.')
  process.exitCode = 1
}
