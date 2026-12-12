// Public market snapshots. No browser-supplied symbols, URLs, or credentials.
import catalog from '../src/catalog.json' with { type: 'json' }

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const valid = (n) => Number.isFinite(n) && n > 0
const day = (ms) => new Date(ms).toISOString().slice(0, 10)
const change = (price, base) => (price / base - 1) * 100
const aliases = {
  'BRK.B': 'BRK-B',
  WTI: 'CL=F',
  BRENT: 'BZ=F',
  DXY: 'DX-Y.NYB',
  US10Y: '^TNX',
  US30Y: '^TYX',
  US5Y: '^FVX',
  VIX: '^VIX',
  SUI: 'SUI20947-USD',
  UNI: 'UNI7083-USD',
  HYPE: 'HYPE32196-USD',
  PEPE: 'PEPE24478-USD',
  TON: 'GRAM-USD',
  TAO: 'TAO22974-USD',
  ARB: 'ARB11841-USD',
  POL: 'POL28321-USD',
  APT: 'APT21794-USD',
  SKY: 'SKY33038-USD',
  MORPHO: 'MORPHO34104-USD',
}
// Tickers can identify unrelated projects. Pin the CoinGecko IDs rather than searching symbols.
const coinIds = {
  BTC: 'bitcoin',
  ETH: 'ethereum',
  SOL: 'solana',
  BNB: 'binancecoin',
  XRP: 'ripple',
  ADA: 'cardano',
  AVAX: 'avalanche-2',
  SUI: 'sui',
  TRX: 'tron',
  DOT: 'polkadot',
  LTC: 'litecoin',
  GRAM: 'the-open-network',
  TON: 'the-open-network',
  LINK: 'chainlink',
  UNI: 'uniswap',
  AAVE: 'aave',
  HYPE: 'hyperliquid',
  DOGE: 'dogecoin',
  SHIB: 'shiba-inu',
  PEPE: 'pepe',
  ZEC: 'zcash',
  XMR: 'monero',
  XLM: 'stellar',
  BCH: 'bitcoin-cash',
  NEAR: 'near',
  HBAR: 'hedera-hashgraph',
  TAO: 'bittensor',
  PAXG: 'pax-gold',
  ENA: 'ethena',
  ONDO: 'ondo-finance',
  SKY: 'sky',
  MORPHO: 'morpho',
  ALGO: 'algorand',
  ICP: 'internet-computer',
  ETC: 'ethereum-classic',
  ARB: 'arbitrum',
  POL: 'polygon-ecosystem-token',
  KAS: 'kaspa',
  RENDER: 'render-token',
  ATOM: 'cosmos',
  DASH: 'dash',
  FIL: 'filecoin',
  APT: 'aptos',
  OP: 'optimism',
  ENS: 'ethereum-name-service',
}
const perpetual = (id) => id.replace(/^TON-/, 'GRAM-').replace(/-PERP$/, 'USDT')

// Keep the catalog strike, then roll into the nearest monthly third Friday.
// Only an actual quote for this exact contract is eligible (holidays may skip it).
function expiryFor(expiry, now) {
  if (expiry >= day(now)) return expiry
  const current = new Date(now)
  const thirdFriday = (month) => {
    const start = Date.UTC(current.getUTCFullYear(), month, 1)
    const offset = (5 - new Date(start).getUTCDay() + 7) % 7
    return day(start + (14 + offset) * DAY)
  }
  const month = current.getUTCMonth()
  const candidate = thirdFriday(month)
  return candidate >= day(now) ? candidate : thirdFriday(month + 1)
}

function symbolOf({ id, kind, expiry, yahoo }) {
  if (yahoo) return yahoo
  if (aliases[id]) return aliases[id]
  if (kind === 'stock') return id
  if (kind === 'crypto') return id + '-USD'
  if (kind === 'forex' && /^[A-Z]{3}\/[A-Z]{3}$/.test(id)) return id.replace('/', '') + '=X'
  if (kind === 'option' && /^\d{4}-\d\d-\d\d$/.test(expiry)) {
    const match = /^([A-Z]+) (\d+(?:\.\d+)?)([CP])$/.exec(id)
    if (!match) return
    const [, ticker, strike, side] = match
    return (
      ticker +
      expiry.slice(2).replaceAll('-', '') +
      side +
      String(Math.round(Number(strike) * 1000)).padStart(8, '0')
    )
  }
}

