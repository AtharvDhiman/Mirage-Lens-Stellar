import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'
import { replayVarial } from '../scripts/verify-varial'

it('checks the four archived extension transactions and exact fees without network access', () => {
  const fetch = vi.fn(() => {
    throw Error('Replay attempted a network call')
  })
  vi.stubGlobal('fetch', fetch)
  try {
    const result = replayVarial()
    expect(result.returned).toBe(1000000000n)
    expect(result.remaining).toBe(0n)
    expect(result.fees).toEqual([410857n, 764180n])
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})

it('rejects a copied receipt, altered storage and excessive input before decoding', () => {
  const archive = JSON.parse(readFileSync('evidence/varial/archive.json', 'utf8'))
  const duplicate = {
    ...archive,
    transactions: [...archive.transactions.slice(0, 3), archive.transactions[2]],
  }
  expect(() => replayVarial(JSON.stringify(duplicate))).toThrow('differs')
  archive.state.entries[1].xdr = archive.state.entries[2].xdr
  expect(() => replayVarial(JSON.stringify(archive))).toThrow('differs')
  expect(() => replayVarial(' '.repeat(500001))).toThrow('size limit')
})
