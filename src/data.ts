import { en, tr, locale, sectorLabel, localizeServer } from './lang.ts'
import catalog from './catalog.json' with { type: 'json' }
export const intervals = ['1H', '24H', '7D', '30D', '1Y'] as const
export type Interval = (typeof intervals)[number]
export type Horizon = Interval
export const kinds: Record<string, string> = {
  stock: tr('美股', 'US stocks'),
  option: tr('期权', 'Options'),
  crypto: tr('加密货币', 'Crypto'),
  perp: tr('永续', 'Perps'),
  forex: tr('外汇', 'FX'),
  metal: tr('贵金属', 'Metals'),
  energy: tr('能源', 'Energy'),
  bond: tr('债券', 'Bonds'),
}
export const markets: Record<string, string> = {
  all: tr('全部市场', 'All markets'),
  stock: tr('美股', 'US stocks'),
  option: tr('期权', 'Options'),
  crypto: tr('加密货币', 'Crypto'),
  perp: tr('永续合约', 'Perps'),
  forex: tr('外汇', 'FX'),
  commodity: tr('大宗商品', 'Commodities'),
  bond: tr('债券', 'Bonds'),
  star: tr('自选', 'Watchlist'),
}
export type Series = { times: number[]; prices: number[] }
export type Candle = { time: number; open: number; high: number; low: number; close: number }
export type Quote = {
  id: string
  price: number
  at: string
  source: string
  expiry?: string
  currency?: string
  changes: Partial<Record<Horizon, number>>
  history: number[]
  times: number[]
  intraday?: Series
  volume?: number
  cap?: number
  exchange?: string
  candles?: Candle[]
  intradayCandles?: Candle[]
  sessionVolume?: number
  turnoverUSD?: number
  pe?: number
  iv?: number
  shares?: number
  funding?: number
  oi?: number
  high52?: number
  dayHigh?: number
  dayLow?: number
}
export type Snapshot = {
  external?: boolean
  fallback?: boolean
  asOf: string
  assets: Quote[]
  errors: string[]
}
export type Asset = Quote & {
  reference?: string
  kind: string
  sector: string
  name: string
  expiry?: string
  size: number
}
export const catalogSize = catalog.length
export const hour = 3600000,
  day = 24 * hour