// Yahoo timestamps identify bars. Don't shift closes when a trading interval is missing.
function bars(record) {
  const close = record?.indicators?.quote?.[0]?.close
  return (record?.timestamp ?? [])
    .map((seconds, index) => [seconds * 1000, close?.[index]])
    .filter(([time, price]) => valid(time) && valid(price))
}

function validBar({ time, open, high, low, close }) {
  return (
    [time, open, high, low, close].every(valid) &&
    high >= Math.max(open, close) &&
    low <= Math.min(open, close)
  )
}

function range(asset, high, low) {
  if (valid(high) && valid(low) && low <= high) {
    asset.dayHigh = high
    asset.dayLow = low
  }
}

function marketDetails(asset, meta, kind) {
  const venues = {
    NMS: 'NASDAQ',
    NGM: 'NASDAQ',
    NCM: 'NASDAQ',
    NYQ: 'NYSE',
    PCX: 'NYSE Arca',
    CCY: 'FX',
    CCC: 'CRYPTO',
    OPR: 'OPRA',
    NYM: 'NYMEX',
    NYB: 'ICE',
    CGI: 'CBOE',
  }
  asset.exchange = venues[meta.exchangeName] ?? meta.fullExchangeName ?? meta.exchangeName
  if (valid(meta.fiftyTwoWeekHigh)) asset.high52 = meta.fiftyTwoWeekHigh
  if (asset.dayHigh == null) range(asset, meta.regularMarketDayHigh, meta.regularMarketDayLow)
  if ((kind === 'stock' || kind === 'option') && valid(meta.regularMarketVolume)) {
    asset.sessionVolume = meta.regularMarketVolume
    if (kind === 'stock' && meta.currency === 'USD') asset.turnoverUSD = asset.sessionVolume * asset.price
  }
}

function series(points) {
  return { times: points.map((p) => p[0]), prices: points.map((p) => p[1]) }
}

function baseline(points, cutoff, tolerance) {
  return points.findLast(([time]) => time <= cutoff && cutoff - time <= tolerance)?.[1]
}

function quote(id, source, price, time, changes, daily = [], intra = []) {
  if (!valid(price) || !valid(time) || time > Date.now() + 5 * MINUTE || time < Date.now() - 5 * DAY) return
  // Keep each recent bar and the final available close per earlier seven-day bucket.
  const sampled = new Map()
  for (const point of daily) {
    const age = time - point[0]
    if (age < 0 || age > 365 * DAY) continue
    const key = age <= 30 * DAY ? point[0] : -Math.ceil((age - 30 * DAY) / (7 * DAY))
    sampled.set(key, point)
  }
  const dailySeries = series([...sampled.values()])
  const asset = {
    id,
    source,
    price,
    at: new Date(time).toISOString(),
    changes,
    times: dailySeries.times,
    history: dailySeries.prices,
  }
  if (intra.length > 1) asset.intraday = series(intra)
  return asset
}

function yahooQuote(id, daily, intra) {
  const meta = intra?.meta ?? daily?.meta
  const time = meta?.regularMarketTime * 1000
  const price = meta?.regularMarketPrice
  if (!valid(time) || !valid(price)) return
  const history = bars(daily)
  const minutes = bars(intra).filter(([t]) => t <= time)
  const changes = {}
  const hour = baseline(minutes, time - HOUR, 10 * MINUTE)
  if (valid(hour)) changes['1H'] = change(price, hour)
  if (Number.isFinite(meta.regularMarketChangePercent)) changes['24H'] = meta.regularMarketChangePercent
  for (const days of [7, 30, 365]) {
    // Compare the last trading day on or before the UTC target date, including holidays.
    const target = Date.parse(day(time - days * DAY)) + DAY - 1
    const base = baseline(history, target, 5 * DAY)
    if (valid(base)) changes[days === 365 ? '1Y' : days + 'D'] = change(price, base)
  }
  return quote(id, 'Yahoo Finance', price, time, changes, history, minutes)
}

