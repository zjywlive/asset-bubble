import assert from 'node:assert/strict'
import test from 'node:test'
import { externalMarket } from './external.mjs'

const now = Date.now()
const asOf = new Date(now).toISOString()
const row = {
  id: 'AAPL',
  price: 100,
  source: 'Demo',
  at: asOf,
  changes: { '24H': 0 },
  times: [now - 1, now],
  history: [100, 100],
}
const snapshot = { asOf, assets: [row], errors: [] }
const secret = 'private-sample-token'
const failure = { message: '自定义行情源暂不可用' }

function setup(t, fetcher) {
  const env = { ...process.env }
  process.env.MARKET_FEED_URL = 'https://example.invalid/snapshot'
  process.env.MARKET_FEED_TOKEN = secret
  t.after(() => {
    for (const k of ['MARKET_FEED_URL', 'MARKET_FEED_TOKEN']) {
      if (env[k] === undefined) delete process.env[k]
      else process.env[k] = env[k]
    }
  })
  return t.mock.method(globalThis, 'fetch', fetcher)
}

test('unconfigured source is inert, rejects non-HTTP or credential-bearing URLs', async (t) => {
  const mock = setup(t, () => assert.fail())
  delete process.env.MARKET_FEED_URL
  assert.equal(await externalMarket(), null)
  for (const url of ['file:///test', 'https://a:b@example.invalid/', 'bad']) {
    process.env.MARKET_FEED_URL = url
    await assert.rejects(externalMarket(), failure)
  }
  assert.equal(mock.mock.callCount(), 0)
})

test('shares requests, limits time, strips raw diagnostics and preserves signed data', async (t) => {
  const mock = setup(t, async () =>
    Response.json({
      ...snapshot,
      errors: [secret],
      assets: [{ ...row, extra: secret, pe: -12, sessionVolume: 0 }],
    }),
  )
  const [a, b] = await Promise.all([externalMarket(), externalMarket()])
  assert.equal(a, b)
  assert.equal(mock.mock.callCount(), 1)
  const [url, options] = mock.mock.calls[0].arguments
  assert.equal(String(url), process.env.MARKET_FEED_URL)
  assert.equal(options.headers.authorization, 'Bearer ' + secret)
  assert.equal(options.redirect, 'error')
  assert.ok(options.signal instanceof AbortSignal)
  assert.equal(a.external, true)
  assert.deepEqual(a.assets, [{ ...row, source: '自定义 · Demo', pe: -12, sessionVolume: 0 }])
  assert.equal(a.errors.length, 1)
  assert.ok(!JSON.stringify(a).includes(secret))
})

test('rejects incomplete, duplicated, stale, inverted and future data without partial substitution', async (t) => {
  let doc
  setup(t, async () => Response.json(doc))
  for (doc of [
    { ...snapshot, assets: [] },
    { ...snapshot, assets: [row, row] },
    { ...snapshot, asOf: new Date(now + 3600000).toISOString() },
    ...[
      { id: 'UNKNOWN' },
      { price: '10' },
      { price: 0 },
      { source: secret },
      { at: new Date(now - 6 * 86400000).toISOString() },
      { at: new Date(now + 1).toISOString() },
      { times: [now, now] },
      { times: [now] },
      { history: [100, -10] },
      { changes: { '24H': -100 } },
      { changes: { '24H': null } },
      { iv: -1 },
      { intraday: { prices: [99], times: [now + 1] } },
      { candles: [{ time: now, open: 20, low: 5, high: 10, close: 8 }] },
      { id: 'BTC-PERP', currency: 'USD' },
      { id: 'XAU/CNY', currency: 'USD' },
    ].map((patch) => ({ ...snapshot, assets: [{ ...row, ...patch }] })),
  ])
    await assert.rejects(externalMarket(), failure)
})

test('masks network and parsing failures, bounds streamed bytes, and recovers', async (t) => {
  const mock = setup(t, async () => {
    throw Error(secret)
  })
  await assert.rejects(externalMarket(), failure)
  for (const response of [
    new Response(secret, { status: 401 }),
    new Response(secret),
    new Response('{}', { headers: { 'content-length': '5000000' } }),
    new Response(new Uint8Array(4 * 1024 * 1024 + 1)),
  ]) {
    mock.mock.mockImplementation(async () => response)
    await assert.rejects(externalMarket(), failure)
  }
  mock.mock.mockImplementation(async () => Response.json(snapshot))
  assert.equal((await externalMarket()).assets[0].id, 'AAPL')
})