export const periods = { '1H': hour, '24H': day, '7D': 7 * day, '30D': 30 * day, '1Y': 365 * day }
const meta = new Map(catalog.map((a) => [a.id, a]))
export function enrich(quotes: Quote[]): Asset[] {
  return quotes.flatMap((q) => {
    const c = meta.get(q.id)
    return c
      ? [
          {
            ...q,
            source: localizeServer(q.source),
            name: en ? c.nameEn : c.name,
            kind: c.kind,
            sector: sectorLabel(c.sector),
            expiry: q.expiry ?? c.expiry,
            size: c.size,
          },
        ]
      : []
  })
}
export function rand(seed: number) {
  let v = seed | 0
  return () => {
    v = (Math.imul(v, 1664525) + 1013904223) | 0
    return (v >>> 0) / 4294967296
  }
}
// Brownian bridges preserve the quoted starting and ending price for each window.
function bridge(from: number, to: number, n: number, volatility: number, rng: () => number) {
  let value = from
  const values = []
  for (let i = n; i > 0; i--) {
    value += (to - value) / i + (i === 1 ? 0 : volatility * (rng() - 0.5))
    values.push(Math.max(to * 0.05, value))
  }
  return values
}
function simulatedBars(prices: number[], times: number[], rng: () => number): Candle[] {
  return prices.map((close, i) => {
    const open = prices[i - 1] ?? close
    const spread = Math.abs(open - close) * 0.4 + close * 0.001
    return {
      time: times[i],
      open,
      high: Math.max(open, close) + rng() * spread,
      low: Math.max(Math.min(open, close) - rng() * spread, Math.min(open, close) * 0.8),
      close,
    }
  })
}
export function demo(now: number): Asset[] {
  const tick = now / 1000
  return enrich(
    catalog.map(({ id, base, move, kind, size }, i) => {
      const r = rand((i + 2) * 26913),
        vol =
          kind === 'option' ? 12 : kind === 'forex' ? 0.38 : kind === 'crypto' || kind === 'perp' ? 2.8 : 1.55
      const pulse = vol * (Math.sin(tick / 19 + i * 3.7) * 0.067 + Math.cos(tick / 11 + i * 7.3) * 0.021)
      const price = base * (1 + pulse / 100)
      const ref = [(r() - 0.5) * vol, move, (r() - 0.48) * vol * 6, (r() - 0.42) * vol * 11].map(
        (v) => base / (1 + v / 100),
      )
      const changes = Object.fromEntries(ref.map((v, j) => [intervals[j], (price / v - 1) * 100]))
      const sigma = base * 0.01 * vol
      const yearBase = base / (1 + Math.max(-0.85, (r() - 0.35) * vol * 0.42))
      changes['1Y'] = (price / yearBase - 1) * 100
      const earlier = [yearBase, ...bridge(yearBase, ref[3], 48, sigma * 4, r).slice(0, -1)]
      const history = [
        ...earlier,
        ref[3],
        ...bridge(ref[3], ref[2], 23, sigma * 2, r),
        ...bridge(ref[2], ref[1], 6, sigma * 1.8, r),
        price,
      ]
      const prices = [
        ref[1],
        ...bridge(ref[1], ref[0], 92, sigma * 0.48, r),
        ...bridge(ref[0], price, 4, sigma * 0.36, r),
      ]
      const times = history.map((_, j) =>
        j < 48 ? now - (365 - (j * 335) / 48) * day : now - (78 - j) * day,
      )
      const intraday = { prices, times: prices.map((_, j) => now - ((96 - j) * hour) / 4) }
      const candles = simulatedBars(history, times, r)
      const intradayCandles = simulatedBars(prices, intraday.times, r)
      const dayHigh = Math.max(...intradayCandles.map((c) => c.high))
      const dayLow = Math.min(...intradayCandles.map((c) => c.low))
      Object.assign(candles[candles.length - 1], { high: dayHigh, low: dayLow })
      return {
        id,
        price,
        at: new Date(now).toISOString(),
        source: tr('本地模拟', 'Simulated'),
        history,
        times,
        changes,
        intraday,
        candles,
        intradayCandles,
        dayLow,
        dayHigh,
        high52: Math.max(...candles.map((c) => c.high)),
        funding: kind === 'perp' ? (r() - 0.4) * 0.08 : undefined,
        oi: kind === 'perp' ? size * 1e9 * (0.01 + r() * 0.12) : undefined,
        iv: kind === 'option' ? 20 + r() * 95 : undefined,
        pe: kind === 'stock' ? 8 + r() * 55 : undefined,
        shares: ['stock', 'crypto'].includes(kind) ? Math.round((size * 1e9) / price) : undefined,
        currency: kind === 'perp' ? 'USDT' : kind === 'metal' ? id.split('/')[1] : undefined,
        volume: size * 1e9 * (0.005 + r() * 0.16),
        cap: ['crypto', 'stock'].includes(kind) ? size * 1e9 : undefined,
      }
    }),
  )
}
export function line(a: Asset, period: Horizon): Series {
  const t = Date.parse(a.at),
    cut = t - periods[period]
  const short = period === '1H' || period === '24H'
  const src = short ? a.intraday : { times: a.times, prices: a.history }
  if (!src?.prices.length) return { times: [], prices: [] }
  const times: number[] = [],
    prices: number[] = []
  const baseline = a.changes[period]
  if (baseline != null && baseline > -100) {
    times.push(cut)
    prices.push(a.price / (1 + baseline / 100))
  }
  src.times.forEach((v, i) => {
    if (v > cut && v < t) {
      times.push(v)
      prices.push(src.prices[i])
    }
  })
  times.push(t)
  prices.push(a.price)
  return { prices, times }
}
export function relative(a: Series) {
  return { ...a, prices: a.prices.map((p) => (p / a.prices[0] - 1) * 100) }
}
export function movement(a: Asset, p: Horizon) {
  const val = a.changes[p]
  return val == null ? undefined : Math.round(val * 100) / 100
}
export const sign = (v?: number) => (v == null || v === 0 ? 'flat' : v > 0 ? 'gain' : 'loss')
export const pct = (v?: number) => (v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(2) + '%')
export const fmt = (n: number, digits = 2) =>
  n.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