function cryptoQuote(id, coin, daily, intra) {
  const changes = {}
  for (const period of ['1H', '24H', '7D', '30D', '1Y']) {
    const pct = coin?.['price_change_percentage_' + period.toLowerCase() + '_in_currency']
    if (Number.isFinite(pct)) changes[period] = pct
  }
  const time = Date.parse(coin?.last_updated)
  const item = quote(
    id,
    'CoinGecko',
    coin?.current_price,
    time,
    changes,
    bars(daily),
    bars(intra).filter(([t]) => t <= time),
  )
  if (!item) return
  if (valid(coin.market_cap)) item.cap = coin.market_cap
  if (valid(coin.total_volume)) item.volume = coin.total_volume
  if (valid(coin.circulating_supply)) item.shares = coin.circulating_supply
  range(item, coin.high_24h, coin.low_24h)
  if (item.history.length || item.intraday) item.source += ' / Yahoo Finance'
  return item
}

function futureQuote(id, ticker, candles, funding, interest, usd) {
  if (!ticker) return
  const price = Number(ticker.lastPrice)
  const time = ticker.closeTime
  const hours = (candles ?? [])
    .map((row) => [row[6], Number(row[4])])
    .filter(([t, p]) => valid(t) && valid(p) && t <= time)
  const changes = {}
  if (valid(Number(ticker.openPrice))) changes['24H'] = change(price, Number(ticker.openPrice))
  for (const [period, offset] of [
    ['1H', HOUR],
    ['7D', 7 * DAY],
    ['30D', 30 * DAY],
  ]) {
    const base = baseline(hours, time - offset + HOUR / 2, HOUR)
    if (base) changes[period] = change(price, base)
  }
  const daily = hours.filter(([t]) => (t + 1) % DAY === 0)
  const intra = hours.filter(([t]) => t >= time - DAY)
  const item = quote(id, 'Binance Futures', price, time, changes, daily, intra)
  if (!item) return
  item.currency = 'USDT'
  item.exchange = 'Binance'
  range(item, Number(ticker.highPrice), Number(ticker.lowPrice))
  if (Number.isFinite(funding)) item.funding = funding * 100
  if (valid(interest) && valid(usd)) {
    item.oi = interest * price * usd
    item.source += ' / Coinbase 汇率'
  }
  // Aggregate only complete UTC days from closed one-hour candles.
  const days = new Map()
  const recent = []
  for (const [start, o, h, l, c, , end] of candles ?? []) {
    const bar = { time: start, open: Number(o), high: Number(h), low: Number(l), close: Number(c) }
    if (!validBar(bar) || end > time || end - start !== HOUR - 1) continue
    const key = day(start)
    if (!days.has(key)) days.set(key, [])
    days.get(key).push(bar)
    if (end > time - DAY) recent.push(bar)
  }
  item.intradayCandles = recent
  item.candles = [...days.values()]
    .filter((rows) => rows.length === 24)
    .map((rows) => ({
      time: rows[0].time,
      open: rows[0].open,
      close: rows.at(-1).close,
      high: Math.max(...rows.map((r) => r.high)),
      low: Math.min(...rows.map((r) => r.low)),
    }))
  return item
}

function metalQuote(id, samples) {
  const current = samples[0]
  if (!current) return
  const changes = {}
  for (const days of [1, 7, 30]) {
    const base = samples[days]?.price
    if (valid(base)) changes[days === 1 ? '24H' : days + 'D'] = change(current.price, base)
  }
  // The three historical reference prices aren't a continuous daily series.
  const item = quote(id, 'Coinbase', current.price, current.time, changes)
  if (item) {
    item.currency = id.split('/')[1]
    item.exchange = id.startsWith('XAU') ? 'GOLD' : 'SILVER'
  }
  return item
}

const cache = new Map()

async function fetchData(url, ttl, signal, receive) {
  const stored = cache.get(url)
  if (stored && stored.expires > Date.now()) return receive(stored.data)
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
    headers: { 'user-agent': 'AssetBubble/1.0', accept: 'application/json' },
  })
  if (!response.ok) {
    await response.body?.cancel()
    throw Error('HTTP ' + response.status)
  }
  const data = await response.json()
  const result = receive(data)
  if (ttl) cache.set(url, { data, expires: Date.now() + ttl })
  return result
}

