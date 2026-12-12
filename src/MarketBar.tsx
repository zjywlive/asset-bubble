import { en, locale, switchLanguage, tr } from './lang.ts'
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
        [tr('加密总市值', 'Crypto cap'), money(s.cap)],
        [tr('24H 成交', '24H volume'), money(s.volume)],
        [tr('BTC 占比', 'BTC share'), s.btcShare == null ? '—' : s.btcShare.toFixed(1) + '%'],
        [tr('ETH 占比', 'ETH share'), s.ethShare == null ? '—' : s.ethShare.toFixed(1) + '%'],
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
            {quotes.simulated
              ? tr('模拟数据 · 不代表实际行情', 'Simulated data · Illustrative prices only')
              : tr('正在读取市场概览…', 'Loading market overview…')}
          </span>
        )}
      </div>
      {mood && (
        <button
          className="mood-short"
          onClick={() => show('sentiment')}
          title={tr('加密资金情绪 · 查看计算口径', 'Crypto sentiment · View methodology')}
        >
          <span aria-hidden style={{ '--portion': mood.value / 100 } as React.CSSProperties} />
          {mood.value} {mood.label}
        </button>
      )}
      <button className="language-toggle" lang={en ? 'zh-CN' : 'en'} onClick={switchLanguage}>
        {en ? '中文' : 'EN'}
      </button>
      <button
        className="source"
        onClick={source}
        aria-label={tr('行情来源，', 'Data source, ') + quotes.status}
        title={tr('查看来源与刷新设置', 'Data sources and refresh settings')}
      >
        <i className={quotes.simulated || quotes.failure || quotes.snap?.errors.length ? 'warn' : ''} />
        {quotes.status}
        {quotes.connected && (
          <Radio aria-label={tr('部分现货实时', 'Live updates for selected spot pairs')} size={14} />
        )}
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
        <div className="markets" role="group" aria-label={tr('选择市场', 'Choose a market')}>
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
          <Action
            icon={<SlidersHorizontal />}
            label={tr('筛选资产', 'Filter assets')}
            active={active}
            run={() => show('filter')}
          />
          <Action icon={<Plus />} label={tr('保存视图', 'Save view')} run={() => show('views')} />
        </div>
      </div>
      {prefs.showSectors && (
        <div className="sector-bar">
          <div
            ref={strip}
            onScroll={measure}
            className="sector-scroll"
            role="group"
            aria-label={tr('赛道涨跌', 'Sector performance')}
          >
            {([['', market], ...parts.entries()] as [string, Asset[]][]).map(([k, group]) => (
              <button
                key={k}
                aria-pressed={k === sector}
                onClick={() => update({ ...filter, sector: k === sector ? '' : k })}
              >
                {k || tr('全部赛道', 'All sectors')}
                <Delta v={breadth(group, prefs.period).avg} />
              </button>
            ))}
          </div>
          {(scroll.before || scroll.after) && (
            <div className="sector-paging">
              <button
                type="button"
                title={tr('上一组赛道', 'Previous sectors')}
                aria-label={tr('上一组赛道', 'Previous sectors')}
                disabled={!scroll.before}
                onClick={() => browse(-1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                title={tr('下一组赛道', 'Next sectors')}
                aria-label={tr('下一组赛道', 'Next sectors')}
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
    ['', tr('全部赛道', 'All sectors')],
    ...Array.from(new Set(available.map((a) => a.sector))).map((v) => [v, v]),
  ])
  return (
    <div className="settings">
      <label>
        {tr('市场范围', 'Market')}
        <Option
          name={tr('市场范围', 'Market')}
          options={scopes as Record<string, string>}
          value={value.scope}
          set={(scope) => set({ ...value, scope, sector: '' })}
        />
      </label>
      {value.scope === 'all' && (
        <>
          <h3>{tr('混排市场', 'Included markets')}</h3>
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
          {tr('细分赛道', 'Sector')}
          <Option
            name={tr('细分赛道', 'Sector')}
            options={sectors}
            value={value.sector}
            set={(sector) => set({ ...value, sector })}
          />
        </label>
      )}
      <label>
        {tr('涨跌方向', 'Direction')}
        <Option
          name={tr('涨跌方向', 'Direction')}
          options={directions}
          value={value.direction}
          set={(direction) => set({ ...value, direction })}
        />
      </label>
      <div className="spread">
        <Button
          label={tr('重置筛选', 'Reset filters')}
          onClick={() => set({ ...baseFilter, scope: current.scope })}
        />
        <Button label={tr('应用筛选', 'Apply filters')} variant="primary" onClick={() => apply(value)} />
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
        <span className="total">
          {rows.length} {tr('个标的', rows.length === 1 ? 'asset' : 'assets')}
        </span>
        <span className="gain">
          <ArrowUpRight />
          {tr('上涨', 'Up')} {up}
        </span>
        <span className="ratio">
          <i style={{ width: (up / (rows.length || 1)) * 100 + '%' }} />
          <i style={{ width: (down / (rows.length || 1)) * 100 + '%' }} />
        </span>
        <span className="loss">
          <ArrowDownRight />
          {tr('下跌', 'Down')} {down}
        </span>
        <span className="flat">
          {tr('持平', 'Flat')} {flat}
          {missing > 0 && tr(' · 缺值 ', ' · Missing ') + missing}
        </span>
      </div>
      <button className="foot-source" onClick={source}>
        <span className={summary ? 'only-small' : ''}>{quotes.status}</span>
        <span className="wide-time">
          {quotes.simulated ? tr('演示时间', 'Demo') : tr('快照时间', 'Snapshot')}{' '}
          {quotes.stamp.toLocaleTimeString(locale, { hour12: false })}
        </span>
        <ChevronRight size={14} />
      </button>
    </footer>
  )
}