export function price(a: Asset, p = a.price) {
  const val = fmt(
    p,
    a.kind === 'forex' && a.id !== 'DXY' ? 4 : p < 0.01 ? 8 : p < 10 && a.kind !== 'bond' ? 4 : 2,
  )
  if (a.kind === 'forex' || a.id === 'DXY') return val
  if (a.kind === 'bond') return val + '%'
  if (a.currency && a.currency !== 'USD') return val + ' ' + a.currency
  return '$' + val
}
export function money(n?: number) {
  if (n == null) return '—'
  if (en) {
    const a = Math.abs(n)
    const [unit, suffix] =
      a >= 1e12
        ? [1e12, 'T']
        : a >= 1e9
          ? [1e9, 'B']
          : a >= 1e6
            ? [1e6, 'M']
            : a >= 1e3
              ? [1e3, 'K']
              : [1, '']
    return '$' + fmt(n / unit) + suffix
  }
  const [d, u] = n >= 1e12 ? [1e12, '万亿'] : n >= 1e8 ? [1e8, '亿'] : n >= 1e4 ? [1e4, '万'] : [1, '']
  return '$' + fmt(n / d) + u
}
export function matches(a: Asset, q: string) {
  const c = meta.get(a.id)
  return [a.id, a.name, a.sector, kinds[a.kind], c?.name, c?.nameEn, c?.sector, sectorLabel(a.sector, true)]
    .join(' ')
    .toLowerCase()
    .replaceAll(' ', '')
    .includes(q.trim().toLowerCase().replaceAll(' ', ''))
}
export function inMarket(a: Asset, scope: string, stars: string[]) {
  if (scope === 'star') return stars.includes(a.id)
  if (scope === 'commodity') return a.kind === 'energy' || a.kind === 'metal'
  return scope === 'all' || a.kind === scope
}
export function breadth(rows: Asset[], period: Interval) {
  const v = rows.map((a) => movement(a, period)).filter((v): v is number => v != null)
  const up = v.filter((n) => n > 0).length,
    down = v.filter((n) => n < 0).length
  return {
    up,
    down,
    flat: v.length - up - down,
    missing: rows.length - v.length,
    ratio: v.length ? up / v.length : 0,
    avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined,
  }
}
export const factors = [
  tr('流动性', 'Liquidity'),
  tr('地缘冲突', 'Geopolitical risk'),
  tr('AI 算力需求', 'AI compute demand'),
  tr('利率上升', 'Interest rates'),
  tr('基金流入', 'Fund inflows'),
  tr('美元走强', 'US dollar strength'),
]
export const presets: Record<string, number[]> = {
  基准: [0, 0, 0, 0, 0, 0],
  流动性收紧: [-75, 10, -10, 60, -30, 45],
  'AI 热潮': [32, 16, 98, 12, 54, 14],
  避险升温: [-25, 90, -30, -30, -45, 60],
  宽松周期: [85, 0, 20, -65, 70, -25],
}
export function stress(a: Asset, inputs: number[]) {
  const crypto = ['crypto', 'perp'].includes(a.kind),
    metal = a.kind === 'metal'
  const equity = a.kind === 'option' || a.kind === 'stock'
  const tech = ['半导体', '科技'].includes(sectorLabel(a.sector, false)) || /^(NVDA|AMD|MSFT|AVGO)/.test(a.id)
  const dollar = a.id.startsWith('USD') || a.id === 'DXY'
  const exposure = metal
    ? [3, 6, 0, -3, 2, -5]
    : crypto
      ? [9, -5, 1, -6, 6, -5]
      : equity
        ? [4, -3, tech ? 8 : 1, -4, 3, -1]
        : a.kind === 'bond'
          ? [0, -3, 0, 9, 0, 2]
          : a.kind === 'energy'
            ? [2, 7, 1, -2, 0, -3]
            : [0, 0.5, 0, 1, 0, dollar ? 4 : -4]
  const mult = a.kind === 'option' ? (a.id.endsWith('P') ? -4 : 4) : 1
  return Math.max(-99.99, exposure.reduce((v, k, i) => v + (k * inputs[i]) / 100, 0) * mult)
}
export function sentiment(rows: Asset[]) {
  const v = rows.filter((a) => a.changes['24H'] != null)
  if (!v.length) return null
  const clamp = (v: number) => Math.max(0, Math.min(100, v))
  const avg = (p: Interval) => breadth(rows, p).avg ?? 0
  const scores = [
    Math.round(breadth(v, '24H').ratio * 100),
    Math.round(clamp(50 + avg('24H') * 7)),
    Math.round(clamp(50 + avg('7D') * 3)),
  ]
  const value = Math.round(scores[0] * 0.5 + scores[1] * 0.3 + scores[2] * 0.2)
  return {
    scores,
    value,
    label:
      value < 20
        ? tr('极度恐惧', 'Extreme fear')
        : value < 40
          ? tr('恐惧', 'Fear')
          : value < 60
            ? tr('中性', 'Neutral')
            : value < 80
              ? tr('贪婪', 'Greed')
              : tr('极度贪婪', 'Extreme greed'),
  }
}
