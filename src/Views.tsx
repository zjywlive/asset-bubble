import { tr, localizeServer } from './lang.ts'
import { useEffect, useRef, useState } from 'react'
import { TextInput } from '@astryxdesign/core/TextInput'
import { ArrowDown, ArrowUp, ChartNoAxesCombined, Search, Star } from 'lucide-react'
import { Delta, Favorite, Mark, Spark } from './common.tsx'
import {
  breadth,
  intervals,
  matches,
  money,
  movement,
  pct,
  price,
  type Asset,
  type Interval,
} from './data.ts'
import { amount, fundingRate, turnover, venue } from './bubbleMetrics.ts'
import './views.css'

type Props = {
  rows: Asset[]
  period: Interval
  stars: string[]
  toggle: (id: string) => void
  open: (id: string) => void
  compare?: (id: string) => void
  compact?: boolean
  hover?: (id: string | null) => void
  highlight?: string | null
}

function heat(value?: number) {
  if (!value) return 'var(--panel)'
  const color = value > 0 ? 'var(--heat-up, #009a70)' : 'var(--heat-down, #cf284f)'
  return (
    'color-mix(in srgb, ' +
    color +
    ' ' +
    Math.min(66, 16 + Math.sqrt(Math.abs(value)) * 19) +
    '%, var(--panel))'
  )
}

