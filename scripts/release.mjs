import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
const outcomes = {}
for (const name of ['check', 'test:contracts', 'test:e2e', 'verify:testnet']) {
  if (name === 'test:e2e' && outcomes.check !== 'passed') {
    outcomes[name] = 'skipped · build checks failed'
    continue
  }
  const r = spawnSync(process.execPath, [process.env.npm_execpath, 'run', name], {
    stdio: 'inherit',
    env: process.env,
  })
  outcomes[name] = r.error
    ? 'unavailable'
    : r.status === 0
      ? 'passed'
      : name === 'verify:testnet' && r.status === 2
        ? 'incomplete'
        : 'failed'
}
mkdirSync('.local', { recursive: true })
writeFileSync(
  '.local/release-results.json',
  JSON.stringify({ at: new Date().toISOString(), outcomes }, null, 2),
)
console.table(outcomes)
if (Object.values(outcomes).some((s) => s !== 'passed')) process.exitCode = 1
