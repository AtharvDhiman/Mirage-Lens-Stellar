// Only invoked by explicit deployment/seed commands. Never load wallet config.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { Keypair, rpc } from '@stellar/stellar-sdk'
import { RPC, network } from '../src/chain.ts'
export const server = new rpc.Server(RPC, { timeout: 30000 })
export const randomId = () => randomBytes(32).toString('hex')
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
export const write = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + '\n')
export const load = (path) => JSON.parse(readFileSync(path, 'utf8'))
function dpapi(data, decrypt = false) {
  if (process.platform !== 'win32') return data
  const action = decrypt ? 'Unprotect' : 'Protect'
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      'Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::ReadLine()); [Console]::Write([Convert]::ToBase64String([Security.Cryptography.ProtectedData]::' +
        action +
        '($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)))',
    ],
    { input: data.toString('base64') + '\n', windowsHide: true },
  )
  if (result.status !== 0 || !result.stdout.length)
    throw Error('Testnet credential protection unavailable')
  return Buffer.from(result.stdout.toString(), 'base64')
}
export async function accounts() {
  await network()
  mkdirSync('.local', { recursive: true, mode: 0o700 })
  const path = '.local/testnet.secret'
  if (!existsSync(path)) {
    const keys = Array.from({ length: 4 }, () => Keypair.random().secret())
    writeFileSync(path, dpapi(Buffer.from(JSON.stringify(keys))), { flag: 'wx', mode: 0o600 })
  }
  const keys = JSON.parse(dpapi(readFileSync(path), true).toString()).map((s) => Keypair.fromSecret(s))
  for (const k of keys) {
    const id = k.publicKey()
    if (await server.getAccount(id).catch(() => null)) continue
    for (let i = 0; i < 2; i++) {
      const response = await fetch('https://friendbot.stellar.org/?addr=' + id, {
        signal: AbortSignal.timeout(45000),
      })
      if (response.status === 429) throw Error('Friendbot rate limit. Retry later.')
      console.log('Friendbot', id, response.status)
      await sleep(5000)
      if (await server.getAccount(id).catch(() => null)) break
      if (i === 1) throw Error('Funding not confirmed')
    }
  }
  return keys
}