export function Heatmap({ rows, period, open, stars, compare }: Props) {
  const [comparing, setComparing] = useState(false)
  const sectors = new Map<string, Asset[]>()
  for (const a of rows) {
    if (!sectors.has(a.sector)) sectors.set(a.sector, [])
    sectors.get(a.sector)!.push(a)
  }
  const scale = (a: Asset) => a.cap ?? a.size * 1e9
  const grid = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const target = grid.current!
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(target)
    return () => observer.disconnect()
  }, [])
  const count = Math.min(sectors.size, Math.max(1, Math.floor((width + 16) / 333)))
  const columns = Array.from({ length: count }, () => ({
    height: 0,
    sections: [] as [string, Asset[]][],
  }))
  const tracks = Math.max(2, Math.floor((width + 16) / Math.max(count, 1) / 111))
  for (const entry of [...sectors].sort((a, b) => b[1].length - a[1].length)) {
    const target = columns.reduce((a, b) => (a.height <= b.height ? a : b))
    entry[1].sort((a, b) => scale(b) - scale(a))
    target.sections.push(entry)
    target.height += Math.ceil((entry[1].length + (entry[1].length > tracks ? 1 : 0)) / tracks) * 66 + 48
  }
  return (
    <div className="vw-heat">
      <div className="vw-legend">
        <span>
          {tr('赛道等权涨跌', 'Equal-weight sector returns')} · {period}
        </span>
        {compare && (
          <button className="vw-compare" aria-pressed={comparing} onClick={() => setComparing(!comparing)}>
            <ChartNoAxesCombined size={16} />
            {comparing ? tr('点选资产对比', 'Choose an asset') : tr('对比', 'Compare')}
          </button>
        )}
        <span>
          {tr('跌', 'Loss')}{' '}
          {[-9, -4, -1, 0, 1, 4, 9].map((n) => (
            <i key={n} style={{ background: heat(n) }} />
          ))}{' '}
          {tr('涨', 'Gain')}
        </span>
      </div>
      <div className="vw-columns" ref={grid}>
        {columns.map((column, i) => (
          <div className="vw-column" key={i}>
            {column.sections.map(([sector, items]) => (
              <section key={sector} className="vw-sector">
                <h3>
                  {sector}
                  <Delta v={breadth(items, period).avg} />
                </h3>
                <div className="vw-tiles">
                  {items.map((a, index) => {
                    const n = movement(a, period)
                    const major = !index && items.length > tracks
                    return (
                      <button
                        key={a.id}
                        className={'vw-tile' + (major ? ' vw-major' : '')}
                        style={{ background: heat(n) }}
                        onClick={() => (comparing && compare ? compare(a.id) : open(a.id))}
                        title={[
                          a.name,
                          localizeServer(a.exchange || venue(a)),
                          price(a),
                          tr('成交额 ', 'Traded value ') + amount(a),
                        ].join(' · ')}
                        aria-label={a.id + ' ' + a.name + ' ' + pct(n) + ' ' + price(a)}
                      >
                        <span>
                          {a.id}
                          {stars.includes(a.id) && <Star size={12} fill="currentColor" />}
                        </span>
                        <b>{pct(n)}</b>
                        <small>{price(a)}</small>
                        {major && (
                          <small className="vw-amount">
                            {tr('成交额', 'Value')} {amount(a)}
                          </small>
                        )}
                      </button>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>
        ))}
      </div>
      {!rows.length && (
        <p className="vw-empty">
          {tr('当前范围没有资产，换个市场试试。', 'No assets match these filters. Try another market.')}
        </p>
      )}
    </div>
  )
}

function activity(a: Asset) {
  const value = turnover(a)
  return value == null ? '—' : (a.kind === 'option' ? 'IV ' : '') + value.toFixed(2) + '%'
}

type Sort = 'id' | 'price' | 'cap' | 'volume' | 'turnover' | 'oi' | 'funding' | Interval
const labels: Record<Sort, string> = {
  id: tr('资产', 'Asset'),
  price: tr('最新价', 'Price'),
  '1H': '1H',
  '24H': '24H',
  '7D': '7D',
  '30D': '30D',
  '1Y': '1Y',
  cap: tr('市值', 'Market cap'),
  volume: tr('成交额', 'Traded value'),
  turnover: tr('换手 / IV', 'Turnover / IV'),
  oi: tr('持仓额 OI', 'Open interest'),
  funding: tr('资金费率', 'Funding rate'),
}
function sorted(list: Asset[], key: Sort, desc: boolean) {
  const read = (a: Asset) => {
    if (key === 'volume') return a.volume ?? a.turnoverUSD
    if (key === 'turnover') return turnover(a)
    if (key === 'id' || key === 'cap' || key === 'oi' || key === 'funding' || key === 'price') return a[key]
    return movement(a, key)
  }
  return list.sort((a, b) => {
    const x = read(a),
      y = read(b)
    if (x == null || y == null) return Number(x == null) - Number(y == null)
    const d = typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y)
    return desc ? -d : d
  })
}
export function Ranking({ rows, period, open, stars, toggle, compact, hover, highlight, compare }: Props) {
  const [query, setQuery] = useState('')
  const columns = compact ? [period] : [period, ...intervals.filter((p) => p !== period)]
  const [by, setBy] = useState<Sort | null>(null)
  const [desc, setDesc] = useState(true)
  const key = compact && by && !['id', 'price', 'cap'].includes(by) ? period : (by ?? period)
  const items = sorted(
    rows.filter((a) => matches(a, query) || a.exchange?.toLowerCase().includes(query.trim().toLowerCase())),
    key,
    desc,
  )
  const scroll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = 0
  }, [query, key, desc])
  const sort = (k: Sort) => {
    setDesc(k === key ? !desc : k !== 'id')
    setBy(k === period ? null : k)
  }
  const heading = (k: Sort) => (
    <th
      key={k}
      scope="col"
      aria-sort={k === key ? (desc ? 'descending' : 'ascending') : undefined}
      className={'vw-' + k}
    >
      <button onClick={() => sort(k)}>
        {labels[k]}
        {k === key && (desc ? <ArrowDown size={13} /> : <ArrowUp size={13} />)}
      </button>
    </th>
  )
  return (
    <div className={'vw-rank' + (compact ? ' vw-compact' : '')}>
      <div className="vw-tools">
        <TextInput
          label={tr('筛选排行', 'Filter rankings')}
          htmlName="ranking"
          autoComplete="off"
          isLabelHidden
          value={query}
          onChange={setQuery}
          hasClear
          placeholder={tr('代码、名称、赛道、交易所…', 'Symbol, name, sector, exchange…')}
          startIcon={<Search size={16} />}
          width="100%"
        />
        {!compact && (
          <small className="vw-hint">
            {tr(
              '≈ 为当日估算成交额，其余为 24H 成交额。期权显示 IV，— 表示暂无数据。',
              '≈ Estimated session value. Other values cover 24h. Options show implied volatility (IV). — Unavailable.',
            )}
          </small>
        )}
        <span role="status">
          {items.length} {tr('项', items.length === 1 ? 'asset' : 'assets')}
        </span>
      </div>
      <div className="vw-scroll" ref={scroll}>
        <table
          aria-label={compact ? tr('分屏资产排行', 'Split view rankings') : tr('深度排行', 'Asset rankings')}
        >
          <thead>
            <tr>
              <th scope="col" aria-label={tr('自选', 'Watchlist')}></th>
              {!compact && (
                <th scope="col" className="vw-number">
                  {tr('排名', 'Rank')}
                </th>
              )}
              {heading('id')}
              {compare && !compact && (
                <th scope="col" className="vw-pair">
                  {tr('对比', 'Pair')}
                </th>
              )}
              {heading('price')}
              {columns.map(heading)}
              {heading('cap')}
              {!compact && (
                <>
                  {heading('turnover')}
                  {heading('volume')}
                  {heading('oi')}
                  {heading('funding')}
                  <th scope="col">{tr('赛道', 'Sector')}</th>
                </>
              )}
              <th scope="col" className="vw-trend">
                {period} {tr('走势', 'trend')}
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((a, i) => (
              <tr
                key={a.id}
                className={highlight === a.id ? 'vw-highlight' : ''}
                onMouseEnter={() => hover?.(a.id)}
                onMouseLeave={() => hover?.(null)}
                onFocus={() => hover?.(a.id)}
                onBlur={() => hover?.(null)}
                onClick={(e) => {
                  if (!(e.target as HTMLElement).closest('button')) open(a.id)
                }}
              >
                <td>
                  <Favorite a={a} on={stars.includes(a.id)} toggle={toggle} />
                </td>
                {!compact && <td className="vw-number">{i + 1}</td>}
                <td className="vw-id">
                  <button onClick={() => open(a.id)}>
                    {!compact && <Mark a={a} />}
                    <span>
                      <b>{a.id}</b>
                      <small title={a.name}>
                        {localizeServer(a.exchange || venue(a))}
                        {!compact && ' · ' + a.name}
                      </small>
                    </span>
                  </button>
                </td>
                {compare && !compact && (
                  <td className="vw-pair">
                    <button
                      aria-label={tr('对比 ', 'Compare ') + a.id}
                      title={tr('加入对比', 'Add to comparison')}
                      className="vw-compare"
                      onClick={() => compare(a.id)}
                    >
                      <ChartNoAxesCombined size={17} />
                    </button>
                  </td>
                )}
                <td className="vw-price">
                  {price(a)}
                  {a.reference && !compact && <small>{a.reference}</small>}
                  {compact && (
                    <small>
                      {tr('市值', 'Cap')} {money(a.cap)}
                    </small>
                  )}
                </td>
                {columns.map((p) => (
                  <td key={p} className={p === period ? 'vw-current' : ''}>
                    <Delta v={movement(a, p)} />
                  </td>
                ))}
                <td className="vw-cap">{money(a.cap)}</td>
                {!compact && (
                  <>
                    <td>{activity(a)}</td>
                    <td>{amount(a)}</td>
                    <td>{money(a.oi)}</td>
                    <td>{fundingRate(a.funding)}</td>
                    <td>{a.sector}</td>
                  </>
                )}
                <td className="vw-trend">
                  <Spark a={a} period={period} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items.length && (
          <div className="vw-empty">
            {query ? (
              <>
                {tr('未找到匹配的资产。', 'No matching assets. ')}
                <button onClick={() => setQuery('')}>{tr('清空搜索', 'Clear search')}</button>
              </>
            ) : (
              tr('当前范围没有资产，换个市场试试。', 'No assets match these filters. Try another market.')
            )}
          </div>
        )}
      </div>
    </div>
  )
}
