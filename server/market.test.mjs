import assert from 'node:assert/strict'
import test from 'node:test'

const HOUR = 3_600_000
const DAY = HOUR * 24
const now = Date.parse('2026-12-12T16:00Z')
const rowsFor = (url) => new URL(url).searchParams.get('symbols').split(',')
const response = (data) => Response.json(data)

function stock(symbol, time, offsets, close) {
  return {
    symbol,
    response: [
      {
        meta: { regularMarketPrice: 120, regularMarketChangePercent: 0, regularMarketTime: time / 1000 },
        timestamp: offsets.map((offset) => (time - offset) / 1000),
        indicators: { quote: [{ close }] },
      },
    ],
  }
}

test('keeps price units and aligned bars, ignores bad quotes, limits batches and shares concurrent requests', async (t) => {
  const { getMarket } = await import('./market.mjs?bars')
  t.mock.method(Date, 'now', () => now)
  let active = 0,
    peak = 0
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url) => {
    peak = Math.max(peak, ++active)
    await Promise.resolve()
    active--
    if (url.includes('nasdaq.com'))
      return response({ data: { table: { rows: [{ symbol: 'AAPL', marketCap: '1,000,000' }] } } })
    if (url.includes('yahoo.com')) {
      const result = []
      if (rowsFor(url).includes('AAPL')) {
        result.push(
          url.includes('interval=5m')
            ? stock('AAPL', now, [HOUR, HOUR / 2, 0], [80, null, 120])
            : stock('AAPL', now, [30 * DAY, 8 * DAY, 7 * DAY, DAY, 0], [60, 96, null, 120, 120]),
        )
        result.push(stock('NVDA', now - 6 * DAY, [0], [90]))
        result.push(stock('TSLA', now + DAY, [0], [99]))
      }
      return response({ spark: { result } })
    }
    if (url.includes('coingecko.com'))
      return response([
        {
          id: 'bitcoin',
          current_price: 100,
          market_cap: 1200,
          total_volume: 50,
          last_updated: new Date(now).toISOString(),
          price_change_percentage_1h_in_currency: 1.2,
          price_change_percentage_24h_in_currency: 0,
          price_change_percentage_1y_in_currency: -17.12,
        },
      ])
    if (url.includes('coinbase.com')) {
      const base = url.includes('XAU-USD') ? 'XAU' : 'XAG'
      return response({ data: { base, currency: 'USD', amount: url.includes('date=') ? '100' : '150' } })
    }
    if (url.includes('ticker/24hr'))
      return response([
        { symbol: 'BTCUSDT', closeTime: now, openPrice: '50', lastPrice: '75', quoteVolume: '220' },
      ])
    return response(
      [30 * DAY, 7 * DAY, HOUR, -HOUR].map((offset) => [0, '', '', '', '60', '', now - offset - 1]),
    )
  })
  const [result, concurrent] = await Promise.all([getMarket(), getMarket()])
  const count = fetchMock.mock.callCount()
  assert.equal(result, concurrent)
  assert.equal(await getMarket(), result)
  assert.equal(fetchMock.mock.callCount(), count)
  assert.ok(peak <= 6)
  const urls = fetchMock.mock.calls.map(({ arguments: [url, options] }) => {
    assert.ok(options.signal instanceof AbortSignal)
    if (url.includes('yahoo.com')) assert.ok(rowsFor(url).length <= 20)
    return url
  })
  assert.equal(new Set(urls).size, count)
  const byId = Object.fromEntries(result.assets.map((a) => [a.id, a]))
  assert.equal(byId.NVDA, undefined)
  assert.equal(byId.TSLA, undefined)
  assert.deepEqual(byId.AAPL.changes, { '1H': 50, '24H': 0, '7D': 25, '30D': 100 })
  assert.deepEqual(byId.AAPL.history, [60, 96, 120, 120])
  assert.deepEqual(byId.AAPL.intraday, { times: [now - HOUR, now], prices: [80, 120] })
  assert.equal(byId.AAPL.cap, 1_000_000)
  assert.equal(byId.BTC.volume, 50)
  assert.deepEqual(byId.BTC.changes, { '1H': 1.2, '24H': 0, '1Y': -17.12 })
  assert.equal(byId['BTC-PERP'].currency, 'USDT')
  assert.equal(byId['BTC-PERP'].volume, undefined)
  assert.deepEqual(byId['BTC-PERP'].changes, { '1H': 25, '24H': 50, '7D': 25, '30D': 25 })
  assert.deepEqual(byId['XAU/USD'].changes, { '24H': 50, '7D': 50, '30D': 50 })
  assert.deepEqual(byId['XAU/USD'].history, [])
})

