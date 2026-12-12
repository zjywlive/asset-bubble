import { tr, locale, localizeServer } from './lang.ts'
import { useEffect, useMemo, useState } from 'react'
import { type Asset, type Snapshot, type Interval, demo, enrich, periods, line } from './data.ts'
import type { Prefs } from './preferences.ts'
export type Summary = {
  asOf: string
  cap?: number
  volume?: number
  capChange?: number
  btcShare?: number
  ethShare?: number
  fear?: number
  etfFlow?: number
  errors: string[]
}
type Tick = { price: number; change: number; time: number }
const products = ['BTC', 'ETH', 'SOL', 'XRP', 'DOGE', 'LINK', 'ADA', 'LTC', 'AVAX', 'SUI'].map(
  (s) => s + '-USD',
)
function useStream(enabled: boolean) {
  const [ticks, update] = useState<Record<string, Tick>>({})
  const [connected, mark] = useState(false)
  useEffect(() => {
    update({})
    mark(false)
    if (!enabled) return
    let socket: WebSocket | undefined,
      closed = false,
      retry = 0,
      last = 0
    const next: Record<string, Tick> = {}
    const connect = () => {
      if (closed) return
      socket = new WebSocket('wss://advanced-trade-ws.coinbase.com')
      socket.onopen = () =>
        socket?.send(JSON.stringify({ type: 'subscribe', channel: 'ticker', product_ids: products }))
      socket.onclose = () => {
        if (!closed) {
          last = 0
          for (const k of Object.keys(next)) delete next[k]
          mark(false)
          update({})
          retry = window.setTimeout(connect, 30000)
        }
      }
      socket.onmessage = (e) => {
        try {
          const { events, timestamp } = JSON.parse(e.data)
          const time = Date.parse(timestamp)
          if (!Number.isFinite(time) || Math.abs(Date.now() - time) > 60000) return
          for (const event of events)
            for (const t of event.tickers ?? []) {
              if (
                !products.includes(t.product_id) ||
                !(Number(t.price) > 0) ||
                !Number.isFinite(+t.price) ||
                !Number.isFinite(+t.price_percent_chg_24_h)
              )
                continue
              next[t.product_id.split('-')[0]] = { price: +t.price, change: +t.price_percent_chg_24_h, time }
              last = Date.now()
            }
        } catch {}
      }
    }
    connect()
    const timer = setInterval(() => {
      if (closed || document.hidden) return
      const now = Date.now()
      const current = Object.entries(next).filter(([, tick]) => now - tick.time < 30000)
      mark(current.length > 0 && now - last < 30000)
      update((prev) =>
        current.length === Object.keys(prev).length && current.every(([id, t]) => prev[id] === t)
          ? prev
          : Object.fromEntries(current),
      )
    }, 2500)
    return () => {
      closed = true
      clearInterval(timer)
      clearTimeout(retry)
      socket?.close()
    }
  }, [enabled])
  return { ticks, connected }
}
export function referenceQuotes(rows: Asset[], currency: Prefs['reference']): Asset[] {
  if (currency === 'USD') return rows
  const direct = rows.find((a) => a.id === 'USD/' + currency)
  const inverse = rows.find((a) => a.id === currency + '/USD')
  const rate = direct?.price ?? (inverse && 1 / inverse.price)
  if (!rate || !Number.isFinite(rate)) return rows
  const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: 7 })
  return rows.map((a) =>
    (!a.currency || a.currency === 'USD') && !['bond', 'forex', 'perp'].includes(a.kind)
      ? { ...a, reference: '≈ ' + format.format(rate * a.price) + ' ' + currency }
      : a,
  )
}
export function useQuotes({ offline, stream, refresh, reference }: Prefs) {
  const [time, setTime] = useState(Date.now),
    [snap, setSnap] = useState<Snapshot | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [loading, setLoading] = useState(!offline),
    [failure, setFailure] = useState(false),
    [nonce, retry] = useState(0)
  useEffect(() => {
    if (offline) {
      setSnap(null)
      setSummary(null)
      setFailure(false)
      setLoading(false)
      setTime(Date.now())
      return
    }
    const controller = new AbortController()
    async function load() {
      setLoading(true)
      try {
        const res = await fetch('/api/market', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(14000)]),
        })
        if (!res.ok) throw Error()
        const data: Snapshot = await res.json()
        if (!data.assets.length) throw Error()
        if (!controller.signal.aborted) {
          setSnap({ ...data, errors: data.errors.map(localizeServer) })
          setFailure(false)
        }
      } catch {
        if (!controller.signal.aborted) setFailure(true)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    const overview = () =>
      fetch('/api/context', { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!controller.signal.aborted) setSummary(d)
        })
        .catch(() => {})
    void load()
    void overview()
    const timer = refresh
      ? setInterval(() => {
          if (!document.hidden) void load()
        }, refresh * 1000)
      : undefined
    const extra = refresh
      ? setInterval(
          () => {
            if (!document.hidden) void overview()
          },
          Math.max(300, refresh) * 1000,
        )
      : undefined
    return () => {
      controller.abort()
      clearInterval(timer)
      clearInterval(extra)
    }
  }, [offline, nonce, refresh])
  const current = offline ? null : snap
  useEffect(() => {
    if (current || !refresh) return
    const i = setInterval(() => {
      if (!document.hidden) setTime(Date.now())
    }, 5000)
    return () => clearInterval(i)
  }, [current, refresh])
  const { ticks, connected } = useStream(!!current && !current.external && stream && !failure)
  const base = useMemo(() => (current ? enrich(current.assets) : demo(time)), [current, time])
  const assets = useMemo(
    () =>
      referenceQuotes(
        base.map((a) => {
          const t = ticks[a.id]
          if (!t || !current || current.external || a.kind !== 'crypto' || t.time <= Date.parse(a.at))
            return a
          const changes = { ...a.changes, '24H': t.change }
          for (const p of ['1H', '7D', '30D', '1Y'] as const) {
            const old = a.changes[p]
            if (old != null) changes[p] = (((1 + old / 100) * t.price) / a.price - 1) * 100
          }
          return {
            ...a,
            price: t.price,
            changes,
            at: new Date(t.time).toISOString(),
            source: tr('Coinbase 实时 · 基准 ', 'Coinbase live · Reference: ') + a.source,
          }
        }),
        reference,
      ),
    [base, ticks, current, reference],
  )
  const status = offline
    ? tr('模拟行情', 'Simulated')
    : !current
      ? loading
        ? tr('模拟预览 · 正在连接', 'Connecting · Demo')
        : tr('离线模拟', 'Offline · Demo')
      : failure
        ? tr('缓存行情', 'Cached quotes')
        : current.external
          ? tr('自定义行情', 'Custom feed')
          : current.fallback
            ? tr('公开行情 · 已回退', 'Public fallback')
            : current.errors.length
              ? tr('部分行情', 'Partial data')
              : tr('公开行情', 'Public feeds')
  return {
    assets,
    base,
    snap: current,
    summary: current ? summary : null,
    simulated: !current,
    status,
    loading,
    failure,
    connected,
    stamp: new Date(current?.asOf ?? time),
    refresh: () => {
      retry((n) => n + 1)
      setTime(Date.now())
    },
  }
}
export type Quotes = ReturnType<typeof useQuotes>

// Compare each quote to its own period baseline, never to a future sample.
export function replay(rows: Asset[], p: Interval, fraction: number) {
  return rows.flatMap((a) => {
    const { prices, times } = line(a, p)
    if (prices.length < 2 || a.changes[p] == null) return []
    const cutoff = Date.parse(a.at) - (1 - fraction) * periods[p]
    let i = times.length - 1
    while (i >= 0 && times[i] > cutoff) i--
    if (i < 0) return []
    return [
      {
        ...a,
        reference: undefined,
        price: prices[i],
        changes: { [p]: (prices[i] / prices[0] - 1) * 100 },
        at: new Date(times[i]).toISOString(),
        source: tr('回放 · ', 'Replay · ') + a.source,
      },
    ]
  })
}
