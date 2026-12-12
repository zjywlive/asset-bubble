import catalog from '../src/catalog.json' with { type: 'json' }

const ids = new Map(catalog.map(({ id, kind }) => [id, kind]))
const maxBytes = 4 * 1024 * 1024
const day = 86_400_000
const positive = (n) => Number.isFinite(n) && n > 0 && n <= 1e24

function check(condition) {
  if (!condition) throw Error()
}

function timestamp(text) {
  check(typeof text === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(text))
  const t = Date.parse(text)
  check(new Date(t).toISOString().startsWith(text.slice(0, 19)))
  return t
}

function series(times, prices, at) {
  check(Array.isArray(times) && Array.isArray(prices) && times.length === prices.length)
  check(times.length <= 2000 && prices.every(positive))
  check(times.every((t, i) => Number.isSafeInteger(t) && t <= at && t > (times[i - 1] ?? 0)))
  return { times, prices }
}

function bars(input, at) {
  check(Array.isArray(input) && input.length <= 2000)
  return input.map(({ time, open, high, low, close }, i) => {
    check(Number.isSafeInteger(time) && time <= at && time > (input[i - 1]?.time ?? 0))
    check(
      [open, high, low, close].every(positive) &&
        low <= Math.min(open, close) &&
        high >= Math.max(open, close),
    )
    return { time, open, high, low, close }
  })
}

function quote(item, asOf, seen) {
  const { id, price, at, source, changes, intraday, expiry, currency, exchange } = item
  check(ids.has(id) && !seen.has(id) && positive(price))
  seen.add(id)
  const time = timestamp(at)
  check(time >= Date.now() - 5 * day && time <= asOf)
  check(typeof source === 'string' && source.trim() && source.length <= 120)
  const { times, prices } = series(item.times, item.history, time)
  check(changes && typeof changes === 'object' && !Array.isArray(changes))
  for (const [period, n] of Object.entries(changes)) {
    check(['1H', '24H', '7D', '30D', '1Y'].includes(period) && Number.isFinite(n) && n > -100 && n <= 1e12)
  }
  const result = { id, price, at, source: '自定义 · ' + source.trim(), changes, times, history: prices }
  if (intraday !== undefined) result.intraday = series(intraday.times, intraday.prices, time)
  for (const key of ['candles', 'intradayCandles']) {
    if (item[key] !== undefined) result[key] = bars(item[key], time)
  }
  for (const key of [
    'volume',
    'cap',
    'sessionVolume',
    'turnoverUSD',
    'iv',
    'shares',
    'oi',
    'dayHigh',
    'dayLow',
    'high52',
    'pe',
    'funding',
  ]) {
    const n = item[key]
    if (n === undefined) continue
    check(Number.isFinite(n) && Math.abs(n) <= 1e24 && (n >= 0 || key === 'pe' || key === 'funding'))
    result[key] = n
  }
  check(!(result.dayLow > result.dayHigh))
  if (exchange !== undefined) {
    check(typeof exchange === 'string' && exchange.length <= 50)
    result.exchange = exchange
  }
  if (ids.get(id) === 'option') {
    check(typeof expiry === 'string' && new Date(expiry).toISOString().slice(0, 10) === expiry)
    result.expiry = expiry
  }
  if (ids.get(id) === 'perp') check(currency === 'USDT')
  if (ids.get(id) === 'metal') check(currency === id.split('/')[1])
  if (currency !== undefined) {
    check(typeof currency === 'string' && /^[A-Z]{3,6}$/.test(currency))
    result.currency = currency
  }
  return result
}

async function load(url, token) {
  const endpoint = new URL(url)
  check(['http:', 'https:'].includes(endpoint.protocol) && !endpoint.username && !endpoint.password)
  const headers = { accept: 'application/json' }
  if (token) headers.authorization = 'Bearer ' + token
  const response = await fetch(endpoint, { headers, redirect: 'error', signal: AbortSignal.timeout(3500) })
  if (!response.ok || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel()
    throw Error()
  }
  // Bound the decoded body even for compressed or chunked responses.
  let size = 0
  const chunks = []
  for await (const chunk of response.body) {
    size += chunk.length
    check(size <= maxBytes)
    chunks.push(chunk)
  }
  const { asOf, assets, errors } = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  const time = timestamp(asOf)
  check(time >= Date.now() - 5 * day && time <= Date.now() + 300_000)
  check(Array.isArray(assets) && assets.length > 0 && assets.length <= ids.size && Array.isArray(errors))
  const seen = new Set()
  const snapshot = {
    external: true,
    asOf,
    assets: assets.map((item) => quote(item, time, seen)),
    errors: errors.length ? ['自定义行情源报告了部分异常'] : [],
  }
  // Never relay upstream diagnostics, unknown properties or reflected credentials.
  if (token) check(!JSON.stringify(snapshot).includes(token))
  return snapshot
}

let pending
export async function externalMarket() {
  const url = process.env.MARKET_FEED_URL?.trim()
  if (!url) return null
  pending ??= load(url, process.env.MARKET_FEED_TOKEN)
    .catch(() => {
      throw Error('自定义行情源暂不可用')
    })
    .finally(() => {
      pending = undefined
    })
  return pending
}