test('rolls the actual option symbol after expiry, including December and skipped months', async (t) => {
  const { getMarket } = await import('./market.mjs?roll')
  let time
  t.mock.method(Date, 'now', () => time)
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (!url.includes('yahoo.com')) return new Response(null, { status: 503 })
    const tickers = rowsFor(url).filter((id) => /^AAPL\d{6}C00340000$/.test(id))
    return response({ spark: { result: tickers.map((id) => stock(id, time, [0], [120])) } })
  })
  for (const [date, expected] of [
    ['2026-12-18', '2026-12-18'],
    ['2026-12-19', '2027-01-15'],
    ['2027-01-15', '2027-01-15'],
    ['2027-01-16', '2027-02-19'],
    ['2027-05-02', '2027-05-21'],
  ]) {
    time = Date.parse(date + 'T19:00Z')
    const { assets } = await getMarket()
    assert.equal(assets.length, 1)
    assert.equal(assets[0].id, 'AAPL 340C')
    assert.equal(assets[0].expiry, expected)
  }
})

test('isolates provider failure, reports timeouts, and retries a failed refresh after one minute', async (t) => {
  const { getMarket } = await import('./market.mjs?outage')
  let time = now
  t.mock.method(Date, 'now', () => time)
  const f = t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('binance.com')) throw new DOMException('aborted', 'TimeoutError')
    if (url.includes('coinbase.com')) return new Response('not JSON')
    return new Response(null, { status: 429 })
  })
  const failed = await getMarket()
  assert.deepEqual(failed.assets, [])
  assert.ok(failed.errors.includes('Binance 超时'))
  assert.ok(failed.errors.includes('Coinbase 暂不可用'))
  assert.ok(failed.errors.includes('Yahoo Finance HTTP 429'))
  assert.equal(await getMarket(), failed)
  time += 61_000
  f.mock.mockImplementation(async (url) =>
    url.includes('yahoo.com') && rowsFor(url).includes('AAPL')
      ? response({ spark: { result: [stock('AAPL', time, [0], [120])] } })
      : new Response(null, { status: 503 }),
  )
  const recovered = await getMarket()
  assert.deepEqual(
    recovered.assets.map((q) => q.id),
    ['AAPL'],
  )
  assert.deepEqual(recovered.assets[0].changes, { '24H': 0 })
  assert.ok(recovered.errors.length)
})

test('annual window uses a trading-day baseline and samples old closes without losing recent ones', async (t) => {
  const { getMarket } = await import('./market.mjs?annual')
  t.mock.method(Date, 'now', () => now)
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (!url.includes('range=2y') || !rowsFor(url).includes('AAPL'))
      return new Response(null, { status: 503 })
    const result = [
      stock(
        'AAPL',
        now,
        [367, 364, 360, 350, 37, 31, 30, 29, 0].map((d) => d * DAY),
        [80, 81, 82, 83, 95, 96, 97, 98, 120],
      ),
      stock('MSFT', now, [375 * DAY, 60 * DAY, 0], [60, 80, 120]),
    ]
    return response({ spark: { result } })
  })
  const { assets } = await getMarket()
  const apple = assets.find((a) => a.id === 'AAPL')
  assert.equal(apple.changes['1Y'], 50)
  assert.deepEqual(apple.history, [82, 83, 96, 97, 98, 120])
  assert.deepEqual(
    apple.times,
    [360, 350, 31, 30, 29, 0].map((d) => now - d * DAY),
  )
  assert.equal(assets.find((a) => a.id === 'MSFT').changes['1Y'], undefined)
})