async function loadMarket() {
  const now = Date.now()
  for (const [url, item] of cache) if (item.expires <= now) cache.delete(url)
  const signal = AbortSignal.timeout(8000)
  const errors = new Set()
  const tasks = []
  const schedule = (label, url, receive, ttl = 0) => {
    tasks.push(async () => {
      try {
        if (signal.aborted) throw signal.reason
        await fetchData(url, ttl, signal, receive)
      } catch (error) {
        errors.add(
          label +
            ' ' +
            (error.name === 'TimeoutError'
              ? '超时'
              : /^HTTP \d+$/.test(error.message)
                ? error.message
                : '暂不可用'),
        )
      }
    })
  }

  const daily = new Map(),
    intra = new Map(),
    coins = new Map(),
    futures = new Map(),
    candles = new Map(),
    metals = new Map()
  const caps = new Map()
  const funding = new Map(),
    interest = new Map()
  let usd
  const instruments = catalog.map((item) =>
    item.kind === 'option' ? { ...item, expiry: expiryFor(item.expiry, now) } : item,
  )
  const symbols = new Map(instruments.map((item) => [item.id, symbolOf(item)]))
  const tickers = Array.from(new Set([...symbols.values()].filter(Boolean)))
  const spot = catalog
    .filter((a) => a.kind === 'crypto')
    .map((a) => coinIds[a.id])
    .filter(Boolean)
  const perps = catalog.filter((a) => a.kind === 'perp').map((a) => perpetual(a.id))

  schedule(
    'Nasdaq 市值',
    'https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=1000&offset=0',
    ({ data }) => {
      for (const row of data.table.rows) {
        const cap = Number(String(row.marketCap).replaceAll(',', ''))
        if (valid(cap)) caps.set(row.symbol.replace('/', '.'), cap)
      }
      if (!caps.size) throw Error()
    },
    HOUR,
  )
  if (spot.length)
    schedule(
      'CoinGecko',
      'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=' +
        spot.join(',') +
        '&price_change_percentage=1h,24h,7d,30d,1y',
      (rows) => {
        for (const row of rows) if (row?.id) coins.set(row.id, row)
        if (!coins.size) throw Error()
      },
    )
  if (perps.length)
    schedule('Binance', 'https://fapi.binance.com/fapi/v1/ticker/24hr', (rows) => {
      for (const row of rows) if (perps.includes(row?.symbol)) futures.set(row.symbol, row)
      if (!futures.size) throw Error()
    })

  for (let i = 0; i < tickers.length; i += 20) {
    const batch = tickers
      .slice(i, i + 20)
      .map(encodeURIComponent)
      .join(',')
    const url = 'https://query1.finance.yahoo.com/v7/finance/spark?symbols=' + batch
    for (const [store, params, ttl] of [
      [daily, '&range=2y&interval=1d', 15 * MINUTE],
      [intra, '&range=1d&interval=5m', 0],
    ]) {
      schedule(
        'Yahoo Finance',
        url + params,
        ({ spark }) => {
          if (!spark?.result?.length) throw Error()
          for (const row of spark.result) if (row?.response?.[0]?.meta) store.set(row.symbol, row.response[0])
        },
        ttl,
      )
    }
  }
  // Schedule the 20-symbol batches before single-pair metal history.
  for (const { id, kind } of catalog) {
    if (kind !== 'metal' || !/^X(AU|AG|PT|PD)\/[A-Z]{3}$/.test(id)) continue
    const samples = {}
    metals.set(id, samples)
    for (const days of [0, 1, 7, 30]) {
      const date = day(now - days * DAY)
      const url = 'https://api.coinbase.com/v2/prices/' + id.replace('/', '-') + '/spot'
      schedule(
        'Coinbase',
        url + (days ? '?date=' + date : ''),
        ({ data }) => {
          if (data?.base + '/' + data?.currency !== id || !valid(Number(data.amount))) throw Error()
          samples[days] = { price: Number(data.amount), time: days ? Date.parse(date) : Date.now() }
        },
        days ? DAY : 0,
      )
    }
  }

  for (const symbol of perps) {
    schedule(
      'Binance K 线',
      'https://fapi.binance.com/fapi/v1/klines?symbol=' +
        encodeURIComponent(symbol) +
        '&interval=1h&limit=723',
      (rows) => {
        if (!Array.isArray(rows) || !rows.length) throw Error()
        candles.set(symbol, rows)
      },
      5 * MINUTE,
    )
  }
  if (perps.length) {
    schedule('Binance 资金费率', 'https://fapi.binance.com/fapi/v1/premiumIndex', (rows) => {
      for (const row of rows) {
        if (perps.includes(row.symbol) && row.lastFundingRate && Math.abs(now - row.time) < 15 * MINUTE) {
          funding.set(row.symbol, Number(row.lastFundingRate))
        }
      }
      if (!funding.size) throw Error()
    })
    schedule(
      'Coinbase 汇率',
      'https://api.coinbase.com/v2/prices/USDT-USD/spot',
      ({ data }) => {
        if (data?.base !== 'USDT' || data.currency !== 'USD' || !valid(Number(data.amount))) throw Error()
        usd = Number(data.amount)
      },
      5 * MINUTE,
    )
    for (const symbol of perps) {
      schedule(
        'Binance 未平仓量',
        'https://fapi.binance.com/fapi/v1/openInterest?symbol=' + encodeURIComponent(symbol),
        (row) => {
          if (
            row?.symbol !== symbol ||
            !valid(Number(row.openInterest)) ||
            !(Math.abs(now - row.time) < 15 * MINUTE)
          )
            throw Error()
          interest.set(symbol, Number(row.openInterest))
        },
        5 * MINUTE,
      )
    }
  }

  let index = 0
  async function consume() {
    while (index < tasks.length) await tasks[index++]()
  }
  await Promise.all(Array.from({ length: 6 }, consume))

  const assets = []
  for (const { id, kind, expiry } of instruments) {
    const symbol = symbols.get(id)
    const d = daily.get(symbol),
      h = intra.get(symbol)
    let asset
    try {
      if (kind === 'perp') {
        const key = perpetual(id)
        asset = futureQuote(id, futures.get(key), candles.get(key), funding.get(key), interest.get(key), usd)
      } else if (metals.has(id)) asset = metalQuote(id, metals.get(id))
      else {
        if (kind === 'crypto') asset = cryptoQuote(id, coins.get(coinIds[id]), d, h)
        asset ??= yahooQuote(id, d, h)
      }
    } catch {
      errors.add(id + ' 数据异常')
    }
    if (!asset) continue
    if (h?.meta || d?.meta) marketDetails(asset, h?.meta ?? d.meta, kind)
    if (kind === 'stock' && caps.has(id)) {
      asset.cap = caps.get(id)
      asset.source += ' / Nasdaq 市值'
    }
    if (kind === 'option') asset.expiry = expiry
    assets.push(asset)
  }
  if (assets.length < catalog.length) errors.add(catalog.length - assets.length + ' 项没有可用报价')
  return { asOf: new Date().toISOString(), assets, errors: [...errors] }
}

