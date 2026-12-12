// Public, read-only sources. Different release cycles require per-metric dates.
// https://docs.coingecko.com/reference/crypto-global
// https://alternative.me/crypto/fear-and-greed-index/#api
// https://api-docs.defillama.com/llms.txt
// https://xoomar.com/markets/api/etf-flows
// https://www.cboe.com/markets/us/options/market-statistics/daily
const day = 86_400_000
const valid = (value) => Number.isFinite(value) && value > 0
const iso = (ms) => new Date(ms).toISOString()
const date = (ms) => iso(ms).slice(0, 10)
const recent = (ms, days = 7) =>
  Number.isFinite(ms) && ms > Date.now() - days * day && ms <= Date.now() + 300_000
const number = (value) =>
  (typeof value === 'string' && !value.trim()) || value == null ? NaN : Number(value)
const percent = (v) => Number.isFinite(v) && v >= 0 && v <= 100
const total = (values) => Math.round(values.reduce((s, n) => s + n, 0) * 100) / 100

function globalData({ data: d }) {
  if (!recent(d.updated_at * 1000, 2) || !valid(d.total_market_cap.usd) || !valid(d.total_volume.usd))
    throw Error()
  const { btc, eth } = d.market_cap_percentage
  return {
    cap: d.total_market_cap.usd,
    volume: d.total_volume.usd,
    btcShare: percent(btc) ? btc : undefined,
    ethShare: percent(eth) ? eth : undefined,
    capChange: Number.isFinite(d.market_cap_change_percentage_24h_usd)
      ? d.market_cap_change_percentage_24h_usd
      : undefined,
    globalAt: iso(d.updated_at * 1000),
  }
}
function fearData({ data }) {
  const values = new Map()
  for (const row of data) {
    const t = number(row.timestamp) * 1000,
      v = number(row.value)
    if (percent(v) && recent(t, 31)) values.set(date(t), v)
  }
  const fearHistory = [...values]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-30)
    .map(([day, value]) => ({ day, value }))
  const last = fearHistory.at(-1)
  if (!last || !recent(Date.parse(last.day), 3)) throw Error()
  return { fear: last.value, fearAt: last.day, fearHistory }
}
function chain(rows, field, read) {
  const values = new Map()
  for (const row of rows) {
    const t = number(row.date) * 1000,
      v = read(row)
    if (recent(t, 14) && valid(v)) values.set(date(t), v)
  }
  const latest = [...values.keys()].sort().at(-1)
  if (!latest || !recent(Date.parse(latest), 3)) throw Error()
  const current = values.get(latest),
    prev = values.get(date(Date.parse(latest) - 7 * day))
  const metrics = { [field]: current, [field + 'At']: latest }
  if (prev) {
    metrics[field + 'Change'] = (current / prev - 1) * 100
    metrics[field + 'Net'] = current - prev
  }
  return metrics
}
function ratios(html) {
  // Visible daily table and the page's selected reporting date, not the fetch time.
  const asOf = html.replaceAll('\\"', '"').match(/"selectedDate"\s*:\s*"(\d{4}-\d\d-\d\d)"/)?.[1]
  const read = (name) =>
    number(html.match(new RegExp(name + ' PUT/CALL RATIO</td>\\s*<td[^>]*>([0-9.]+)</td>', 'i'))?.[1])
  const putCall = read('TOTAL'),
    equityPutCall = read('EQUITY')
  if (!recent(Date.parse(asOf)) || !Number.isFinite(putCall)) throw Error()
  return {
    putCall,
    putCallDate: asOf,
    equityPutCall: Number.isFinite(equityPutCall) ? equityPutCall : undefined,
  }
}

function flows({ data }) {
  const tickers = ['IBIT', 'ARKB', 'BITB', 'ETHA', 'ETHW']
  const groups = new Map()
  for (const row of data) {
    if (
      !tickers.includes(row.ticker) ||
      !recent(Date.parse(row.date), 60) ||
      !Number.isFinite(number(row.flowUsd))
    )
      continue
    if (!groups.has(row.date)) groups.set(row.date, new Map())
    groups.get(row.date).set(row.ticker, row)
  }
  // Do not add partial reporting dates or count missing entries as zero.
  const dates = [...groups]
    .filter(([, rows]) => rows.size === tickers.length)
    .map(([d]) => d)
    .sort()
    .slice(-30)
  const etfDate = dates.at(-1)
  if (!etfDate || !recent(Date.parse(etfDate), 8)) throw Error()
  const funds = tickers.map((ticker) => {
    const latest = groups.get(etfDate).get(ticker)
    const five = dates.slice(-5).map((d) => number(groups.get(d).get(ticker).flowUsd))
    return {
      ticker,
      flow: number(latest.flowUsd),
      aum: valid(number(latest.aumUsd)) ? number(latest.aumUsd) : undefined,
      five: five.length === 5 ? total(five) : undefined,
    }
  })
  const etfHistory = dates.map((day) => ({
    day,
    flow: total([...groups.get(day).values()].map((row) => number(row.flowUsd))),
  }))
  return {
    etfDate,
    etfFlow: etfHistory.at(-1).flow,
    etf5: dates.length >= 5 ? total(etfHistory.slice(-5).map((r) => r.flow)) : undefined,
    funds,
    etfHistory,
  }
}

const sources = [
  ['CoinGecko', 'https://api.coingecko.com/api/v3/global', globalData],
  ['Alternative.me', 'https://api.alternative.me/fng/?limit=30', fearData],
  [
    'DefiLlama 稳定币',
    'https://stablecoins.llama.fi/stablecoincharts/all',
    (rows) => chain(rows, 'stable', (r) => r.totalCirculatingUSD?.peggedUSD),
  ],
  ['DefiLlama TVL', 'https://api.llama.fi/v2/historicalChainTvl', (rows) => chain(rows, 'tvl', (r) => r.tvl)],
  ['Cboe', 'https://www.cboe.com/markets/us/options/market-statistics/daily', ratios],
  ['XOOMAR', 'https://xoomar.com/api/markets/etf-flows', flows],
]
let pending,
  cache,
  expires = 0
async function refresh() {
  const results = await Promise.allSettled(
    sources.map(async ([, url, parse]) => {
      const r = await fetch(url, { signal: AbortSignal.timeout(6500) })
      if (!r.ok) {
        await r.body?.cancel()
        throw Error('HTTP ' + r.status)
      }
      const body = await r.text()
      return parse(parse === ratios ? body : JSON.parse(body))
    }),
  )
  const snapshot = { asOf: iso(Date.now()), errors: [] }
  results.forEach((result, i) => {
    if (result.status === 'fulfilled') Object.assign(snapshot, result.value)
    else
      snapshot.errors.push(
        sources[i][0] + ' ' + (result.reason?.name === 'TimeoutError' ? '超时' : '暂缺或数据过期'),
      )
  })
  expires = Date.now() + (snapshot.errors.length === sources.length ? 60_000 : 600_000)
  cache = snapshot
  return snapshot
}
export async function getContext() {
  if (cache && Date.now() < expires) return cache
  pending ??= refresh().finally(() => {
    pending = undefined
  })
  return pending
}
