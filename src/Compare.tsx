import { tr, en, locale, localizeServer } from './lang.ts'
import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { ArrowLeftRight, Crown, Download, Shuffle, X } from 'lucide-react'
import { Action, Delta, Period } from './common'
import {
  type Asset,
  type Interval,
  type Horizon,
  intervals,
  kinds,
  line,
  money,
  movement,
  pct,
  periods,
  price,
  relative as normalize,
} from './data.ts'
import { amount } from './bubbleMetrics.ts'
import './compare.css'

const colors = ['#76c6ff', '#50e2b9', '#ffc467', '#ff8fa8']
const seriesColor = (i: number) => 'var(--cmp-' + i + ', ' + colors[i] + ')'
const pairs = [
  ['BTC', 'NVDA'],
  ['BTC', 'XAU/USD'],
  ['ETH', 'SOL'],
  ['TSLA', 'DOGE'],
  ['SPY', 'BTC'],
]
const groups = [
  ['NVDA', 'AAPL', 'BTC', 'XAU/USD'],
  ['BTC', 'ETH', 'SOL', 'MSTR'],
  ['TSLA', 'NVDA', 'PLTR', 'COIN'],
]
const stamp = (at: string) =>
  new Date(at).toLocaleString(locale, {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
function offset(period: Horizon, fraction: number) {
  const minutes = Math.round((periods[period] * (1 - fraction)) / 60000)
  if (period === '1Y' && minutes) return Math.round(minutes / 1440) + tr(' 天前', 'd ago')
  if (!minutes) return tr('最新', 'Now')
  if (minutes % 1440 === 0) return minutes / 1440 + tr(' 天前', 'd ago')
  if (minutes % 60 === 0) return minutes / 60 + tr(' 小时前', 'h ago')
  return minutes + tr(' 分前', 'm ago')
}

// The standalone file contains its own labels and colors even without the app stylesheet.
function exportChart(svg: SVGSVGElement, assets: Asset[], period: Horizon, simulated: boolean) {
  const chart = svg.cloneNode(true) as SVGSVGElement
  chart.querySelector('[data-cursor]')?.remove()
  chart.querySelectorAll('polyline').forEach((path) => {
    path.setAttribute('stroke', colors[Number(path.dataset.series)])
  })
  const width = Math.max(en ? 740 : 580, svg.viewBox.baseVal.width)
  const height = svg.viewBox.baseVal.height
  const scale = width / svg.viewBox.baseVal.width
  const ns = 'http://www.w3.org/2000/svg'
  const output = document.createElementNS(ns, 'svg')
  const h = Math.ceil(height * scale) + 70 + assets.length * 25
  output.setAttribute('width', String(width + 40))
  output.setAttribute('height', String(h))
  output.setAttribute('font-family', 'sans-serif')
  output.setAttribute('font-size', '14')
  const bg = document.createElementNS(ns, 'rect')
  bg.setAttribute('width', '100%')
  bg.setAttribute('height', '100%')
  bg.setAttribute('fill', '#11161e')
  output.append(bg)
  const label = (s: string, y: number, color: string) => {
    const el = document.createElementNS(ns, 'text')
    el.setAttribute('x', '20')
    el.setAttribute('y', String(y))
    el.setAttribute('fill', color)
    el.textContent = s
    output.append(el)
  }
  label(
    'Asset Bubble   /   ' +
      period +
      tr(' 相对涨跌幅   /   ', ' return   /   ') +
      (simulated ? tr('模拟行情', 'Simulated data') : tr('联网报价', 'Online data')) +
      tr('   /   各自最新报价对齐', '   /   Aligned to latest quotes'),
    30,
    '#f3f6fa',
  )
  assets.forEach((a, i) =>
    label(
      a.id +
        '    ' +
        pct(movement(a, period)) +
        '    ' +
        a.at +
        '    ' +
        (a.changes[period] != null && line(a, period).prices.length >= 2
          ? localizeServer(a.source)
          : tr('无历史曲线', 'No price history')),
      58 + i * 25,
      colors[i],
    ),
  )
  chart.setAttribute('x', '20')
  chart.setAttribute('y', String(52 + assets.length * 25))
  chart.setAttribute('width', String(width))
  chart.setAttribute('height', String(height * scale))
  output.append(chart)
  const href = URL.createObjectURL(
    new Blob([new XMLSerializer().serializeToString(output)], { type: 'image/svg+xml;charset=utf-8' }),
  )
  const a = document.createElement('a')
  a.href = href
  a.download = 'Asset-Bubble-' + period + '.svg'
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 2000)
}

type ChartProps = { assets: Asset[]; period: Horizon; relative?: boolean; simulated?: boolean }
export function Chart({ assets, period, relative = false, simulated = false }: ChartProps) {
  const ref = useRef<HTMLDivElement>(null)
  const svg = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(600)
  const [cursor, setCursor] = useState<number | null>(null)
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(Math.max(180, Math.floor(entry.contentRect.width))),
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  const entries = assets.map((asset, i) => {
    const series = line(asset, period)
    const values = (relative ? normalize(series) : series).prices
    const color = relative ? seriesColor(i) : (movement(asset, period) ?? 0) < 0 ? 'var(--down)' : 'var(--up)'
    // Never compare incomplete return windows against a full one.
    const valid = values.length >= 2 && (!relative || asset.changes[period] != null)
    const points = valid
      ? values.map((v, j) => ({
          v,
          t: series.times[j],
          f: 1 + (series.times[j] - Date.parse(asset.at)) / periods[period],
        }))
      : []
    return { asset, points, color }
  })
  const plotted = entries.filter((row) => row.points.length)
  const missing = entries.filter((row) => !row.points.length)
  const values = plotted.flatMap((row) => row.points.map((p) => p.v))
  if (!values.length)
    return (
      <div ref={ref} className="cmp-empty">
        {tr(
          `暂无 ${period} 历史曲线，请切换周期或资产。`,
          `No ${period} history. Try a different period or asset.`,
        )}
      </div>
    )
  const max = Math.max(...values),
    min = Math.min(...values),
    pad = (max - min) * 0.1 || Math.abs(max) * 0.005 || 0.01
  const top = max + pad,
    low = min - pad
  const format = (v: number) => (relative ? pct(Math.round(v * 100) / 100) : price(assets[0], v))
  const ticks = Array.from({ length: 5 }, (_, i) => top - ((top - low) * i) / 4)
  const left = Math.max(...ticks.map((v) => format(v).length)) * 7 + 13
  const right = width - 6,
    bottom = width > 500 ? 208 : 162
  const x = (f: number) => left + (right - left) * f,
    y = (v: number) => 10 + ((top - v) / (top - low)) * (bottom - 10)
  const steps = right - left < 150 ? 1 : right - left < 365 ? 2 : 4
  const nearest = plotted.map(({ points, asset, color }) => {
    const f = cursor ?? 1
    const p = points.reduce((a, b) => (Math.abs(a.f - f) < Math.abs(b.f - f) ? a : b))
    return { p, asset, color }
  })
  const readout = nearest
    .map(({ p, asset }) => asset.id + ' ' + format(p.v) + ' ' + stamp(new Date(p.t).toISOString()))
    .join(tr('，', ', '))
  return (
    <div ref={ref} className="cmp-chart">
      <div className="cmp-legend">
        {nearest.map(({ p, asset, color }) => (
          <span key={asset.id} style={{ color }}>
            {asset.id} <b>{format(p.v)}</b>
            <small>{stamp(new Date(p.t).toISOString())}</small>
          </span>
        ))}
        {relative && (
          <Button
            variant="ghost"
            icon={<Download size={16} />}
            label={tr('导出图表', 'Export chart')}
            onClick={() => {
              if (svg.current) exportChart(svg.current, assets, period, simulated)
            }}
          />
        )}
      </div>
      <svg
        ref={svg}
        className="cmp-plot"
        viewBox={'0 0 ' + width + ' ' + (bottom + 34)}
        width={width}
        height={bottom + 34}
        fontSize={12}
        role="slider"
        tabIndex={0}
        aria-label={
          period +
          (relative ? tr(' 相对涨跌幅', ' return') : tr(' 价格走势', ' price chart')) +
          tr('，左右方向键查阅', '. Use left and right arrow keys to explore.')
        }
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round((cursor ?? 1) * 100)}
        aria-valuetext={readout}
        onPointerMove={(e) =>
          setCursor(
            Math.min(
              1,
              Math.max(0, (e.clientX - e.currentTarget.getBoundingClientRect().left - left) / (right - left)),
            ),
          )
        }
        onPointerDown={(e) =>
          setCursor(
            Math.min(
              1,
              Math.max(0, (e.clientX - e.currentTarget.getBoundingClientRect().left - left) / (right - left)),
            ),
          )
        }
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setCursor(null)
        }}
        onBlur={() => setCursor(null)}
        onKeyDown={(e) => {
          if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return
          e.preventDefault()
          setCursor(
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? 1
                : Math.min(1, Math.max(0, (cursor ?? 1) + (e.key === 'ArrowLeft' ? -1 : 1) * 0.01)),
          )
        }}
      >
        {ticks.map((v, i) => (
          <g key={i}>
            <line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="#29333f" />
            <text x={left - 9} y={y(v) + 4} textAnchor="end" fill="#aab6c6">
              {format(v)}
            </text>
          </g>
        ))}
        {relative && <line x1={left} x2={right} y1={y(0)} y2={y(0)} stroke="#8491a0" strokeDasharray="4 5" />}
        {Array.from({ length: steps + 1 }, (_, i) => (
          <text
            key={i}
            x={x(i / steps)}
            textAnchor={i === 0 ? 'start' : i === steps ? 'end' : 'middle'}
            y={bottom + 24}
            fill="#aab6c6"
          >
            {offset(period, i / steps)}
          </text>
        ))}
        {plotted.map(({ asset, points, color }) => (
          <polyline
            data-series={assets.indexOf(asset)}
            key={asset.id}
            points={points.map((p) => x(p.f) + ',' + y(p.v)).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinejoin="round"
          />
        ))}
        {cursor != null && (
          <g data-cursor="true">
            <line x1={x(cursor)} x2={x(cursor)} y1={10} y2={bottom} stroke="#bcc4ce" strokeDasharray="3 3" />
            {nearest.map(({ p, asset, color }) => (
              <circle
                key={asset.id}
                cx={x(p.f)}
                cy={y(p.v)}
                r={4}
                fill={color}
                stroke="#11161e"
                strokeWidth={1.5}
              />
            ))}
          </g>
        )}
      </svg>
      {missing.length > 0 && (
        <p className="cmp-note">
          {missing.map((e) => e.asset.id).join(en ? ', ' : '、')}
          {tr(` 缺少 ${period} 历史数据，未绘制曲线。`, ` omitted because ${period} history is unavailable.`)}
        </p>
      )}
    </div>
  )
}

