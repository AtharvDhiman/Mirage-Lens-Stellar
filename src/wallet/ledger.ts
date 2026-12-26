import { Asset, Keypair, Networks, rpc, scValToNative, xdr } from '@stellar/stellar-sdk'
import {
  CONTRACT,
  NETWORK,
  RPC,
  ISSUER,
  USDC,
  XLM,
  readOrder,
  validParty,
  type Order,
  MAX as max,
  hex,
} from '../chain'

export const server = new rpc.Server(RPC, { timeout: 15000 })
export const usd = new Asset('USDC', ISSUER)
export { max, hex }
export const newId = () => hex(crypto.getRandomValues(new Uint8Array(32)))
export function orderId(text: string) {
  if (!/^[\da-f]{64}$/i.test(text)) throw Error('Enter the full 64-character order ID.')
  return text.toLowerCase()
}
export function requireAccount(address: string) {
  if (!validParty(address) || address === ISSUER)
    throw Error('Use a complete G account. Issuers, muxed and contract addresses are unsupported.')
}
export function unit(asset: string) {
  if (asset === XLM) return 'XLM'
  if (asset === USDC) return 'USDC'
  throw Error('Unknown Stellar asset or issuer.')
}

export function assertTestnet(passphrase: string) {
  if (NETWORK !== Networks.TESTNET || passphrase !== Networks.TESTNET)
    throw Error('Wrong network. Switch to Stellar Testnet, then reconnect.')
}

export async function network() {
  assertTestnet((await server.getNetwork()).passphrase)
}

export type Funds = {
  seq: bigint
  spendable: bigint
  room: bigint
  reserved: bigint
  line?: { spendable: bigint; room: bigint; authorized: boolean }
}

export function fundsOf(account: xdr.AccountEntry, base: bigint, line?: xdr.TrustLineEntry): Funds {
  const extension = account.ext.value
  const sponsorship = extension?.ext.value
  const reserved =
    BigInt(
      2 + account.numSubEntries + (sponsorship?.numSponsoring ?? 0) - (sponsorship?.numSponsored ?? 0),
    ) * base
  return {
    seq: account.seqNum,
    spendable: account.balance - reserved - (extension?.liabilities.selling ?? 0n),
    room: max - account.balance - (extension?.liabilities.buying ?? 0n),
    reserved,
    line: line && {
      spendable: line.balance - (line.ext.value?.liabilities.selling ?? 0n),
      room: line.limit - line.balance - (line.ext.value?.liabilities.buying ?? 0n),
      authorized: (line.flags & 1) === 1,
    },
  }
}

// Use the same RPC as the verifier. A missing ledger row differs from an RPC failure.
export async function loadFunds(address: string, base: bigint, minimumLedger = 0): Promise<Funds> {
  requireAccount(address)
  const accountId = Keypair.fromPublicKey(address).xdrAccountId()
  const acc = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }))
  const tl = xdr.LedgerKey.trustline(
    new xdr.LedgerKeyTrustLine({ accountId, asset: usd.toTrustLineXdrObject() }),
  )
  const { entries, latestLedger } = await server.getLedgerEntries(acc, tl)
  if (!Number.isSafeInteger(latestLedger) || latestLedger <= 0 || latestLedger < minimumLedger)
    throw Error('Balance data is stale. Refresh the account and review again.')
  const keys = [acc.toXdr('hex'), tl.toXdr('hex')]
  const found = new Map<string, xdr.LedgerEntryData>()
  for (const entry of entries) {
    const key = entry.key.toXdr('hex')
    if (!keys.includes(key) || found.has(key)) throw Error('Unexpected or repeated balance entry.')
    found.set(key, entry.val)
  }
  const a = found.get(keys[0])
  const t = found.get(keys[1])
  if (a?.type !== 'account')
    throw Error('Account unavailable. Both parties need funded Testnet accounts.')
  // Match the contents to the requested owner and issued asset as well as the lookup key.
  const owner = accountId.toXdr('hex')
  if (a.value.accountId.toXdr('hex') !== owner) throw Error('Unexpected balance owner.')
  if (
    t &&
    (t.type !== 'trustline' ||
      t.value.accountId.toXdr('hex') !== owner ||
      t.value.asset.toXdr('hex') !== usd.toTrustLineXdrObject().toXdr('hex'))
  )
    throw Error('Unexpected USDC ledger response.')
  return fundsOf(a.value, base, t?.value)
}

