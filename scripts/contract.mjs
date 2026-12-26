import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'

const mode = process.argv[2]
if (!['test', 'build'].includes(mode)) throw new Error('Use test or build')
const wasm = 'target/wasm32v1-none/release/refund_lens.wasm'
const steps = [['stellar', 'contract', 'build', '--locked']]
if (mode === 'test') {
  steps.unshift(['cargo', 'fmt', '--all', '--', '--check'])
  steps.push(['cargo', 'test', '--workspace', '--locked'])
  if (process.argv.includes('--scale')) {
    // Keep the WSL command static. Run only this explicitly selected ignored test.
    steps.push([
      'cargo',
      'test',
      '--workspace',
      '--locked',
      'tests::scale::compiled_batches_reconcile_native_and_credit_orders',
      '--',
      '--ignored',
      '--exact',
      '--nocapture',
    ])
  }
}
function run(executable, args) {
  const { error, status } = spawnSync(executable, args, {
    stdio: 'inherit',
    env: {
      ...process.env,
      CARGO_TARGET_DIR: 'target',
      CARGO_BUILD_JOBS: process.env.CARGO_BUILD_JOBS ?? '2',
    },
  })
  if (error) throw error
  if (status !== 0) process.exit(status ?? 1)
}

// Optional isolated Ubuntu build cache on Windows. Only the Rust workspace
// is copied to the private directory. No app files or signing data are read.
if (process.platform === 'win32' && existsSync('.local/rust-location')) {
  const cache = readFileSync('.local/rust-location', 'utf8').trim()
  if (!/^\/var\/tmp\/lens-rust\.[A-Za-z0-9]{8}$/.test(cache)) throw new Error('Invalid WSL cache')
  const command = [
    'set -eu',
    'root=$PWD',
    'cd ' + cache,
    'test "$(pwd -P)" = "' + cache + '" && test -O . && test "$(stat -c %a .)" = 700 || exit 1',
    'export PATH="$PWD/.local/cargo/bin:/usr/bin:/bin" CARGO_HOME="$PWD/.local/cargo" RUSTUP_HOME="$PWD/.local/rustup" CARGO_BUILD_JOBS=2 HOME="$PWD/.local/home" XDG_CONFIG_HOME="$PWD/.local/config"',
    'mkdir -p contracts/refund-lens/src',
    'for file in rust-toolchain.toml Cargo.toml Cargo.lock contracts/refund-lens/Cargo.toml contracts/refund-lens/src/lib.rs contracts/refund-lens/src/tests.rs; do cp "$root/$file" "$file"; done',
    ...steps.map(
      (args) => (args[1] === 'test' ? 'CARGO_TARGET_DIR=target-tests ' : '') + args.join(' '),
    ),
    'mkdir -p "$root/target/wasm32v1-none/release"',
    'cp ' + wasm + ' "$root/' + wasm + '"',
  ].join('\n')
  run('wsl.exe', ['-d', 'Ubuntu', '--exec', 'bash', '-c', command])
} else {
  for (const [executable, ...args] of steps) run(executable, args)
}
console.log(wasm, 'SHA256', createHash('sha256').update(readFileSync(wasm)).digest('hex'))
