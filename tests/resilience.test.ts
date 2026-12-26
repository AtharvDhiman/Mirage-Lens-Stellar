import { afterEach, expect, it, vi } from 'vitest'
import { NETWORK, RpcBackoff, rpcCall } from '../src/chain'
import { live } from '../src/verify'
import { cases, transactions } from '../evidence/testnet/bundle.json'
import { inst } from '../evidence/testnet/deployment.json'

const { id, state } = cases[3]

// Use the application's real fetch transport against a recorded full refund.
// Only the timing or availability of individual reads changes.
function serve(intercept: (method: string, signal: AbortSignal) => Promise<Response | void>) {
  const methods: string[] = []
  vi.stubGlobal('fetch', async (_url: string, options: RequestInit) => {
    const { method, params } = JSON.parse(String(options.body))
    methods.push(method)
    const fault = await intercept(method, options.signal!)
    if (fault) return fault
    const ok = (result: unknown) => Response.json({ jsonrpc: '2.0', id: 1, result })
    switch (method) {
      case 'getNetwork':
        return ok({ passphrase: NETWORK })
      case 'getLedgerEntries':
        if (params.keys[0] === inst.entries[0].key) return ok(inst)
        return ok({ ...state, entries: state.entries.filter((e) => params.keys.includes(e.key)) })
      case 'getEvents':
        return ok({
          events: transactions
            .filter((t) => t.ledger === params.startLedger)
            .map((t) => ({ ledger: t.ledger, txHash: t.hash })),
        })
      case 'getTransaction':
        return ok(transactions.find((t) => t.hash === params.hash))
      default:
        throw Error('Unexpected RPC method')
    }
  })
  return methods
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it.each([
  ['getEvents', 429, undefined, 'retry later'],
  ['getTransaction', 429, '1', 'retry in 1 second'],
  ['getEvents', 503, '30', 'retry in 30 seconds'],
  ['getTransaction', 503, 'invalid header', 'retry later'],
] as const)(
  'stops the entire lookup after %s encounters HTTP %i',
  async (stage, status, after, hint) => {
    let seen = 0
    const methods = serve(async (method) => {
      if (method === stage && ++seen === 2)
        return new Response(null, { status, headers: after ? { 'Retry-After': after } : undefined })
    })
    const failure = live(id)
    await expect(failure).rejects.toBeInstanceOf(RpcBackoff)
    await expect(failure).rejects.toThrow('Testnet HTTP ' + status + ' · ' + hint)
    expect(seen).toBe(2)
    expect(methods.at(-1)).toBe(stage)
    expect(methods.filter((m) => m === 'getNetwork')).toHaveLength(1)
  },
)

it('keeps checking other receipts on an isolated failure while withholding the totals', async () => {
  let seen = 0
  serve(async (method) => {
    if (method === 'getTransaction' && ++seen === 2) return new Response(null, { status: 500 })
  })
  const { report } = await live(id)
  expect(seen).toBe(4)
  expect(report.errors.join(' ')).toContain('HTTP 500')
  expect(report.checked).toBe(400000000n)
  expect(report.remaining).toBeNull()
  expect(report.returned).toBeNull()
})

it('shares 90 seconds across reads that each take less than 20 seconds', async () => {
  vi.useFakeTimers()
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    const c = new AbortController()
    setTimeout(() => c.abort(new DOMException('Deadline reached', 'TimeoutError')), ms)
    return c.signal
  })
  const methods = serve(async (_method, signal) => {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 14000)
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer)
          reject(signal.reason)
        },
        { once: true },
      )
    })
  })
  const checked = expect(live(id, [], new AbortController().signal)).rejects.toMatchObject({
    name: 'TimeoutError',
  })
  await vi.advanceTimersByTimeAsync(89999)
  expect(methods).toHaveLength(7)
  await vi.advanceTimersByTimeAsync(1)
  await checked
  await vi.advanceTimersByTimeAsync(90000)
  expect(methods).toHaveLength(7)
})

it('rejects a late response body when the caller cancels during parsing', async () => {
  const c = new AbortController()
  const response = Response.json({})
  vi.spyOn(response, 'json').mockImplementation(async () => {
    c.abort()
    return { jsonrpc: '2.0', id: 1, result: { passphrase: NETWORK } }
  })
  serve(async () => response)
  await expect(rpcCall('getNetwork', undefined, c.signal)).rejects.toMatchObject({ name: 'AbortError' })
})