test('preserves market units, converts funding to percent and never treats USDT as USD', async (t) => {
  const { getMarket } = await import('./market.mjs?details')
  t.mock.method(Date, 'now', () => now)
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('yahoo.com') && rowsFor(url).includes('AAPL')) {
      const item = stock('AAPL', now, [HOUR, 0], [111, 120])
      Object.assign(item.response[0].meta, {
        exchangeName: 'NMS',
        regularMarketVolume: 123,
        currency: 'USD',
        regularMarketDayHigh: 122,
        regularMarketDayLow: 109,
        fiftyTwoWeekHigh: 180,
      })
      return response({ spark: { result: [item] } })
    }
    if (url.includes('/USDT-USD/'))
      return response({ data: { amount: '0.985', base: 'USDT', currency: 'USD' } })
    if (url.includes('/XAU-CNY/'))
      return response({ data: { amount: '25000', base: 'XAU', currency: 'CNY' } })
    if (url.includes('/premiumIndex'))
      return response([{ symbol: 'BTCUSDT', lastFundingRate: '-0.0001', time: now }])
    if (url.includes('/openInterest?symbol=BTCUSDT'))
      return response({ symbol: 'BTCUSDT', openInterest: '20', time: now })
    if (url.includes('/ticker/24hr'))
      return response([
        {
          symbol: 'BTCUSDT',
          lastPrice: '100',
          openPrice: '99',
          closeTime: now,
          highPrice: '102',
          lowPrice: '98',
        },
      ])
    if (url.includes('/klines?symbol=BTCUSDT'))
      return response(
        Array.from({ length: 24 }, (_, i) => {
          const start = Date.parse('2026-12-11') + i * HOUR
          return [start, 100, 110 + i, 90 - i, 101 + i, 5, start + HOUR - 1]
        }),
      )
    return new Response(null, { status: 503 })
  })
  const { assets } = await getMarket()
  const a = assets.find((x) => x.id === 'AAPL'),
    b = assets.find((x) => x.id === 'BTC-PERP')
  assert.equal(a.exchange, 'NASDAQ')
  assert.equal(a.high52, 180)
  assert.equal(a.sessionVolume, 123)
  assert.equal(a.turnoverUSD, 123 * 120)
  assert.equal(a.volume, undefined)
  assert.equal(b.oi, 1970)
  assert.equal(b.funding, -0.01)
  assert.equal(b.dayHigh, 102)
  assert.equal(b.dayLow, 98)
  assert.deepEqual(b.candles, [{ time: Date.parse('2026-12-11'), open: 100, high: 133, low: 67, close: 124 }])
  assert.equal(assets.find((x) => x.id === 'XAU/CNY').currency, 'CNY')
})

test('on-demand chart accepts catalog IDs only and drops incomplete, inverted or duplicate bars', async (t) => {
  const { getCandles } = await import('./market.mjs?ohlc')
  t.mock.method(Date, 'now', () => now)
  const f = t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('company_tickers')) return response({ 0: { cik_str: 320193, ticker: 'AAPL' } })
    if (url.includes('us-gaap/'))
      return response({
        cik: 320193,
        units: {
          'USD/shares': [
            { form: '10-K', start: '2025-09-25', end: '2026-09-24', filed: '2026-11-01', val: 8 },
            { form: '10-K', start: '2025-10-01', end: '2026-09-30', filed: '2026-12-31', val: 12 },
          ],
        },
      })
    if (url.includes('dei/'))
      return response({
        cik: 320193,
        units: { shares: [{ form: '10-Q', end: '2026-09-24', filed: '2026-11-01', val: 99998 }] },
      })
    assert.match(url, /chart\/AAPL\?interval=5m/)
    const chart = stock('AAPL', now, [DAY, HOUR, 0, 0, 0], [88, 100, 103, 111, 108]).response[0]
    chart.meta.symbol = 'AAPL'
    Object.assign(chart.indicators.quote[0], {
      open: [87, 102, 103, 110, 111],
      high: [88, 100, 104, 112, 115],
      low: [80, 94, null, 105, 101],
    })
    return response({ chart: { result: [chart] } })
  })
  for (const [id, period] of [
    ['AAPL', '2H'],
    ['AAPL', 'constructor'],
    ['../url', '24H'],
    ['XAU/CNY', '1H'],
  ]) {
    assert.equal((await getCandles(id, period)).candles.length, 0)
  }
  assert.equal(f.mock.callCount(), 0)
  const [hour, daily] = await Promise.all([getCandles('AAPL', '1H'), getCandles('AAPL', '24H')])
  assert.deepEqual(hour.candles, [{ time: now, open: 110, high: 112, low: 105, close: 111 }])
  assert.equal(daily.candles.length, 2)
  assert.equal(daily.shares, 99998)
  assert.equal(daily.pe, 15)
  assert.equal(daily.peFiscalEnd, '2026-09-24')
  assert.equal(f.mock.callCount(), 4)
  await getCandles('AAPL', '24H')
  assert.equal(f.mock.callCount(), 4)
})

test('a chart failure leaves the base quote endpoint independent', async (t) => {
  const { getCandles } = await import('./market.mjs?invalidbars')
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }))
  const result = await getCandles('MSFT', '30D')
  assert.deepEqual(result.candles, [])
  assert.ok(result.errors.length)
})