// Share both an in-flight refresh and the resulting snapshot across tabs and users.
let pending,
  snapshot,
  expires = 0
export async function getMarket() {
  if (Date.now() < expires) return snapshot
  pending ??= loadMarket()
    .then((value) => {
      snapshot = value
      expires = Date.now() + MINUTE
      return value
    })
    .finally(() => {
      pending = undefined
    })
  return pending
}

// The batch spark endpoint only supplies closes. Load true OHLC on demand,
// sharing concurrent requests and caching the upstream series across periods.
const candleWindows = {
  '1H': [HOUR, '1d', '5m'],
  '24H': [DAY, '1d', '5m'],
  '7D': [7 * DAY, '1mo', '1d'],
  '30D': [30 * DAY, '3mo', '1d'],
  '1Y': [365 * DAY, '2y', '1d'],
}
const pendingBars = new Map()
const filingRequests = []

async function fetchBars(url, ttl) {
  if (!pendingBars.has(url)) {
    if (pendingBars.size >= 6) throw Error('busy')
    if (new URL(url).hostname.endsWith('.sec.gov') && !(cache.get(url)?.expires > Date.now())) {
      while (filingRequests[0] <= Date.now() - 1000) filingRequests.shift()
      if (filingRequests.length >= 8) throw Error('busy')
      filingRequests.push(Date.now())
    }
    const request = fetchData(url, ttl, AbortSignal.timeout(4500), (data) => data).finally(() =>
      pendingBars.delete(url),
    )
    pendingBars.set(url, request)
  }
  return pendingBars.get(url)
}

