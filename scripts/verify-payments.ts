import assert from 'node:assert/strict'
import { coverage } from '../src/settlement/coverage'
import { pooledExample } from '../src/settlement/pooledExample'
import { pilotExample } from '../src/settlement/pilotExample'
import { readExport } from '../src/settlement/witness'
import { formatAmount } from '../src/chain'

async function verify() {
  const results = []
  for (const [name, sample, expected] of [
    ['Pooled wallet', pooledExample(true), ['3', '3', '1', '1']],
    ['Payments export', pilotExample(), ['36', '30', '6', '0']],
  ] as const) {
    const { entries, sender } = sample
    const result = await readExport(entries, AbortSignal.timeout(60000), true)
    assert(result.verified)
    assert.deepEqual(result.data, sample.data)
    const totals = coverage(entries, sender, result.data, result.skipped)
    assert(totals && totals.assets.length === 1)
    const a = totals.assets[0]
    assert.equal(a.code, 'XLM')
    assert.equal(a.issuer, '')
    assert.deepEqual([a.expected, a.sent, a.uncovered, a.outside].map(formatAmount), expected)
    results.push({
      name,
      publicTransaction: entries[0].hash,
      views: ['Horizon', 'Stellar RPC', 'local Testnet archive'],
      expected: formatAmount(a.expected),
      paid: formatAmount(a.sent),
      uncovered: formatAmount(a.uncovered),
      outside: formatAmount(a.outside),
      asset: a.code,
    })
  }
  console.log(JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2))
}
verify().catch(() => {
  console.error(
    'The live comparison was incomplete. Check API history, transaction evidence and the archived totals. Do not infer a payment failure.',
  )
  process.exitCode = 1
})