function duel(a: Asset, b: Asset, p: Horizon) {
  const x = movement(a, p),
    y = movement(b, p)
  return x == null || y == null ? null : Math.round((x - y) * 100) / 100
}
function exportBattle(rows: Asset[], period: Horizon, simulated: boolean, wins: number, losses: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 1440
  canvas.height = 1120
  const ctx = canvas.getContext('2d')!
  ctx.scale(2, 2)
  ctx.fillStyle = '#10151e'
  ctx.fillRect(0, 0, 720, 560)
  ctx.textAlign = 'center'
  const label = (text: string, x: number, y: number, size = 15, color = '#b6c2d0', max = 260) => {
    ctx.fillStyle = color
    ctx.font = '600 ' + size + 'px system-ui, sans-serif'
    ctx.fillText(text, x, y, max)
  }
  label(
    'Asset Bubble    /    ' +
      period +
      tr(' 资产 PK    /    ', ' head-to-head    /    ') +
      (simulated
        ? tr('模拟行情', 'Simulated data')
        : tr('联网报价 · 可能延迟', 'Online data · May be delayed')),
    360,
    37,
    17,
    '#e3e8ef',
    670,
  )
  const spread = duel(rows[0], rows[1], period)
  label(wins + ' ∶ ' + losses, 360, 146, 36, '#fff')
  label(tr('五周期胜场', 'Wins across five periods'), 360, 176)
  label(
    spread == null
      ? tr('当前周期缺少数据', 'No data for this period')
      : spread === 0
        ? tr('当前周期持平', 'Tied for this period')
        : rows[spread > 0 ? 0 : 1].id +
          tr(' 领先 ', ' leads by ') +
          Math.abs(spread).toFixed(2) +
          tr(' 个百分点', ' pp'),
    360,
    219,
    14,
    '#e3e8ef',
    236,
  )
  rows.forEach((a, i) => {
    const x = i === 0 ? 132 : 588
    ctx.beginPath()
    ctx.arc(x, 151, 87, 0, Math.PI * 2)
    ctx.fillStyle = colors[i] + '15'
    ctx.fill()
    ctx.strokeStyle = colors[i]
    ctx.lineWidth = 2
    ctx.stroke()
    label(a.id, x, 132, 21, colors[i], 144)
    label(pct(movement(a, period)), x, 166, 25, '#fff', 158)
    label(price(a), x, 194, 14, '#e3e8ef', 126)
    label(localizeServer(a.source), x, 523, 12, '#b6c2d0', 242)
    label(stamp(a.at), x, 542, 12, '#b6c2d0', 242)
  })
  const metrics: [string, (a: Asset) => string][] = intervals.map((p) => [p, (a) => pct(movement(a, p))])
  metrics.push([tr('市值', 'Market cap'), (a) => money(a.cap)], [tr('成交额', 'Traded value'), amount])
  metrics.forEach(([name, format], i) => {
    const y = 285 + i * 35
    ctx.fillStyle = '#2a3340'
    ctx.fillRect(45, y - 26, 630, 1)
    label(name, 360, y)
    rows.forEach((a, j) => label(format(a), j === 0 ? 132 : 588, y, 16, colors[j], 212))
  })
  label(tr('≈ 为估算值，— 为暂无数据', '≈ Estimate · — Unavailable'), 360, 535, 12)
  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  link.download =
    tr('Asset-Bubble-PK-', 'Asset-Bubble-Head-to-head-') +
    rows.map((a) => a.id.replaceAll('/', '-')).join('-') +
    '-' +
    period +
    '.png'
  link.click()
}
function Battle({
  rows,
  period,
  setPeriod,
  simulated,
}: {
  simulated: boolean
  rows: Asset[]
  period: Horizon
  setPeriod: (p: Horizon) => void
}) {
  const [a, b] = rows
  const d = duel(a, b, period)
  const winner = d == null || d === 0 ? null : d > 0 ? a : b
  const scores = intervals.map((p) => duel(a, b, p))
  const wins = scores.filter((v) => v != null && v > 0).length
  const losses = scores.filter((v) => v != null && v < 0).length
  return (
    <>
      <div className="cmp-duel">
        {rows.map((asset, i) => (
          <div className="cmp-side" key={asset.id}>
            <div className="cmp-orb" style={{ color: seriesColor(i) }}>
              {winner === asset && (
                <Crown
                  className="cmp-crown"
                  size={20}
                  aria-label={tr('本期领先', 'Leader for this period')}
                />
              )}
              <b>{asset.id}</b>
              <Delta v={movement(asset, period)} />
            </div>
            <span>{asset.name}</span>
            <strong>{price(asset)}</strong>
          </div>
        ))}
        <div className="cmp-gap" aria-live="polite">
          <strong>VS</strong>
          {d == null ? (
            tr('数据不足', 'Insufficient data')
          ) : d === 0 ? (
            tr('持平', 'Tie')
          ) : (
            <>
              <b>
                {(d > 0 ? a : b).id} {tr('领先', 'leads by')}
              </b>
              <span>
                {Math.abs(d).toFixed(2)} <span style={{ whiteSpace: 'nowrap' }}>{tr('个百分点', 'pp')}</span>
              </span>
            </>
          )}
        </div>
      </div>
      <div className="cmp-head">
        <strong>{tr('五周期动量 · 胜场', 'Wins across five periods')}</strong>
        <strong>
          <span style={{ color: seriesColor(0) }}>
            {a.id} {wins}
          </span>{' '}
          ∶{' '}
          <span style={{ color: seriesColor(1) }}>
            {losses} {b.id}
          </span>
        </strong>
        <Button
          variant="ghost"
          label={tr('导出战报', 'Export results')}
          icon={<Download size={16} />}
          onClick={() => exportBattle(rows, period, simulated, wins, losses)}
        />
      </div>
      <div className="cmp-wins">
        {scores.map((s, i) => (
          <span
            key={i}
            style={{ background: s === null || s === 0 ? 'var(--line)' : seriesColor(s > 0 ? 0 : 1) }}
          />
        ))}
      </div>
      <div className="cmp-scores">
        {intervals.map((p) => (
          <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>
            <b>{p}</b>
            <Delta v={movement(a, p)} />
            <Delta v={movement(b, p)} />
          </button>
        ))}
      </div>
      <p className="cmp-note">
        {tr(
          `按各周期涨跌幅计分，平局和缺少报价的周期不计胜场。每列依次为 ${a.id} 和 ${b.id}。`,
          `The higher return wins each period. Ties and missing quotes score no points. Each column shows ${a.id} first, then ${b.id}. Differences are in percentage points (pp).`,
        )}
      </p>
    </>
  )
}