// Annual P/E deliberately uses the most recently filed 10-K, not a
// guessed four-quarter aggregate assembled from cumulative YTD facts.
async function companyMetrics(instrument, price, time) {
  if (
    instrument.kind !== 'stock' ||
    instrument.sector === '指数基金' ||
    !valid(price) ||
    instrument.id === 'BRK.B'
  )
    return {}
  try {
    const list = await fetchBars('https://www.sec.gov/files/company_tickers.json', DAY)
    const cik = Object.values(list).find((row) => row.ticker === instrument.id)?.cik_str
    if (!Number.isSafeInteger(cik) || cik < 1) return {}
    const root = 'https://data.sec.gov/api/xbrl/companyconcept/CIK' + String(cik).padStart(10, '0') + '/'
    const latest = async (concept, unit, filter) => {
      const data = await fetchBars(root + concept + '.json', 12 * HOUR)
      if (Number(data.cik) !== cik) return
      return data.units?.[unit]
        ?.filter((row) => Date.parse(row.filed) <= time && Date.parse(row.end) <= time && filter(row))
        .sort((a, b) => Date.parse(b.end) - Date.parse(a.end) || Date.parse(b.filed) - Date.parse(a.filed))[0]
    }
    const [eps, shares] = await Promise.all([
      latest('us-gaap/EarningsPerShareDiluted', 'USD/shares', (row) => {
        const duration = (Date.parse(row.end) - Date.parse(row.start)) / DAY
        return (
          row.form === '10-K' && duration >= 350 && duration <= 375 && time - Date.parse(row.end) < 455 * DAY
        )
      }).catch(() => undefined),
      latest(
        'dei/EntityCommonStockSharesOutstanding',
        'shares',
        (row) => ['10-Q', '10-K'].includes(row.form) && time - Date.parse(row.end) < 180 * DAY,
      ).catch(() => undefined),
    ])
    const result = {}
    if (valid(eps?.val)) {
      result.pe = price / eps.val
      result.peFiscalEnd = eps.end
    }
    if (valid(shares?.val)) {
      result.shares = shares.val
      result.sharesAsOf = shares.end
    }
    return result
  } catch {
    return {}
  }
}

export async function getCandles(id, period) {
  const instrument = catalog.find((a) => a.id === id)
  const missing = (error) => ({ candles: [], source: '', errors: [error] })
  if (!instrument || !Object.hasOwn(candleWindows, period)) return missing('标的或周期无效')
  if (instrument.kind === 'metal') return missing('金银现货暂缺完整开高低收数据')
  const [span, rangeLabel, interval] = candleWindows[period]
  const now = Date.now()
  const ttl = interval === '5m' ? MINUTE : 15 * MINUTE
  try {
    let bars, source, time, last
    if (instrument.kind === 'perp') {
      const symbol = perpetual(id)
      const url =
        'https://fapi.binance.com/fapi/v1/klines?symbol=' +
        encodeURIComponent(symbol) +
        '&interval=' +
        interval +
        '&limit=' +
        (interval === '5m' ? 290 : 367)
      const data = await fetchBars(url, ttl)
      bars = data.map(([time, open, high, low, close]) => ({
        time,
        open: Number(open),
        high: Number(high),
        low: Number(low),
        close: Number(close),
      }))
      time = now
      source = 'Binance Futures'
    } else {
      const symbol = symbolOf(
        instrument.kind === 'option'
          ? { ...instrument, expiry: expiryFor(instrument.expiry, now) }
          : instrument,
      )
      if (!symbol) return missing('该标的不支持 K 线')
      const url =
        'https://query1.finance.yahoo.com/v8/finance/chart/' +
        encodeURIComponent(symbol) +
        '?interval=' +
        interval +
        '&range=' +
        (instrument.kind === 'crypto' && interval === '5m' ? '5d' : rangeLabel)
      const { chart } = await fetchBars(url, ttl)
      const data = chart?.result?.[0]
      if (data?.meta?.symbol !== symbol) return missing('暂无该标的的 K 线')
      time = data.meta.regularMarketTime * 1000
      last = data.meta.regularMarketPrice
      const series = data.indicators?.quote?.[0]
      bars = (data.timestamp ?? []).map((t, i) => ({
        time: t * 1000,
        open: series?.open?.[i],
        high: series?.high?.[i],
        low: series?.low?.[i],
        close: series?.close?.[i],
      }))
      source = 'Yahoo Finance'
    }
    if (!valid(time) || time < now - 5 * DAY || time > now + 5 * MINUTE) return missing('暂无近期 K 线')
    const candles = []
    for (const bar of bars) {
      if (
        !validBar(bar) ||
        bar.time < time - span ||
        bar.time > time ||
        bar.time <= (candles.at(-1)?.time ?? 0)
      )
        continue
      candles.push(bar)
    }
    if (!candles.length) return missing('所选周期没有完整的 K 线')
    const metrics = await companyMetrics(instrument, last, time)
    return { candles, source, errors: [], ...metrics }
  } catch {
    return missing('K 线暂时不可用，请稍后重试')
  }
}
