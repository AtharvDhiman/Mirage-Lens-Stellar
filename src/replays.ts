import { replay, validateBundle } from './verify'
import raw from '../evidence/testnet/bundle.json'
import circle from '../evidence/testnet/usdc.json'

export function prepareReplay(text: string) {
  const source = validateBundle(text)
  const cases = source.cases.map((_, i) => replay(source, i))
  if (cases.some((c) => c.errors.length)) throw Error('Replay evidence is inconsistent')
  return { source, cases }
}
export const xlmReplay = prepareReplay(JSON.stringify(raw))
export const usdcReplay = prepareReplay(JSON.stringify(circle))
