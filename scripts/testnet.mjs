import { readFileSync, existsSync, mkdirSync, renameSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import {
  Address,
  Contract,
  Operation,
  Asset,
  TransactionBuilder,
  hash,
  nativeToScVal,
  scValToNative,
  rpc,
  xdr,
} from '@stellar/stellar-sdk'
import { available, checkFunds } from '../src/wallet/ledger.ts'
import { checkTrustlines, matchPins, usdcPins } from './usdc-evidence.ts'
import { replay } from '../src/verify.ts'
import { server, accounts, load, write, sleep, randomId } from './signers.mjs'
import {
  CONTRACT,
  NETWORK,
  XLM,
  USDC,
  ISSUER,
  parseAmount,
  network,
  derive,
  keyVal,
  hex,
  addr,
  rpcCall,
  entries,
  readState,
  checkInstance,
  checkDeployment,
} from '../src/chain.ts'
const cmd = process.argv[2],
  fresh = process.argv.includes('--fresh')
const path = 'deployments/testnet.json',
  dir = 'evidence/testnet/',
  manifest = dir + 'bundle.json'
const settings = load(path)
const journal = '.local/' + cmd + (fresh ? '-fresh' : '') + '.json'
const linesFile = dir + 'trustlines.json'
const circleFile = dir + 'usdc.json'
if (!['deploy', 'seed', 'usdc'].includes(cmd))
  throw Error('Explicit deploy, seed or usdc command required')
await network()
if (cmd === 'deploy' && CONTRACT) {
  await checkDeployment()
  console.log('Existing deployment verified', CONTRACT)
  process.exit(0)
}
if (cmd === 'seed' && existsSync(manifest) && !fresh) {
  if (load(manifest).contract !== CONTRACT)
    throw Error('Different deployment. Preserve existing evidence.')
  await checkDeployment()
  console.log('Existing evidence left intact. Use --fresh for separate examples.')
  process.exit(0)
}
if (cmd === 'usdc' && existsSync(circleFile)) {
  await checkDeployment()
  const bundle = load(circleFile)
  const pins = usdcPins(bundle, settings.wasm)
  checkTrustlines(load(linesFile), replay(bundle, 2).order)
  if (settings.usdc || settings.usdcChecksum) {
    matchPins(pins, settings)
  } else {
    const saved = existsSync(journal) ? load(journal) : undefined
    matchPins(pins, saved?.contract === CONTRACT ? saved?.usdcPins : undefined)
    atomicWrite(path, { ...settings, ...pins })
    console.log('Recovered USDC deployment references from matching seed journal')
  }
  console.log('Existing USDC evidence preserved')
  process.exit(0)
}
if (cmd === 'usdc' && (settings.usdc || settings.usdcChecksum))
  throw Error('Missing pinned USDC evidence. Restore the original capture before seeding.')
if (cmd === 'deploy' && (existsSync(dir + 'deployment.json') || existsSync(manifest)))
  throw Error(
    'Archive all preceding evidence in a separate folder before initializing another deployment.',
  )
if (cmd !== 'deploy') await checkDeployment()
const [deployer, buyer, merchant, other] = await accounts()
const b = buyer.publicKey(),
  m = merchant.publicKey(),
  o = other.publicKey()
const log = existsSync(journal)
  ? load(journal)
  : {
      owner: deployer.publicKey(),
      contract: CONTRACT,
      nonce: randomId(),
      second: randomId(),
      part: randomId(),
      last: randomId(),
      over: randomId(),
      tx: {},
    }
if (cmd === 'usdc' && !log.contract) log.contract = CONTRACT
if (log.owner !== deployer.publicKey() || log.contract !== CONTRACT)
  throw Error('Journal identity mismatch')
const save = () => atomicWrite(journal, log)
function atomicWrite(file, data) {
  write(file + '.tmp', data)
  for (let i = 0; ; i++) {
    try {
      renameSync(file + '.tmp', file)
      break
    } catch (e) {
      if (i > 20 || !['EBUSY', 'EPERM'].includes(e.code)) throw e
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150)
    }
  }
}
save()
const txurl = (h) => 'https://stellar.expert/explorer/testnet/tx/' + h
const now = () => new Date().toISOString()
const val = (n) => nativeToScVal(BigInt(n) * 10000000n, { type: 'i128' })
const build = async (signer, op) => {
  await network()
  return new TransactionBuilder(await server.getAccount(signer.publicKey()), {
    fee: '1000',
    networkPassphrase: NETWORK,
  })
    .addOperation(op)
    .setTimeout(180)
    .build()
}
async function send(label, signer, op, classic = false) {
  let row = log.tx[label]
  if (!row) {
    const tx = await build(signer, op)
    const prepared = classic ? tx : await server.prepareTransaction(tx)
    if (prepared.networkPassphrase !== NETWORK) throw Error('Bad passphrase')
    await network()
    prepared.sign(signer)
    const id = hex(prepared.hash())
    row = log.tx[label] = { hash: id, link: txurl(id) }
    save()
    const sent = await server.sendTransaction(prepared)
    if (!['PENDING', 'DUPLICATE'].includes(sent.status) || sent.hash !== id)
      throw Error('Submission unresolved: ' + sent.status + ' ' + id)
  }
  if (row.capture) return row.capture
  for (let i = 0; i < 35; i++) {
    const r = await rpcCall('getTransaction', { hash: row.hash })
    if (r.status === 'FAILED') throw Error('Failed on chain: ' + row.hash)
    if (r.status === 'SUCCESS') {
      const { status, ledger, createdAt, envelopeXdr, resultXdr, resultMetaXdr } = r
      row.capture = { hash: row.hash, status, ledger, createdAt, envelopeXdr, resultXdr, resultMetaXdr }
      save()
      console.log(label, ledger, row.link)
      return row.capture
    }
    await sleep(2200)
  }
  throw Error('Unresolved submission. Rerun to poll the same hash: ' + row.hash)
}
const ret = (tx) => {
  const meta = xdr.TransactionMeta.fromXDR(tx.resultMetaXdr, 'base64')
  return scValToNative(meta.v4.sorobanMeta.returnValue)
}
mkdirSync(dir, { recursive: true })
if (cmd === 'deploy') {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
  const source = [
    'Cargo.toml',
    'Cargo.lock',
    'contracts/refund-lens/src/lib.rs',
    'contracts/refund-lens/Cargo.toml',
    'rust-toolchain.toml',
  ]
  if (git('status', '--porcelain', '--', ...source)) throw Error('Commit the exact contract first.')
  const revision = git('log', '-1', '--format=%H', '--', ...source)
  const wasm = readFileSync('target/wasm32v1-none/release/refund_lens.wasm')
  const digest = hash(wasm)
  if (settings.wasm && hex(digest) !== settings.wasm)
    throw Error('Rebuilt Wasm differs from the reviewed release')
  const up = await send('upload', deployer, Operation.uploadContractWasm({ wasm }))
  if (hex(ret(up)) !== hex(digest)) throw Error('Upload hash mismatch')
  const cr = await send(
    'create',
    deployer,
    Operation.createCustomContract({
      address: new Address(deployer.publicKey()),
      wasmHash: digest,
      salt: Buffer.from(log.nonce, 'hex'),
    }),
  )
  const contract = ret(cr)
  const inst = await entries([new Contract(contract).getFootprint()])
  checkInstance(inst.entries[0], hex(digest), contract)
  const code = await entries([
    xdr.LedgerKey.contractCode(new xdr.LedgerKeyContractCode({ hash: new xdr.Hash(digest) })),
  ])
  const deployed = xdr.LedgerEntryData.fromXDR(code.entries[0].xdr, 'base64')
  if (deployed.type !== 'contractCode' || hex(hash(deployed.contractCode.code)) !== hex(digest))
    throw Error('Deployed bytes mismatch')
  write(dir + 'deployment.json', { inst, upload: up, create: cr })
  write(path, {
    version: 1,
    network: NETWORK,
    contract,
    wasm: hex(digest),
    revision,
    buildCommit: git('rev-parse', 'HEAD'),
    cli: '30.1.0',
    upload: up.hash,
    create: cr.hash,
    ledger: cr.ledger,
    verifiedAt: now(),
    partial: '',
    complete: '',
    node: process.version,
    sdk: load('node_modules/@stellar/stellar-sdk/package.json').version,
    rust: readFileSync('rust-toolchain.toml', 'utf8').match(/channel\s*=\s*"([^"]+)"/)[1],
  })
  console.log('Executable verified', contract, hex(digest))
  process.exit()
}
const lens = CONTRACT ? new Contract(CONTRACT) : null
const part = (id, key, n) => lens.call('pay_part', keyVal(id), keyVal(key), val(n))
async function capture(name, id) {
  if (!log[name]) {
    const { state } = await readState(id)
    log[name] = { id, state, at: now() }
    save()
  }
  return log[name]
}
async function purchase(label, nonce, asset = XLM, n = 100) {
  const id = derive(b, m, nonce)
  const tx = await send(
    label + 'Buy',
    buyer,
    lens.call('buy', addr(b), addr(m), keyVal(nonce), addr(asset), val(n)),
  )
  if (hex(ret(tx)) !== id) throw Error('Order key mismatch')
  return id
}
const approve = (label, id, n = 40) =>
  send(label + 'Approval', merchant, lens.call('approve_refund', keyVal(id), val(n)))
