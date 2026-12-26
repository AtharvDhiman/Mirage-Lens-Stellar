import { isId, validParty, XLM, formatAmount as fmt } from './chain'
import { byHash, live } from './verify'
import { publicTransaction } from './scan/reference'

export { Case, Demo } from './Case'
export { prepareReplay } from './replays'

export async function findOrder(input: string, hash: boolean, signal: AbortSignal) {
  signal.throwIfAborted()
  let id = input.trim()
  const tx = publicTransaction(id)
  if (tx && (hash || id.startsWith('https://'))) {
    id = tx
    hash = true
  }
  if (id.includes('#/verify/')) {
    const url = new URL(id, location.href)
    if (url.origin !== location.origin || url.pathname !== location.pathname || url.search)
      throw Error('Use a receipt link from this app.')
    id = url.hash.slice('#/verify/'.length)
    hash = false
  }
  if (!isId(id)) throw Error('Enter a 64-character lowercase hexadecimal reference.')
  const refs: string[] = []
  if (hash) {
    const p = await byHash(id, signal)
    refs.push(id)
    if (!p.id)
      throw Error(
        'Unlinked transfer · ' +
          fmt(p.amount) +
          (p.asset === XLM ? ' XLM to ' : ' USDC to ') +
          p.to +
          '. No Mirage Lens order invocation.',
      )
    id = p.id
  }

  const result = await live(id, refs, signal)
  const buyer = result.report.order.buyer
  return { observation: result, buyer: validParty(buyer) ? buyer : undefined }
}
