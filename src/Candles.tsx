import { tr, locale, localizeServer } from './lang.ts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { type Asset, type Candle, type Horizon, periods, price } from './data.ts'

type History = {
  candles: Candle[]
  source: string
  errors: string[]
  shares?: number
  pe?: number
  sharesAsOf?: string
  peFiscalEnd?: string
}

export function useCandles(a: Asset, period: Horizon, simulated: boolean): History | undefined {
  const from = Date.parse(a.at) - periods[period]
  const short = period === '24H' || period === '1H'
  const embedded = (short ? a.intradayCandles : a.candles)?.filter(
    (c) => c.time >= from && c.time <= Date.parse(a.at),
  )
  // The snapshot only carries one month of perpetual bars and hourly intraday samples.
  const requested =
    !simulated &&
    !a.source.startsWith('自定义 · ') &&
    !a.source.startsWith('Custom · ') &&
    (!embedded?.length || (a.kind === 'perp' && (period === '1Y' || period === '1H')))
  const url = '/api/candles?' + new URLSearchParams({ id: a.id, period })
  const [result, setResult] = useState<{ key: string; data: History }>()
  // Bound refetches when a quote arrives on every WebSocket tick.
  const key = url + '&minute=' + Math.floor(Date.parse(a.at) / 60000)
  useEffect(() => {
    if (!requested) return
    const controller = new AbortController()
    async function load() {
      let data: History
      try {
        const response = await fetch(url, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        })
        if (!response.ok) throw Error()
        data = await response.json()
        if (!Array.isArray(data.candles)) throw Error()
      } catch {
        data = {
          candles: [],
          source: '',
          errors: [tr('K 线暂时无法加载，请稍后重试。', 'Could not load candles. Try again later.')],
        }
      }
      if (!controller.signal.aborted) setResult({ key, data })
    }
    void load()
    return () => controller.abort()
  }, [url, requested, key])
  if (!requested) return { candles: embedded ?? [], source: a.source, errors: [], pe: a.pe, shares: a.shares }
  return result?.key === key ? result.data : undefined
}

const stamp = (time: number, short: boolean) =>
  new Date(time).toLocaleString(
    locale,
    short ? { hour: '2-digit', minute: '2-digit', hour12: false } : { month: '2-digit', day: '2-digit' },
  )

export function Candles({ a, period, history }: { a: Asset; period: Horizon; history?: History }) {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(480)
  const [selected, select] = useState<number | null>(null)
  useLayoutEffect(() => {
    const box = ref.current!
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(165, Math.floor(entry.contentRect.width))),
    )
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  const candles = history?.candles ?? []
  if (!candles.length)
    return (
      <div className="cmp-empty" ref={ref} role="status">
        {!history
          ? tr('正在获取 K 线…', 'Loading candles…')
          : localizeServer(history.errors?.[0] ?? '') ||
            tr(
              '暂无当前周期的开高低收数据，请切换周期或查看折线。',
              'No OHLC data for this period. Try another period or switch to the line chart.',
            )}
      </div>
    )
  const short = period === '1H' || period === '24H'
  const high = Math.max(...candles.map((c) => c.high))
  const low = Math.min(...candles.map((c) => c.low))
  const values = Array.from({ length: 5 }, (_, i) => high - ((high - low) * i) / 4)
  const axis = (n: number) => price(a, n).replace(' USDT', '')
  const left = Math.max(...values.map((v) => axis(v).length)) * 7 + 14
  const inner = Math.max(1, width - left - 6)
  const step = inner / candles.length
  const x = (i: number) => left + step * (i + 0.5)
  const y = (p: number) => (high === low ? 102 : 10 + ((high - p) / (high - low)) * 184)
  const cur = Math.min(selected ?? candles.length - 1, candles.length - 1)
  const bar = candles[cur]
  const time = new Date(bar.time).toLocaleString(locale, { hour12: false })
  const labels = [
    [tr('开', 'Open'), bar.open],
    [tr('高', 'High'), bar.high],
    [tr('低', 'Low'), bar.low],
    [tr('收', 'Close'), bar.close],
  ] as const
  const readout = labels.map(([label, value]) => label + ' ' + price(a, value)).join(tr('，', ', '))
  const ticks = [
    ...new Set([0, ...(width > 420 ? [Math.floor(candles.length / 2)] : []), candles.length - 1]),
  ]
  function inspect(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    select(
      Math.min(
        candles.length - 1,
        Math.max(0, Math.floor((((e.clientX - r.left) * width) / r.width - left) / step)),
      ),
    )
  }
  return (
    <div ref={ref} className="dt-bars">
      <div className="dt-ohlc">
        {labels.map(([k, v]) => (
          <span key={k}>
            {k} <b>{axis(v)}</b>
          </span>
        ))}
        <small>
          {time} · {localizeServer(history?.source ?? '')}
        </small>
      </div>
      <svg
        className="cmp-plot"
        viewBox={'0 0 ' + width + ' 225'}
        width={width}
        height={225}
        tabIndex={0}
        role="slider"
        aria-label={
          period +
          tr(
            ' K 线，使用方向键查看每根 K 线',
            ' candlestick chart. Use the arrow keys to inspect individual candles.',
          )
        }
        aria-valuemin={1}
        aria-valuemax={candles.length}
        aria-valuenow={cur + 1}
        aria-valuetext={time + ' ' + readout}
        onPointerDown={inspect}
        onPointerMove={inspect}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') select(null)
        }}
        onBlur={() => select(null)}
        onKeyDown={(e) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
          e.preventDefault()
          select(
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? candles.length - 1
                : Math.max(0, Math.min(candles.length - 1, cur + (e.key === 'ArrowLeft' ? -1 : 1))),
          )
        }}
      >
        {(high === low ? [high] : values).map((v, i) => (
          <g key={i}>
            <line x1={left} x2={width - 5} y1={y(v)} y2={y(v)} stroke="var(--line)" />
            <text x={left - 8} y={y(v) + 4} textAnchor="end" fontSize={12} fill="var(--muted)">
              {axis(v)}
            </text>
          </g>
        ))}
        {candles.map((c, i) => {
          const w = Math.max(0.55, Math.min(21, step * 0.68))
          return (
            <g key={c.time} className={c.close === c.open ? 'flat' : c.close > c.open ? 'gain' : 'loss'}>
              <line
                x1={x(i)}
                x2={x(i)}
                y1={y(c.high)}
                y2={y(c.low)}
                stroke="currentColor"
                strokeWidth={Math.min(1, step * 0.9)}
              />
              <rect
                x={x(i) - w / 2}
                y={Math.min(y(c.open), y(c.close))}
                width={w}
                height={Math.max(1, Math.abs(y(c.open) - y(c.close)))}
                fill="currentColor"
              />
            </g>
          )
        })}
        {ticks.map((i, j) => (
          <text
            key={i}
            x={x(i)}
            textAnchor={j === 0 ? 'start' : j === ticks.length - 1 ? 'end' : 'middle'}
            fontSize={12}
            fill="var(--muted)"
            y={218}
          >
            {stamp(candles[i].time, short)}
          </text>
        ))}
        {selected != null && (
          <line x1={x(cur)} x2={x(cur)} y1={6} y2={199} stroke="var(--text)" strokeDasharray="3 3" />
        )}
      </svg>
    </div>
  )
}
