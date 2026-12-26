import { replay, validateBundle } from './verify'

export function prepareReplay(text: string) {
  const source = validateBundle(text)
  const cases = source.cases.map((_, i) => replay(source, i))
  if (cases.some((c) => c.errors.length)) throw Error('Replay evidence is inconsistent')
  return { source, cases }
}
