import { Asset, StrKey, hash } from '@stellar/stellar-sdk'
import { CONTRACT, ISSUER, NETWORK, USDC, hex, isId, type Order } from '../src/chain'
import { assertSuccess, replay, type Bundle, type Capture } from '../src/verify'

type Trustlines = { version: number; transactions: Capture[] }
type Pins = { usdc: string; usdcChecksum: string }
const line = new Asset('USDC', ISSUER).toTrustLineXdrObject().toXDR('base64')

export function checkTrustlines(lines: Trustlines, order: Pick<Order, 'buyer' | 'merchant' | 'ledger'>) {
  const parties = new Set([order.buyer, order.merchant])
  if (lines.version !== 1 || lines.transactions?.length !== 2 || parties.size !== 2)
    throw Error('Expected exactly two USDC trustline captures')
  for (const capture of lines.transactions) {
    const { tx, changes } = assertSuccess(capture)
    const op = tx.operations[0]
    if (
      !parties.delete(tx.source) ||
      (op.source ?? tx.source) !== tx.source ||
      op.type !== 'changeTrust' ||
      !(op.line instanceof Asset) ||
      op.line.contractId(NETWORK) !== USDC ||
      op.limit !== '1000.0000000' ||
      !Number.isSafeInteger(capture.ledger) ||
      capture.ledger <= 0 ||
      (order.ledger !== undefined && capture.ledger > order.ledger)
    )
      throw Error('Trustline does not match the seeded Circle asset, parties or purchase ledger')
    const matching = changes.filter((change) => {
      if (change.type !== 'ledgerEntryCreated' && change.type !== 'ledgerEntryUpdated') return false
      const { data, lastModifiedLedgerSeq } = change.value
      return (
        data.type === 'trustline' &&
        lastModifiedLedgerSeq === capture.ledger &&
        data.value.asset.toXDR('base64') === line &&
        StrKey.encodeEd25519PublicKey(data.value.accountId.ed25519.toXdrObject()) === tx.source &&
        data.value.limit === 10000000000n
      )
    })
    if (matching.length !== 1) throw Error('Missing or inconsistent USDC trustline change')
  }
  return lines.transactions
}

// Before publishing or recovering pins, check the saved facts independently of
// the deployment metadata that may still be awaiting its final atomic rename.
export function usdcPins(bundle: Bundle, wasm: string) {
  const usdc = bundle.cases[0]?.id
  if (
    bundle.version !== 1 ||
    bundle.network !== NETWORK ||
    bundle.contract !== CONTRACT ||
    bundle.wasm !== wasm ||
    bundle.issuer !== ISSUER ||
    bundle.asset !== USDC ||
    !isId(usdc) ||
    bundle.cases.length !== 3 ||
    bundle.cases.some((c) => c.id !== usdc)
  )
    throw Error('USDC capture belongs to a different deployment, issuer or order')
  const { order, errors } = replay(bundle, 2)
  if (errors.length || order.asset !== USDC) throw Error('Inconsistent USDC evidence')
  return { usdc, usdcChecksum: hex(hash(Buffer.from(JSON.stringify(bundle)))) }
}

export function matchPins(actual: Pins, expected?: Partial<Pins>) {
  if (actual.usdc !== expected?.usdc || actual.usdcChecksum !== expected?.usdcChecksum)
    throw Error(
      'USDC evidence mismatch. Restore the corresponding deployment metadata or original seed journal.',
    )
}
