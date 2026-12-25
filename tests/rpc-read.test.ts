import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RPC, rpcCall } from '../src/chain'

const request = vi.fn<typeof fetch>()
const result = { latestLedger: 123 }
const success = () => Response.json({ jsonrpc: '2.0', id: 1, result })
const gateway = (status: number) => new Response(null, { status })

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', request.mockReset())
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it.each(['getNetwork', 'getLedgerEntries', 'getEvents', 'getTransaction'])(
  'retries %s once with the same request after a dropped connection',
  async (method) => {
    request.mockRejectedValueOnce(new TypeError('Load failed')).mockResolvedValueOnce(success())
    const outcome = rpcCall(method, { cursor: 'stable' })
    await vi.advanceTimersByTimeAsync(349)
    expect(request).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(request).toHaveBeenCalledTimes(2)
    await expect(outcome).resolves.toEqual(result)
    expect(request.mock.calls[1][1]?.signal).toBe(request.mock.calls[0][1]?.signal)
    for (const [url, options] of request.mock.calls) {
      expect(url).toBe(RPC)
      expect(options).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error' })
      expect(JSON.parse(String(options?.body))).toMatchObject({ method, params: { cursor: 'stable' } })
    }
  },
)

it.each([502, 503, 504])('recovers after HTTP %i on a ledger read', async (status) => {
  request.mockResolvedValueOnce(gateway(status)).mockResolvedValueOnce(success())
  const outcome = rpcCall('getLedgerEntries')
  await vi.advanceTimersByTimeAsync(349)
  expect(request).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1)
  expect(request).toHaveBeenCalledTimes(2)
  await expect(outcome).resolves.toEqual(result)
})

it('limits combined network and HTTP failures to two attempts', async () => {
  request
    .mockRejectedValueOnce(new TypeError('Load failed'))
    .mockResolvedValueOnce(gateway(503))
    .mockResolvedValueOnce(success())
  const checked = expect(rpcCall('getEvents')).rejects.toThrow(/503/)
  await vi.advanceTimersByTimeAsync(2000)
  await checked
  expect(request).toHaveBeenCalledTimes(2)
})

it('aborts immediately during the retry delay without another fetch', async () => {
  const controller = new AbortController()
  request.mockResolvedValueOnce(gateway(502)).mockResolvedValueOnce(success())
  const checked = expect(rpcCall('getTransaction', {}, controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  })
  await vi.advanceTimersByTimeAsync(100)
  controller.abort()
  await checked
  await vi.advanceTimersByTimeAsync(1000)
  expect(request).toHaveBeenCalledTimes(1)
})

it('defers to Retry-After on a gateway failure', async () => {
  const unavailable = new Response(null, { status: 503, headers: { 'Retry-After': '30' } })
  request.mockResolvedValueOnce(unavailable).mockResolvedValueOnce(success())
  const checked = expect(rpcCall('getNetwork')).rejects.toThrow(/503/)
  await vi.advanceTimersByTimeAsync(1000)
  await checked
  expect(request).toHaveBeenCalledTimes(1)
})

it('never retries HTTP rate limits, invalid JSON, failed body reads or RPC errors', async () => {
  const bodyError = success()
  vi.spyOn(bodyError, 'json').mockRejectedValue(new TypeError('Body unavailable'))
  for (const response of [
    gateway(429),
    gateway(500),
    new Response('{'),
    bodyError,
    Response.json({ error: { message: 'Bad request' } }),
    Response.json({}),
  ]) {
    request.mockReset().mockResolvedValueOnce(response).mockResolvedValueOnce(success())
    const checked = expect(rpcCall('getNetwork')).rejects.toThrow()
    await vi.advanceTimersByTimeAsync(1000)
    await checked
    expect(request).toHaveBeenCalledTimes(1)
  }
})

it.each(['sendTransaction', 'simulateTransaction', 'getLatestLedger'])(
  'does not retry %s on network or gateway failure',
  async (method) => {
    for (const failure of [new TypeError('Load failed'), gateway(502), gateway(503), gateway(504)]) {
      request.mockReset()
      if (failure instanceof Error) request.mockRejectedValueOnce(failure)
      else request.mockResolvedValueOnce(failure)
      request.mockResolvedValueOnce(success())
      const checked = expect(rpcCall(method)).rejects.toThrow()
      await vi.advanceTimersByTimeAsync(1000)
      await checked
      expect(request).toHaveBeenCalledTimes(1)
    }
  },
)
