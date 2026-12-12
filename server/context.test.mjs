import { test } from 'node:test'
import assert from 'node:assert/strict'
const day = 86400000
const now = Date.parse('2026-12-12T15:00:00Z')
const seconds = (n = 0) => (now - 15 * 3600000 - day * n) / 1000
const stamp = (n = 0) => new Date(seconds(n) * 1000).toISOString().slice(0, 10)

function fixture(url) {
  if (url.includes('coingecko'))
    return Response.json({
      data: {
        updated_at: seconds(),
        total_market_cap: { usd: 1234 },
        total_volume: { usd: 25 },
        market_cap_percentage: { btc: 60, eth: 18 },
        market_cap_change_percentage_24h_usd: -1,
      },
    })
  if (url.includes('alternative'))
    return Response.json({
      data: [
        { value: '0', timestamp: seconds() },
        { value: '18', timestamp: seconds(1) },
      ],
    })
  if (url.includes('stablecoin'))
    return Response.json([
      { date: seconds(7), totalCirculatingUSD: { peggedUSD: 100 } },
      { date: seconds(), totalCirculatingUSD: { peggedUSD: 90 } },
    ])
  if (url.includes('llama')) return Response.json([{ date: seconds(), tvl: 9000 }])
  if (url.includes('cboe'))
    return new Response(
      '<td>TOTAL PUT/CALL RATIO</td><td class="amount">0.82</td> "selectedDate":"' + stamp(1) + '"',
    )
  if (url.includes('xoomar'))
    return Response.json({
      data: ['IBIT', 'BITB', 'ETHW', 'ETHA', 'ARKB'].flatMap((ticker, i) =>
        [1, 2, 3, 4, 5, 6].map((n) => ({
          ticker,
          date: stamp(n),
          flowUsd: n === 1 && i === 2 ? null : String(i - 1),
          aumUsd: '42',
        })),
      ),
    })
  throw Error('Unexpected request')
}

test('keeps source clocks and zero sentiment, uses only complete ETF dates and shares in-flight results', async (t) => {
  t.mock.method(Date, 'now', () => now)
  const mock = t.mock.method(globalThis, 'fetch', async (url) => fixture(url))
  const { getContext } = await import('./context.mjs?fresh')
  const [a, b] = await Promise.all([getContext(), getContext()])
  assert.equal(a, b)
  assert.equal(a, await getContext())
  assert.equal(mock.mock.callCount(), 6)
  assert.deepEqual(a.errors, [])
  assert.equal(a.fear, 0)
  assert.equal(a.cap, 1234)
  assert.equal(a.btcShare, 60)
  assert.equal(a.putCall, 0.82)
  assert.equal(a.stableNet, -10)
  assert.equal(a.tvlChange, undefined)
  assert.equal(a.etfDate, stamp(2))
  assert.equal(a.etfFlow, 5)
  assert.equal(a.etf5, 25)
  assert.equal(a.funds[0].five, -5)
})

test('partial failures, invalid data and stale reporting dates never invent a neutral observation', async (t) => {
  t.mock.method(Date, 'now', () => now)
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('coingecko')) return fixture(url)
    if (url.includes('alternative'))
      return Response.json({
        data: [
          { value: null, timestamp: seconds() },
          { value: 80, timestamp: seconds(8) },
        ],
      })
    if (url.includes('cboe')) return new Response('<td>TOTAL PUT/CALL RATIO</td><td>0.92</td>')
    if (url.includes('llama')) throw new DOMException('slow', 'TimeoutError')
    return new Response('', { status: 429 })
  })
  const { getContext } = await import('./context.mjs?missing')
  const a = await getContext()
  assert.equal(a.errors.length, 5)
  assert.equal(a.cap, 1234)
  for (const key of ['fear', 'stable', 'putCall', 'tvl', 'etfFlow']) assert.equal(a[key], undefined)
})