type CompareProps = {
  assets: Asset[]
  initial: string[]
  battle: boolean
  period: Interval
  simulated: boolean
}
export function Compare({ assets, initial, battle, period: initialPeriod, simulated }: CompareProps) {
  const [period, setPeriod] = useState<Horizon>(initialPeriod)
  const presets = battle ? pairs : groups
  const index = new Map(assets.map((a) => [a.id, a]))
  const [ids, setIds] = useState(() =>
    [...new Set([...initial, ...presets[0], ...index.keys()])]
      .filter((id) => index.has(id))
      .slice(0, battle ? 2 : Math.max(2, initial.length || 4)),
  )
  const rows = ids.flatMap((id) => index.get(id) ?? [])
  const available = assets.filter((a) => !ids.includes(a.id)).sort((a, b) => a.id.localeCompare(b.id))
  function randomize() {
    const pool = [...assets]
    setIds([0, 1].map(() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0].id))
  }
  function selectAsset(i: number) {
    const current = rows[i]
    return (
      <select
        aria-label={
          current
            ? battle
              ? i
                ? tr('右侧资产', 'Right asset')
                : tr('左侧资产', 'Left asset')
              : tr('对比资产 ', 'Comparison asset ') + (i + 1)
            : tr('添加对比资产', 'Add asset to comparison')
        }
        value={current?.id ?? ''}
        onChange={(e) => {
          const copy = rows.map((a) => a.id)
          copy[i] = e.target.value
          setIds(copy)
        }}
      >
        {current ? (
          <option value={current.id}>{current.id}</option>
        ) : (
          <option value="" disabled>
            {tr('添加资产', 'Add asset')}
          </option>
        )}
        {available.map((a) => (
          <option value={a.id} key={a.id}>
            {a.id} · {kinds[a.kind]} · {a.name}
          </option>
        ))}
      </select>
    )
  }
  if (assets.length < 2)
    return (
      <p className="cmp-empty">
        {tr('需要至少两个有报价的标的才能比较。', 'At least two quoted assets are required.')}
      </p>
    )
  return (
    <div className="cmp-root">
      <div className="cmp-presets">
        {presets
          .filter((set) => set.every((id) => index.has(id)))
          .map((set) => (
            <button key={set.join()} aria-pressed={ids.join() === set.join()} onClick={() => setIds(set)}>
              {set.join(battle ? ' vs ' : ' · ')}
            </button>
          ))}
        {battle && (
          <Button
            variant="ghost"
            label={tr('随机匹配', 'Random pair')}
            icon={<Shuffle size={16} />}
            onClick={randomize}
          />
        )}
      </div>
      {battle ? (
        <div className="cmp-select">
          {selectAsset(0)}
          <Action
            label={tr('交换资产', 'Swap assets')}
            icon={<ArrowLeftRight />}
            run={() => setIds([...ids].reverse())}
          />
          {selectAsset(1)}
        </div>
      ) : (
        <div className="cmp-choices">
          {rows.map((a, i) => (
            <button
              key={a.id}
              style={{ color: seriesColor(i) }}
              disabled={rows.length <= 1}
              aria-label={tr('移除 ', 'Remove ') + a.id}
              onClick={() => setIds(ids.filter((id) => id !== a.id))}
            >
              {a.id}
              <X size={15} />
            </button>
          ))}
          {rows.length < 4 && available.length > 0 && selectAsset(rows.length)}
        </div>
      )}
      <div className="cmp-head">
        <strong>{battle ? tr('周期表现', 'Performance') : tr('相对涨跌幅', 'Relative returns')}</strong>
        <Period value={period} set={setPeriod} />
      </div>
      {rows.length < ids.length && (
        <p role="status" className="cmp-note">
          {tr('部分标的暂时缺少报价，请重新选择。', 'Some quotes are unavailable. Choose another asset.')}
        </p>
      )}
      {battle ? (
        rows.length === 2 && (
          <Battle rows={rows} period={period} setPeriod={setPeriod} simulated={simulated} />
        )
      ) : (
        <Chart assets={rows} period={period} relative simulated={simulated} />
      )}
      <div className="cmp-table" role="region" aria-label={tr('对比数据', 'Comparison data')} tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th>{tr('资产', 'Asset')}</th>
              <th>{tr('最新价', 'Price')}</th>
              <th>
                {period} {tr('涨跌', 'change')}
              </th>
              <th>{tr('市值', 'Market cap')}</th>
              <th>{tr('成交额', 'Traded value')}</th>
              <th>{tr('报价时间', 'Quote time')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a, i) => (
              <tr key={a.id}>
                <th scope="row" style={{ color: seriesColor(i) }}>
                  {a.id}
                </th>
                <td>{price(a)}</td>
                <td>
                  <Delta v={movement(a, period)} />
                </td>
                <td>{money(a.cap)}</td>
                <td>{amount(a)}</td>
                <td>{stamp(a.at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="cmp-note">
        {simulated
          ? tr('本地模拟数据', 'Simulated data')
          : tr('联网报价可能延迟', 'Online quotes may be delayed')}
        {tr(
          '。各标的按自身最新报价回溯，交易时段可能不同。≈ 为当日估算成交额，其余为 24H 成交额。— 表示暂无数据。',
          '. Each series ends at its latest quote. Trading hours vary. ≈ marks estimated session value. Other traded values cover 24h. — means data is unavailable.',
        )}
        {!battle &&
          tr('曲线起点均为 0%，最多可比较四项。', ' Each line starts at 0%. Compare up to four assets.')}
      </p>
    </div>
  )
}
