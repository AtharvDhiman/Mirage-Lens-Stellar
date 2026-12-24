import { spawnSync } from 'node:child_process'
import { network, NETWORK, RPC, XLM, USDC, CONTRACT } from '../src/chain.ts'
console.log('Node', process.version, 'Node 22.19+ recommended')
for (const t of ['git', 'rustc', 'cargo', 'stellar']) {
  const r = spawnSync(t, ['--version'], { encoding: 'utf8', windowsHide: true })
  console.log(t, r.stdout?.trim().split('\n')[0] || 'not on PATH')
}
console.log({ NETWORK, RPC, XLM, USDC, CONTRACT })
await network()
console.log('Testnet passphrase confirmed')
