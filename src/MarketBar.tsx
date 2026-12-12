import { useLayoutEffect, useRef, useState } from 'react'
import {
  Globe2,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  ChevronLeft,
  SlidersHorizontal,
  Plus,
  Radio,
  Activity,
  ChevronDown,
  Star,
  ArrowDownUp,
} from 'lucide-react'
import { Button } from '@astryxdesign/core/Button'
import { Action, Period, Delta } from './common.tsx'
import { breadth, markets, money, type Asset, type Interval } from './data.ts'
import { directions, scopes, mixedKinds, baseFilter, type Filter, type Prefs } from './preferences.ts'
import { flowMood } from './context.ts'
import type { Quotes } from './quotes.ts'
import type { Panel } from './Navigation.tsx'
import { Option } from './Settings.tsx'
export function Overview({
  quotes,
  source,
  show,
}: {
  quotes: Quotes
  source: () => void
  show: (k: Panel) => void
}) {
  const { summary: s, assets } = quotes
  const mood = flowMood(assets, s ?? undefined)
  const notes = s
    ? [
        ['加密总市值', money(s.cap)],
        ['24H 成交', money(s.volume)],
        ['BTC 占比', s.btcShare == null ? '—' : s.btcShare.toFixed(1) + '%'],
        ['ETH 占比', s.ethShare == null ? '—' : s.ethShare.toFixed(1) + '%'],
      ]
    : []
  return (
    <div className="overview">
      <div className="context-metrics">
        {notes.length ? (
          notes.map(([name, value], i) => (
            <span key={name}>
              {name}
              <b>{value}</b>
              {!i && s?.capChange != null && <Delta v={Math.round(s.capChange * 100) / 100} />}
            </span>
          ))
        ) : (
          <span>
            <Activity size={16} />
            {quotes.simulated ? '模拟数据 · 不代表实际行情' : '正在读取市场概览…'}
          </span>
        )}
      </div>
      {mood && (
        <button className="mood-short" onClick={() => show('sentiment')} title="加密资金情绪 · 查看计算口径">
          <span aria-hidden style={{ '--portion': mood.value / 100 } as React.CSSProperties} />
          {mood.value} {mood.label}
        </button>
      )}
      <button
        className="source"
        onClick={source}
        aria-label={'行情来源，' + quotes.status}
        title="查看来源与刷新设置"
      >
        <i className={quotes.simulated || quotes.failure || quotes.snap?.errors.length ? 'warn' : ''} />
        {quotes.status}
        {quotes.connected && <Radio aria-label="部分现货实时" size={14} />}
        <ChevronDown size={13} />
      </button>
    </div>
  )
}
type BarProps = {
  prefs: Prefs
  filter: Filter
  update: (f: Filter) => void
  setP: (period: Interval) => void
  market: Asset[]
  show: (k: Panel) => void
}
export function MarketBar({ prefs, filter, update, setP, market, show }: BarProps) {
  const { scope, sector, direction, mixed } = filter
  const parts = new Map<string, Asset[]>()
  for (const a of market) {
    if (!parts.has(a.sector)) parts.set(a.sector, [])
    parts.get(a.sector)!.push(a)
  }
  const strip = useRef<HTMLDivElement>(null)
  const [scroll, setScroll] = useState({ before: false, after: false })
  function measure() {
    const el = strip.current
    if (!el) return
    const before = el.scrollLeft > 1,
      after = el.scrollLeft + el.clientWidth + 1 < el.scrollWidth
    setScroll((prev) => (prev.before === before && prev.after === after ? prev : { before, after }))
  }
  function browse(direction: number) {
    const el = strip.current
    if (el)
      el.scrollBy({
        left: direction * el.clientWidth * 0.8,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      })
  }
  useLayoutEffect(() => {
    const el = strip.current
    if (!el) return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    for (const child of el.children) observer.observe(child)
    if (!sector) el.scrollLeft = 0
    else el.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    measure()
    return () => observer.disconnect()
  }, [scope, sector, prefs.showSectors, Array.from(parts.keys()).join('|')])
  const active = !!sector || direction !== 'all' || (scope === 'all' && mixed.length !== mixedKinds.length)
  const entries = Object.entries(scopes).filter(([k]) => k !== 'holdings' || scope === 'holdings')
  return (
    <>
      <div className="filters">
        <div className="markets" role="group" aria-label="选择市场">
          {entries.map(([k, label]) => (
            <button
              key={k}
              aria-pressed={scope === k}
              onClick={(e) => {
                update({ ...baseFilter, scope: k, mixed })
                e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' })
              }}
            >
              {k === 'all' && <Globe2 />}
              {k === 'star' && <Star />}
              {label}
            </button>
          ))}
        </div>
        <div className="period-row">
          <Period value={prefs.period} set={setP} />
          <Action icon={<SlidersHorizontal />} label="筛选资产" active={active} run={() => show('filter')} />
          <Action icon={<Plus />} label="保存视图" run={() => show('views')} />
        </div>
      </div>
      {prefs.showSectors && (
        <div className="sector-bar">
          <div ref={strip} onScroll={measure} className="sector-scroll" role="group" aria-label="赛道涨跌">
            {([['', market], ...parts.entries()] as [string, Asset[]][]).map(([k, group]) => (
              <button
                key={k}
                aria-pressed={k === sector}
                onClick={() => update({ ...filter, sector: k === sector ? '' : k })}
              >
                {k || '全部赛道'}
                <Delta v={breadth(group, prefs.period).avg} />
              </button>
            ))}
          </div>
          {(scroll.before || scroll.after) && (
            <div className="sector-paging">
              <button
                type="button"
                title="上一组赛道"
                aria-label="上一组赛道"
                disabled={!scroll.before}
                onClick={() => browse(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                title="下一组赛道"
                aria-label="下一组赛道"
                disabled={!scroll.after}
                onClick={() => browse(1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
          <button className="sector-filter" onClick={() => show('filter')}>
            <ArrowDownUp size={14} />
            {directions[direction]}
            <ChevronDown size={13} />
          </button>
        </div>
      )}
    </>
  )
}
export function FilterPanel({
  current,
  available,
  apply,
}: {
  current: Filter
  available: Asset[]
  apply: (f: Filter) => void
}) {
  const [value, set] = useState(current)
  const sectors = Object.fromEntries([
    ['', '全部赛道'],
    ...Array.from(new Set(available.map((a) => a.sector))).map((v) => [v, v]),
  ])
  return (
    <div className="settings">
      <label>
        市场范围
        <Option
          name="市场范围"
          options={scopes as Record<string, string>}
          value={value.scope}
          set={(scope) => set({ ...value, scope, sector: '' })}
        />
      </label>
      {value.scope === 'all' && (
        <>
          <h3>混排市场</h3>
          <div className="mixed">
            {mixedKinds.map((k) => (
              <button
                key={k}
                aria-pressed={value.mixed.includes(k)}
                disabled={value.mixed.length === 1 && value.mixed[0] === k}
                onClick={() =>
                  set({
                    ...value,
                    sector: '',
                    mixed: value.mixed.includes(k) ? value.mixed.filter((m) => m !== k) : [...value.mixed, k],
                  })
                }
              >
                {markets[k]}
              </button>
            ))}
          </div>
        </>
      )}
      {value.scope === current.scope && value.mixed === current.mixed && (
        <label>
          细分赛道
          <Option
            name="细分赛道"
            options={sectors}
            value={value.sector}
            set={(sector) => set({ ...value, sector })}
          />
        </label>
      )}
      <label>
        涨跌方向
        <Option
          name="涨跌方向"
          options={directions}
          value={value.direction}
          set={(direction) => set({ ...value, direction })}
        />
      </label>
      <div className="spread">
        <Button label="重置筛选" onClick={() => set({ ...baseFilter, scope: current.scope })} />
        <Button label="应用筛选" variant="primary" onClick={() => apply(value)} />
      </div>
    </div>
  )
}
export function Status({
  rows,
  p,
  quotes,
  source,
  summary,
}: {
  rows: Asset[]
  p: Interval
  quotes: Quotes
  summary: boolean
  source: () => void
}) {
  const { up, down, flat, missing } = breadth(rows, p)
  return (
    <footer>
      <div className="breadth">
        <span className="total">{rows.length} 个标的</span>
        <span className="gain">
          <ArrowUpRight />
          上涨 {up}
        </span>
        <span className="ratio">
          <i style={{ width: (up / (rows.length || 1)) * 100 + '%' }} />
          <i style={{ width: (down / (rows.length || 1)) * 100 + '%' }} />
        </span>
        <span className="loss">
          <ArrowDownRight />
          下跌 {down}
        </span>
        <span className="flat">
          持平 {flat}
          {missing > 0 && ' · 缺值 ' + missing}
        </span>
      </div>
      <button className="foot-source" onClick={source}>
        <span className={summary ? 'only-small' : ''}>{quotes.status}</span>
        <span className="wide-time">
          {quotes.simulated ? '演示时间' : '快照时间'}{' '}
          {quotes.stamp.toLocaleTimeString('zh-CN', { hour12: false })}
        </span>
        <ChevronRight size={14} />
      </button>
    </footer>
  )
}