export async function available(address: string) {
  await network()
  const { headerXdr, sequence } = await server.getLatestLedger()
  return loadFunds(address, BigInt(headerXdr.baseReserve), sequence)
}

export type Action = 'buy' | 'approve_refund' | 'pay_part' | 'trust'
export function checkFunds(
  action: Action,
  sender: Funds,
  receiver: Funds | undefined,
  asset: string,
  amount: bigint,
  fee: bigint,
  base: bigint,
) {
  unit(asset)
  if (fee <= 0n || base <= 0n) throw Error('Invalid network reserve or fee.')
  if (sender.spendable < fee) throw Error('Insufficient free XLM for the network fee.')
  if (action === 'trust') {
    if (sender.line) throw Error('This USDC trustline already exists. Its limit will stay unchanged.')
    if (sender.spendable < base + fee)
      throw Error('Insufficient XLM to reserve a trustline and pay its fee.')
    return
  }
  if (!receiver || receiver.spendable < 0n)
    throw Error('Check the other account’s reserve and liabilities.')
  if (asset === USDC) {
    if (!sender.line)
      throw Error('Your USDC trustline is missing. Review the separate trustline action.')
    if (!receiver.line) throw Error('The other party must add a USDC trustline first.')
    if (!sender.line.authorized || !receiver.line.authorized)
      throw Error('Both USDC trustlines need issuer authorization.')
  }
  if (action === 'approve_refund') return // An approval has no transfer.
  const balance = asset === XLM ? sender.spendable - fee : sender.line!.spendable
  const room = asset === XLM ? receiver.room : receiver.line!.room
  if (balance < amount)
    throw Error('Insufficient spendable ' + unit(asset) + ' after reserves, offers and fees.')
  if (room < amount) throw Error('The recipient’s account or trustline limit would be exceeded.')
}

export function status(order: Order) {
  if (!order.approved) return 'Purchased'
  if (order.approved === order.paid) return 'Refunded'
  return order.paid ? 'Partial' : 'Approved'
}

export type Window = { start: number; end: number; oldest: number; cursor?: string }
export async function recent(merchant: string, page?: Window) {
  await network()
  if (merchant) requireAccount(merchant)
  if (!page) {
    const { latestLedger, oldestLedger } = await server.getHealth()
    page = {
      start: Math.max(oldestLedger, latestLedger - 7999),
      end: latestLedger + 1,
      oldest: oldestLedger,
    }
  }
  const { start, end, oldest, cursor } = page
  const limit = 12
  const response = await server.getEvents({
    filters: [{ type: 'contract', contractIds: [CONTRACT] }],
    limit,
    ...(cursor ? { cursor } : { startLedger: start, endLedger: end }),
  })
  const ids = new Set<string>()
  for (const event of response.events) {
    if (event.ledger < start || event.ledger >= end || event.contractId?.contractId() !== CONTRACT)
      continue
    const [kind, id] = event.topic
    if (
      !kind ||
      id?.type !== 'scvBytes' ||
      !['purchase', 'approval', 'refund'].includes(scValToNative(kind))
    )
      continue
    if (merchant && scValToNative(event.value)?.merchant !== merchant) continue
    ids.add(orderId(hex(id.value.value)))
  }
  const next =
    response.events.length >= limit && response.cursor && response.cursor !== cursor
      ? { ...page, cursor: response.cursor }
      : start > oldest
        ? { start: Math.max(oldest, start - 8000), end: start, oldest }
        : undefined
  const rows: Order[] = []
  let unavailable = 0
  for (const id of ids) {
    try {
      const row = await readOrder(id)
      if (row.id === id && (!merchant || row.merchant === merchant)) rows.push(row)
    } catch {
      unavailable++
    }
  }
  return { rows, next, unavailable, start, end }
}