if (cmd === 'usdc') {
  const asset = new Asset('USDC', ISSUER)
  const parties = { buyer: b, merchant: m }
  if (existsSync(linesFile)) {
    checkTrustlines(load(linesFile), parties)
  } else {
    const transactions = []
    for (const signer of [buyer, merchant])
      transactions.push(
        await send(
          'line' + signer.publicKey(),
          signer,
          Operation.changeTrust({ asset, limit: '1000' }),
          true,
        ),
      )
    const lines = { version: 1, transactions }
    checkTrustlines(lines, parties)
    atomicWrite(linesFile, lines)
  }
  // Exchange is an explicit, capped, Testnet-only self-payment. Never use
  // intermediate assets, service credentials or a user-provided counterparty.
  const priceLimit = parseAmount('2')
  const quantity = parseAmount('3')
  const buyerFunds = await available(b)
  const sellerFunds = await available(m)
  if (!buyerFunds.line?.authorized || !sellerFunds.line?.authorized)
    throw Error('Both official Circle Testnet trustlines must be authorized')
  if (!log.tx.usdcBuy && (log.tx.exchange || buyerFunds.line.spendable < quantity)) {
    if (!log.tx.exchange) {
      if (!process.argv.includes('--exchange'))
        throw Error(
          'Fund ' +
            b +
            ' with 3 Circle Testnet USDC or opt into --exchange (at most 2 test XLM plus network fee).',
        )
      if (
        buyerFunds.line.room < quantity ||
        buyerFunds.spendable < priceLimit + 1000n ||
        sellerFunds.line.room < quantity
      )
        throw Error('Not enough balance or trustline capacity for this example')
      const horizon = 'https://horizon-testnet.stellar.org'
      const get = async (path) => {
        const response = await fetch(horizon + path, {
          signal: AbortSignal.timeout(15000),
          redirect: 'error',
        })
        if (!response.ok) throw Error('Testnet quote unavailable')
        return response.json()
      }
      if ((await get('/')).network_passphrase !== NETWORK) throw Error('Horizon network mismatch')
      const quotes = await get(
        '/paths/strict-receive?source_assets=native&destination_asset_type=credit_alphanum4&destination_asset_code=USDC&destination_asset_issuer=' +
          ISSUER +
          '&destination_amount=3',
      )
      if (
        !quotes._embedded.records.some(
          (q) =>
            q.source_asset_type === 'native' &&
            q.path.length === 0 &&
            q.destination_asset_type === 'credit_alphanum4' &&
            q.destination_asset_code === 'USDC' &&
            q.destination_asset_issuer === ISSUER &&
            parseAmount(q.destination_amount) === quantity &&
            parseAmount(q.source_amount) > 0n &&
            parseAmount(q.source_amount) <= priceLimit,
        )
      )
        throw Error('No direct Testnet quote within the cap')
    }
    await send(
      'exchange',
      buyer,
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: '2',
        destination: b,
        destAsset: asset,
        destAmount: '3',
        path: [],
      }),
      true,
    )
  }
  const preflight = async (action, sender, recipient, n) => {
    const [left, right, ledger] = await Promise.all([
      available(sender),
      available(recipient),
      server.getLatestLedger(),
    ])
    checkFunds(
      action,
      left,
      right,
      USDC,
      parseAmount(n),
      10000000n,
      BigInt(ledger.headerXdr.baseReserve),
    )
  }
  await checkDeployment()
  if (!log.tx.usdcBuy) await preflight('buy', b, m, '3')
  const id = await purchase('usdc', log.nonce, USDC, 3)
  await approve('usdc', id, 2)
  await capture('usdcApproved', id)
  if (!log.tx.return) await preflight('pay_part', m, b, '1')
  await send('return', merchant, part(id, log.part, 1))
  await capture('usdcPartial', id)
  if (!log.tx.finish) await preflight('pay_part', m, b, '1')
  await send('finish', merchant, part(id, log.last, 1))
  await capture('usdcComplete', id)
  const bundle = {
    version: 1,
    network: NETWORK,
    contract: CONTRACT,
    wasm: settings.wasm,
    captured: now(),
    issuer: ISSUER,
    asset: USDC,
    funding: log.tx.exchange?.capture,
    cases: [log.usdcApproved, log.usdcPartial, log.usdcComplete],
    transactions: ['usdcBuy', 'usdcApproval', 'return', 'finish'].map((label) => log.tx[label].capture),
    simulations: [],
  }
  const pins = usdcPins(bundle, settings.wasm)
  log.usdcPins = pins
  save()
  atomicWrite(circleFile, bundle)
  atomicWrite(path, { ...settings, ...pins })
  console.log('Saved Testnet USDC order', id)
  process.exit()
}
const partial = await purchase('p', log.nonce)
await approve('p', partial)
await send('p25', merchant, part(partial, log.part, 25))
await capture('partial', partial)
await send('other', merchant, new Contract(XLM).call('transfer', addr(m), addr(o), val(15)))
async function reject(type, key, n, code) {
  const tx = await build(merchant, part(partial, key, n))
  const r = await server.simulateTransaction(tx)
  if (!rpc.Api.isSimulationError(r) || !r.error.includes('Contract, #' + code + ')'))
    throw Error('Unexpected simulation: ' + JSON.stringify(r.error).slice(0, 400))
  const { order, state } = await readState(partial)
  if (order.paid !== 250000000n) throw Error('Paid total changed')
  log[type] = {
    type,
    code,
    ledger: r.latestLedger,
    observed: state.latestLedger,
    paid: order.paid.toString(),
    error: r.error.split('\n')[0],
    at: now(),
  }
  save()
  console.log(type, log[type])
}
await reject('DuplicatePart', log.part, 25, 8)
await reject('Overpay', log.over, 16, 9)
const complete = await purchase('c', log.second)
await approve('c', complete)
await capture('approved', complete)
await send('c25', merchant, part(complete, log.part, 25))
await capture('interim', complete)
await send('c15', merchant, part(complete, log.last, 15))
await capture('complete', complete)
const bundle = {
  version: 1,
  contract: CONTRACT,
  network: NETWORK,
  wasm: settings.wasm,
  captured: now(),
  cases: [log.partial, log.approved, log.interim, log.complete],
  simulations: [log.DuplicatePart, log.Overpay],
  transactions: Object.values(log.tx).map((t) => t.capture),
}
const file = fresh ? dir + 'example-' + partial + '.json' : manifest
if (existsSync(file)) throw Error('Existing evidence protected')
write(file, bundle)
if (!fresh)
  write(path, {
    ...settings,
    partial,
    complete,
    checksum: hex(hash(Buffer.from(JSON.stringify(bundle)))),
  })
if (fresh) renameSync(journal, '.local/completed-' + partial + '.json')
console.log('Saved', file, partial, complete)
