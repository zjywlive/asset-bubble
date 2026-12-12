import { useEffect, useState } from 'react'
import { breadth, money, pct, type Asset } from './data.ts'

export type Indicators = {
  asOf: string
  errors: string[]
  cap?: number
  volume?: number
  btcShare?: number
  ethShare?: number
  globalAt?: string
  capChange?: number
  fear?: number
  fearAt?: string
  fearHistory?: { day: string; value: number }[]
  etfFlow?: number
  etf5?: number
  etfDate?: string
  etfHistory?: { day: string; flow: number }[]
  funds?: { ticker: string; flow: number; aum?: number; five?: number }[]
  stable?: number
  stableNet?: number
  stableAt?: string
  stableChange?: number
  tvl?: number
  tvlChange?: number
  tvlAt?: string
  putCall?: number
  putCallDate?: string
  equityPutCall?: number
}

export function useIndicators(simulated: boolean) {
  const [result, set] = useState<Indicators>()
  const [retry, run] = useState(0)
  useEffect(() => {
    set(undefined)
    if (simulated) return
    const controller = new AbortController()
    async function load() {
      try {
        const res = await fetch('/api/context', { signal: controller.signal })
        if (!res.ok) throw Error()
        const next = await res.json()
        if (!controller.signal.aborted) set(next)
      } catch {
        if (!controller.signal.aborted) set({ asOf: '', errors: ['宏观数据暂不可用'] })
      }
    }
    void load()
    const timer = window.setInterval(() => {
      if (!document.hidden) void load()
    }, 600000)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [simulated, retry])
  return { data: simulated ? undefined : result, refresh: () => run((v) => v + 1) }
}
export const amount = (v?: number) =>
  v == null ? '—' : (v < 0 ? '−' : v > 0 ? '+' : '') + money(Math.abs(v))
export const ratio = (v?: number) => (v == null ? '—' : v.toFixed(2))
export const mag7 = ['AMZN', 'AAPL', 'GOOGL', 'MSFT', 'NVDA', 'META', 'TSLA']
export const moodName = (v: number) =>
  v < 20 ? '极度恐惧' : v < 40 ? '恐惧' : v < 60 ? '中性' : v < 80 ? '贪婪' : '极度贪婪'
const score = (v: number) => Math.round(Math.max(0, Math.min(100, v)))
export function flowScore(fear: number, flow: number, stableNet: number, marketBreadth: number) {
  const scores = [
    fear,
    score(50 + flow / 10_000_000),
    score(50 + stableNet / 100_000_000),
    score(100 * marketBreadth),
  ]
  const weights = [50, 26, 14, 10]
  const value = Math.round(scores.reduce((v, s, i) => v + s * weights[i], 0) / 100)
  return { scores, weights, value, label: moodName(value) }
}
export function flowMood(assets: Asset[], data?: Indicators) {
  const spot = assets.filter((a) => a.kind === 'crypto')
  const b = breadth(spot, '24H')
  if (b.avg == null || data?.fear == null || data.etfFlow == null || data.stableNet == null) return null
  return flowScore(data.fear, data.etfFlow, data.stableNet, b.ratio)
}

export function pulse(assets: Asset[], data?: Indicators) {
  const avg = (scope: string[]) =>
    breadth(
      assets.filter((a) => scope.includes(a.id)),
      '24H',
    ).avg
  const big = avg(mag7),
    coins = avg(['BTC', 'ETH', 'SOL']),
    gold = avg(['XAU/USD']),
    spy = avg(['SPY'])
  const delta = (a?: number, b?: number) => (a == null || b == null ? undefined : a - b)
  const options = assets.filter((a) => a.kind === 'option' && a.iv != null).sort((a, b) => b.iv! - a.iv!)
  const contracts = assets
    .filter((a) => a.kind === 'perp' && a.funding != null)
    .sort((a, b) => Math.abs(b.funding!) - Math.abs(a.funding!))
  const average = options.length ? options.reduce((v, a) => v + a.iv!, 0) / options.length : undefined
  const primary = flowMood(assets, data)
  const snapshot = [
    [
      '加密资金情绪',
      primary ? primary.value + ' / 100' : '—',
      '传统 F&G ' + (data?.fear ?? '—') + ' · Alternative.me',
    ],
    [
      'ETF 日净流估算',
      amount(data?.etfFlow),
      data?.etfDate ? data.etfDate + ' · 5 只样本' : 'BTC / ETH 现货',
    ],
    ['期权成交 P/C', ratio(data?.putCall), data?.putCallDate ? 'Cboe · ' + data.putCallDate : 'Cboe'],
  ]
  const observations = [
    ['科技七巨头', pct(big), '24H 等权涨跌'],
    ['BTC、ETH、SOL', pct(coins), '24H 等权涨跌'],
    [
      '科技相对黄金',
      delta(big, gold) == null ? '—' : pct(delta(big, gold)).slice(0, -1) + ' 个百分点',
      '24H 涨跌差',
    ],
    [
      '科技相对标普 ETF',
      delta(big, spy) == null ? '—' : pct(delta(big, spy)).slice(0, -1) + ' 个百分点',
      '24H 涨跌差',
    ],
    [
      '永续费率绝对值最高',
      contracts.length ? contracts[0].id : '—',
      contracts.length ? contracts[0].funding!.toFixed(4) + '% · 资金费率' : '暂无费率样本',
    ],
    [
      '期权隐波最高',
      options.length ? options[0].id : '—',
      options.length ? 'IV ' + pct(options[0].iv).replace('+', '') : '暂无 IV 样本',
    ],
  ]
  return { snapshot, observations, options, average, primary }
}

export function riskPulse(assets: Asset[], data?: Indicators) {
  const { avg, ratio: up } = breadth(
    assets.filter((a) => a.kind === 'stock'),
    '24H',
  )
  const tech = breadth(
    assets.filter((a) => mag7.includes(a.id)),
    '24H',
  ).avg
  const gold = assets.find((a) => a.id === 'XAU/USD')?.changes['24H']
  const pc = data?.equityPutCall
  if (avg == null || tech == null || gold == null || pc == null) return null
  const diff = tech - gold
  const scores = [score(up * 100), score(50 + (1 - pc) * 50), score(50 + diff * 5)]
  const value = Math.round(scores[0] * 0.4 + scores[1] * 0.38 + scores[2] * 0.22)
  return { value, scores, label: moodName(value), diff }
}
