import { demoBuild } from './runtime.ts'
import { useEffect, useState } from 'react'
import { Slider } from '@astryxdesign/core/Slider'
import { amount, ratio, pulse, riskPulse, flowScore, useIndicators, type Indicators } from './context.ts'
import { Button } from '@astryxdesign/core/Button'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { ArrowUpRight, Copy, Download, RefreshCw } from 'lucide-react'
import { type Asset, breadth, kinds, movement, pct, price, money, sentiment } from './data.ts'
import { Delta } from './common.tsx'
import './insights.css'

type Props = {
  mode: 'sentiment' | 'brief' | 'news'
  assets: Asset[]
  simulated: boolean
  open: (id: string) => void
}
type NewsResult = {
  items: { title: string; url: string; source: string; at: string }[]
  errors: string[]
}
const date = new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const source = (simulated: boolean) => (simulated ? '模拟行情' : '联网报价 · 可能延迟')

function Gauge({
  mood,
  label,
  fear,
}: {
  mood: { value: number; label: string }
  label: string
  fear?: number
}) {
  return (
    <div
      className="ins-gauge"
      role="img"
      aria-label={label + '情绪指数 ' + mood.value + ' 分，' + mood.label}
    >
      <svg viewBox="0 0 220 126" aria-hidden="true">
        <path
          d="M 12 110 A 98 98 0 0 1 208 110"
          stroke="var(--line)"
          strokeWidth="10"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M 12 110 A 98 98 0 0 1 208 110"
          pathLength="100"
          stroke="var(--accent)"
          strokeDasharray={mood.value + ' 100'}
          strokeWidth="10"
          strokeLinecap="round"
          fill="none"
        />
        {fear != null && (
          <path
            d="M 30 110 A 80 80 0 0 1 190 110"
            stroke="#ffcb70"
            fill="none"
            strokeWidth="4"
            pathLength="100"
            strokeDasharray={fear + ' 100'}
            strokeLinecap="round"
          />
        )}
        <circle
          cx="12"
          cy="110"
          r="6"
          transform={'rotate(' + mood.value * 1.8 + ' 110 110)'}
          fill="var(--text)"
        />
        <text x="110" y="83" fontSize="44" fill="currentColor" textAnchor="middle" fontWeight="650">
          {mood.value}
        </text>
        <text x="110" y="108" fontSize="15" fill="var(--accent)" textAnchor="middle">
          {mood.label}
        </text>
      </svg>
      <div className="ins-band ins-note">
        <span>0 恐惧</span>
        <span>100 贪婪</span>
      </div>
    </div>
  )
}
function Metrics({ items }: { items: string[][] }) {
  return (
    <div className="ins-metrics">
      {items.map(([label, value, caption]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
          <small>{caption}</small>
        </div>
      ))}
    </div>
  )
}
function SourceLine({ data }: { data?: Indicators }) {
  if (!data) return null
  return (
    <div className="ins-note ins-source">
      {data.fear != null && (
        <span>
          F&amp;G ·{' '}
          <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noreferrer">
            Alternative.me
          </a>{' '}
          {data.fearAt}
        </span>
      )}
      {data.etfDate && (
        <span>
          Data:{' '}
          <a href="https://xoomar.com/markets/etf-flows" target="_blank" rel="noreferrer">
            XOOMAR
          </a>{' '}
          · ETF holdings data: iShares, Bitwise and ARK 21Shares.
        </span>
      )}
      {data.putCallDate && (
        <span>
          <a
            href="https://www.cboe.com/markets/us/options/market-statistics/daily"
            target="_blank"
            rel="noreferrer"
          >
            Cboe
          </a>{' '}
          {data.putCallDate}
        </span>
      )}
      {data.stableAt && (
        <span>
          <a href="https://defillama.com/stablecoins" target="_blank" rel="noreferrer">
            DefiLlama
          </a>{' '}
          {data.stableAt}
        </span>
      )}
    </div>
  )
}
function History({ data }: { data: Indicators }) {
  const [cursor, select] = useState<number>()
  const rows = data.fearHistory ?? [],
    flows = new Map(data.etfHistory?.map((v) => [v.day, v.flow]))
  if (rows.length < 2) return null
  const values = rows.map((r) => ({ ...r, flow: flows.get(r.day) }))
  const peak = Math.max(1, ...values.map((v) => Math.abs(v.flow ?? 0)))
  const idx = Math.min(cursor ?? values.length - 1, values.length - 1)
  const point = values[idx]
  const x = (i: number) => (i / (values.length - 1)) * 596 + 12
  const signs = values.filter((v) => v.flow != null && v.value < 25)
  return (
    <section>
      <h3>近 30 日情绪与资金流</h3>
      <div className="ins-band ins-note">
        <span>{point.day}</span>
        <span style={{ color: '#ffcb70' }}>F&amp;G {point.value}</span>
        <span>ETF 日净流估算 {amount(point.flow)}</span>
      </div>
      <svg
        className="ins-history"
        viewBox="0 0 620 166"
        role="slider"
        aria-label="按日期查看恐惧指数与现货 ETF 净流"
        aria-valuemin={0}
        aria-valuemax={values.length - 1}
        aria-valuenow={idx}
        aria-valuetext={point.day + ' F&G ' + point.value + ' ETF ' + amount(point.flow)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault()
            select(Math.min(values.length - 1, Math.max(0, idx + (e.key === 'ArrowLeft' ? -1 : 1))))
          }
        }}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          select(
            Math.round(
              Math.max(0, Math.min(1, (((e.clientX - box.left) * 620) / box.width - 12) / 596)) *
                (values.length - 1),
            ),
          )
        }}
      >
        <path stroke="var(--line)" d="M0 42H620 M0 119H620" />
        {values.map(
          (v, i) =>
            v.flow != null && (
              <rect
                key={v.day}
                x={x(i) - 5}
                width={10}
                height={Math.max(1, (Math.abs(v.flow) * 39) / peak)}
                y={119 - (Math.max(0, v.flow) * 39) / peak}
                fill={v.flow > 0 ? 'var(--up)' : v.flow < 0 ? 'var(--down)' : 'var(--muted)'}
              />
            ),
        )}
        <polyline
          points={values.map((v, i) => [x(i), 77 - v.value * 0.7].join(',')).join(' ')}
          stroke="#ffcb70"
          strokeWidth="2"
          fill="none"
        />
        <path stroke="var(--muted)" d={'M' + x(idx) + ' 0v166'} strokeDasharray="4 4" />
        <circle cx={x(idx)} cy={77 - point.value * 0.7} fill="#ffcb70" r="4" />
      </svg>
      <div className="ins-band ins-note">
        <span>{values[0].day}</span>
        <span>{values.at(-1)!.day}</span>
      </div>
      <p className="ins-note">
        上方为 Alternative.me 指数，下方为样本 ETF 估算净流。仅按双方有数的日期统计，F&amp;G 低于 25 的{' '}
        {signs.length} 天中有 {signs.filter((v) => v.flow! > 0).length} 天录得净流入。空白表示无共同披露。
      </p>
    </section>
  )
}
function Funds({ data }: { data: Indicators }) {
  if (!data.funds?.length) return null
  return (
    <section>
      <h3>现货 ETF 持仓变化 · {data.etfDate}</h3>
      <div className="ins-table" tabIndex={0} role="region" aria-label="现货 ETF 估算净流">
        <table>
          <thead>
            <tr>
              <th>代码</th>
              <th>资产</th>
              <th>日净流</th>
              <th>近 5 期</th>
              <th>管理规模</th>
            </tr>
          </thead>
          <tbody>
            {data.funds.map((f) => (
              <tr key={f.ticker}>
                <th scope="row">{f.ticker}</th>
                <td>{['ETHA', 'ETHW'].includes(f.ticker) ? 'ETH' : 'BTC'}</td>
                <td className={f.flow > 0 ? 'gain' : f.flow < 0 ? 'loss' : ''}>{amount(f.flow)}</td>
                <td>{amount(f.five)}</td>
                <td>{money(f.aum)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ins-note">
        XOOMAR
        根据发行方公布的持币变化折算美元净流，只统计五只基金共同披露的完整日期。未包括其他产品，并非全市场申赎额。
      </p>
    </section>
  )
}
function Sandbox({ ratio: breadthRatio, data }: { ratio: number; data?: Indicators }) {
  const [f, setF] = useState(data?.fear ?? 50)
  const [etf, setEtf] = useState(Math.round((data?.etfFlow ?? 0) / 1e6))
  const [usd, setUsd] = useState(Math.round((data?.stableNet ?? 0) / 1e6))
  const result = flowScore(f, etf * 1e6, usd * 1e6, breadthRatio)
  return (
    <details className="ins-sandbox">
      <summary>情绪推演 · 假设得分 {result.value} / 100</summary>
      <p className="ins-note">滑杆仅用于本次试算，不修改行情或早报。缺少外部数据时以中性值起步。</p>
      <Slider label="假设 F&G" min={0} max={100} value={f} onChange={setF} valueDisplay="text" width="100%" />
      <Slider
        label="ETF 日净流（百万美元）"
        min={-Math.max(1000, Math.abs(etf))}
        max={Math.max(1000, Math.abs(etf))}
        value={etf}
        onChange={setEtf}
        valueDisplay="text"
        width="100%"
      />
      <Slider
        label="稳定币 7 日市值变化（百万美元）"
        min={-Math.max(6000, Math.abs(usd))}
        max={Math.max(6000, Math.abs(usd))}
        value={usd}
        onChange={setUsd}
        valueDisplay="text"
        width="100%"
      />
    </details>
  )
}
function MarketMood({ assets, simulated, data, open }: Omit<Props, 'mode'> & { data?: Indicators }) {
  const [market, setMarket] = useState(simulated ? 'all' : 'crypto')
  const groups: Record<string, string> = { crypto: '加密资金', stock: '美股期权', all: '全市场' }
  const crypto = market === 'crypto',
    stock = market === 'stock'
  const rows = assets.filter((a) => (crypto ? a.kind === 'crypto' : stock ? a.kind === 'stock' : true))
  const today = breadth(rows, '24H'),
    week = breadth(rows, '7D')
  const { primary, observations, options, average } = pulse(assets, data)
  const adjusted = crypto && primary
  const risk = stock && riskPulse(assets, data)
  const mood = adjusted || risk || sentiment(rows)
  const factors = adjusted
    ? [
        ['传统 F&G', '50%', 'Alternative.me · ' + data?.fearAt],
        ['样本 ETF 估算净流', '26%', amount(data?.etfFlow) + ' · ' + data?.etfDate],
        ['稳定币市值变化', '14%', amount(data?.stableNet) + ' · 7D'],
        ['加密现货上涨占比', '10%', (today.ratio * 100).toFixed(1) + '%'],
      ]
    : risk
      ? [
          ['美股上涨占比', '40%', (today.ratio * 100).toFixed(1) + '%'],
          ['个股成交 P/C', '38%', ratio(data?.equityPutCall) + ' · Cboe ' + data?.putCallDate],
          ['科技七巨头相对黄金', '22%', risk.diff.toFixed(2) + ' 个百分点'],
        ]
      : [
          ['24H 上涨占比', '50%', today.avg == null ? '—' : (today.ratio * 100).toFixed(1) + '%'],
          ['24H 平均涨跌', '30%', pct(today.avg)],
          ['7D 平均涨跌', '20%', pct(week.avg)],
        ]
  return (
    <div className="ins-stack">
      <div className="ins-band">
        <SegmentedControl size="sm" label="市场范围" value={market} onChange={setMarket}>
          {Object.entries(groups).map(([k, label]) => (
            <SegmentedControlItem key={k} label={label} value={k} />
          ))}
        </SegmentedControl>
        <span className="ins-note">{source(simulated)}</span>
      </div>
      {mood ? (
        <>
          <div className="ins-mood">
            <div className="ins-stack">
              <Gauge mood={mood} label={groups[market]} fear={crypto ? data?.fear : undefined} />
              <div className="ins-band ins-note">
                <b>
                  {adjusted
                    ? '本地资金情绪'
                    : risk
                      ? '本地风险偏好'
                      : stock
                        ? '美股广度评分'
                        : '本地广度评分'}
                </b>
                {crypto && data?.fear != null && (
                  <span style={{ color: '#ffcb70' }}>F&amp;G {data.fear} · Alternative.me</span>
                )}
              </div>
            </div>
            <div className="ins-stack">
              {factors.map(([name, w, raw], i) => (
                <div key={name}>
                  <div className="ins-band">
                    <span>
                      {name} <small>权重 {w}</small>
                    </span>
                    <b>{mood.scores[i]} 分</b>
                  </div>
                  <div className="ins-track">
                    <i
                      style={{
                        width: mood.scores[i] + '%',
                        background: adjusted && i === 0 ? '#ffcb70' : 'var(--accent)',
                      }}
                    />
                  </div>
                  <div className="ins-note">{raw}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="ins-band">
            <b>24H 市场广度</b>
            <span>
              上涨 {today.up}　持平 {today.flat}　下跌 {today.down}　缺失 {today.missing}
            </span>
          </div>
        </>
      ) : (
        <p>所选市场暂无 24H 数据。</p>
      )}
      <p className="ins-note">
        {adjusted
          ? '本地公式采用上列权重。ETF 日净流和稳定币 7 日市值变化分别以 1,000 万、1 亿美元对应 1 分，从 50 分起算并限制在 0–100 分。其余因子直接使用百分制。不同时间发布的观测仅供对照。'
          : risk
            ? '本地风险偏好按上列权重计算。Cboe 个股成交 P/C 每低于 1 达 0.1 加 5 分，科技七巨头相对黄金每领先 1 个百分点加 5 分。两项从 50 分起算，限制在 0–100 分，分数越高表示样本风险偏好越强。'
            : '本地评分按上涨占比、日均及周均涨跌计算。日、周均值从 50 分起算，每变动 1 个百分点分别加减 7 分、3 分，限制在 0–100 分。整周缺失按中性计算。'}
        {crypto && !adjusted && !simulated && ' 资金因子未齐，当前仅显示现货样本广度评分。'}
      </p>
      {crypto && (
        <>
          {!simulated && (
            <Metrics
              items={[
                ['ETF 日净流估算', amount(data?.etfFlow), data?.etfDate ?? '—'],
                ['近 5 期 ETF 净流', amount(data?.etf5), '五只样本共同披露'],
                ['美元稳定币市值', money(data?.stable), '7D ' + amount(data?.stableNet)],
                [
                  'DeFi 锁仓量',
                  money(data?.tvl),
                  '7D ' + pct(data?.tvlChange) + ' · ' + (data?.tvlAt ?? '—'),
                ],
              ]}
            />
          )}
          {data && (
            <>
              <History data={data} />
              <Funds data={data} />
            </>
          )}
          {today.avg != null && <Sandbox key={data?.asOf} data={data} ratio={today.ratio} />}
        </>
      )}
      {stock && (
        <>
          <section>
            <h3>期权与跨市场脉搏</h3>
            <Metrics
              items={[
                ['总成交 P/C', ratio(data?.putCall), 'Cboe · ' + (data?.putCallDate ?? '—')],
                ['个股成交 P/C', ratio(data?.equityPutCall), 'Cboe · ' + (data?.putCallDate ?? '—')],
                ['样本平均 IV', pct(average).replace('+', ''), options.length + ' 份有效合约'],
                ...observations.slice(0, 5),
              ]}
            />
          </section>
          <section>
            <h3>隐含波动率靠前的期权</h3>
            {!options.length && (
              <p className="ins-note">
                当前样本未提供 IV。成交看跌与看涨比取自 Cboe 日报，和本页自选合约范围不同。
              </p>
            )}
            {options.slice(0, 6).map((a, i) => (
              <button className="ins-rank" key={a.id} onClick={() => open(a.id)}>
                <small>{i + 1}</small>
                <span>
                  {a.id}
                  <small>
                    {a.expiry ?? '—'} · {price(a)}
                  </small>
                </span>
                <span>
                  IV {pct(a.iv).replace('+', '')}
                  <small>
                    24H <Delta v={movement(a, '24H')} />
                  </small>
                </span>
              </button>
            ))}
          </section>
        </>
      )}
      {!crypto && !stock && <Metrics items={observations} />}
      <SourceLine data={data} />
    </div>
  )
}
function report(assets: Asset[], simulated: boolean, context?: Indicators) {
  const { snapshot, observations } = pulse(assets, context)
  const highlights = simulated ? observations : [...snapshot, ...observations]
  const credits = simulated
    ? []
    : [
        'F&G · Alternative.me ' + (context?.fearAt ?? '—') + '，P/C · Cboe ' + (context?.putCallDate ?? '—'),
        'Data: XOOMAR · https://xoomar.com/markets/etf-flows',
        'ETF holdings data: iShares, Bitwise and ARK 21Shares.',
      ]
  const stats = breadth(assets, '24H'),
    mood = sentiment(assets)
  const groups = Object.entries(kinds).flatMap(([kind, label]) => {
    const items = assets.filter((a) => a.kind === kind)
    return items.length ? [{ label, ...breadth(items, '24H') }] : []
  })
  const ranked = assets
    .flatMap((a) => {
      const delta = movement(a, '24H')
      return delta ? [{ a, delta }] : []
    })
    .sort((a, b) => b.delta - a.delta)
  const lists = [
    { title: '涨幅前三', rows: ranked.filter((r) => r.delta > 0).slice(0, 3) },
    {
      title: '跌幅前三',
      rows: ranked
        .filter((r) => r.delta < 0)
        .reverse()
        .slice(0, 3),
    },
  ]
  const stamp = date.format(Math.max(...assets.map((a) => Date.parse(a.at)))) + ' · ' + source(simulated)
  const summary =
    '上涨 ' + stats.up + '　持平 ' + stats.flat + '　下跌 ' + stats.down + '　缺失 ' + stats.missing
  const signal = '本地情绪指数 ' + (mood ? mood.value + ' / 100 · ' + mood.label : '—')
  const text = [
    '全球资产早报',
    stamp,
    '24H ' + summary,
    signal,
    ...lists.flatMap(({ title, rows }) => [
      title,
      ...(rows.length
        ? rows.map(({ a, delta }) => a.id + '　' + price(a) + '　' + pct(delta))
        : ['暂无标的']),
    ]),
    ...highlights.map((row) => row.join('　')),
    ...credits,
    '各市场 24H 平均涨跌',
    ...groups.map((g) => g.label + '　' + pct(g.avg)),
  ].join('\n')
  return { stamp, summary, signal, stats, groups, lists, text, highlights, credits }
}

function saveImage(data: ReturnType<typeof report>) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  const count = data.lists.reduce((n, v) => n + Math.max(1, v.rows.length), 0)
  canvas.height =
    730 + count * 90 + data.groups.length * 65 + data.highlights.length * 62 + data.credits.length * 42
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error()
  const light = '#f3f6fa',
    muted = '#a0acbb',
    up = '#41e6b0',
    down = '#ff7188'
  const tone = (v = 0) => (v > 0 ? up : v < 0 ? down : light)
  ctx.fillStyle = '#0b1016'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  function write(
    str: string,
    x: number,
    y: number,
    size = 34,
    color = light,
    align: CanvasTextAlign = 'left',
    width = 940,
  ) {
    ctx!.fillStyle = color
    ctx!.textAlign = align
    ctx!.font =
      (size >= 38 ? '650 ' : '500 ') + size + 'px Figtree, "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx!.fillText(str, x, y, width)
  }
  write('全球资产早报', 64, 105, 60)
  write('Asset Bubble', 1016, 103, 38, muted, 'right')
  write(data.stamp, 64, 178, 32, muted)
  write('24H　' + data.summary, 64, 270, 42)
  let x = 64
  for (const [n, color] of [
    [data.stats.up, up],
    [data.stats.flat, muted],
    [data.stats.down, down],
  ] as const) {
    const w = (n / Math.max(1, data.stats.up + data.stats.flat + data.stats.down)) * 952
    ctx.fillStyle = color
    ctx.fillRect(x, 308, w, 12)
    x += w
  }
  write(data.signal, 64, 378, 32, muted)
  let y = 470
  for (const { title, rows } of data.lists) {
    write(title, 64, y, 38)
    y += 72
    if (!rows.length) {
      write('暂无标的', 64, y, 32, muted)
      y += 90
    }
    for (const { a, delta } of rows) {
      write(a.id, 64, y, 38, light, 'left', 345)
      write(price(a), 738, y, 30, muted, 'right', 305)
      write(pct(delta), 1016, y, 38, tone(delta), 'right', 256)
      y += 90
    }
  }
  for (const [name, value, note] of data.highlights) {
    write(name, 64, y, 31, light, 'left', 290)
    write(value, 637, y, 31, light, 'right', 278)
    write(note, 1016, y, 26, muted, 'right', 354)
    y += 62
  }
  for (const credit of data.credits) {
    write(credit, 64, y, 24, muted)
    y += 42
  }
  y += 26
  write('各市场 24H 平均涨跌', 64, y, 38)
  y += 68
  for (const g of data.groups) {
    write(g.label, 64, y)
    write(g.up + ' 涨　' + g.flat + ' 平　' + g.down + ' 跌', 700, y, 30, muted, 'right')
    write(pct(g.avg), 1016, y, 34, tone(g.avg), 'right')
    y += 65
  }
  const link = document.createElement('a')
  link.download = '资产早报-' + data.stamp.slice(0, 10).replaceAll('/', '-') + '.png'
  link.href = canvas.toDataURL('image/png')
  link.click()
}

function Brief({ assets, open, simulated, context }: Omit<Props, 'mode'> & { context?: Indicators }) {
  const [notice, setNotice] = useState('')
  const [manual, setManual] = useState('')
  if (!assets.length) return <p role="status">暂无报价，获取行情后再生成早报。</p>
  const data = report(assets, simulated, context),
    { stats } = data
  async function copy() {
    try {
      await navigator.clipboard.writeText(data.text)
      setManual('')
      setNotice('已复制早报')
    } catch {
      setManual(data.text)
      setNotice('浏览器未允许复制，请选择下方文字手动复制。')
    }
  }
  return (
    <div className="ins-stack">
      <div className="ins-band">
        <span className="ins-note">最新报价 {data.stamp}</span>
        <div className="ins-actions">
          <Button label="复制早报" icon={<Copy size={16} />} onClick={copy} />
          <Button
            label="下载长图"
            icon={<Download size={16} />}
            onClick={() => {
              try {
                saveImage(data)
                setNotice('已生成 PNG 长图')
              } catch {
                setNotice('无法生成长图，请复制文字版。')
              }
            }}
          />
        </div>
      </div>
      {notice && (
        <div role="status" className="ins-note">
          {notice}
        </div>
      )}
      {manual && (
        <textarea readOnly aria-label="早报文字" rows={6} value={manual} onFocus={(e) => e.target.select()} />
      )}
      <div>
        <div className="ins-band">
          <strong>24H 市场广度</strong>
          <span className="ins-note">{data.signal}</span>
        </div>
        <div className="ins-track" aria-hidden="true">
          {[stats.up, stats.flat, stats.down].map((v, i) => (
            <i key={i} style={{ flex: v, background: ['var(--up)', 'var(--muted)', 'var(--down)'][i] }} />
          ))}
        </div>
        <div className="ins-band">
          <span className="gain">上涨 {stats.up}</span>
          <span className="ins-note">
            持平 {stats.flat}　缺失 {stats.missing}
          </span>
          <span className="loss">下跌 {stats.down}</span>
        </div>
      </div>
      {!simulated && (
        <section>
          <h3>资金与期权</h3>
          <Metrics items={data.highlights.slice(0, 3)} />
          <SourceLine data={context} />
        </section>
      )}
      <div className="ins-lists">
        {data.lists.map(({ title, rows }) => (
          <section key={title}>
            <h3>{title}</h3>
            {!rows.length && <p className="ins-note">暂无标的</p>}
            {rows.map(({ a, delta }, i) => (
              <button className="ins-rank" key={a.id} onClick={() => open(a.id)}>
                <small>{i + 1}</small>
                <span>
                  <b>{a.id}</b>
                  <small>
                    {kinds[a.kind]} · {price(a)}
                  </small>
                </span>
                <Delta v={delta} />
              </button>
            ))}
          </section>
        ))}
      </div>
      <section>
        <h3>跨市场脉搏</h3>
        <Metrics items={data.highlights.slice(-6)} />
      </section>
      <section>
        <div className="ins-band">
          <h3>市场分组</h3>
          <span className="ins-note">24H 等权平均涨跌</span>
        </div>
        {data.groups.map((g) => (
          <div className="ins-group" key={g.label}>
            <span>{g.label}</span>
            <small>
              {g.up} 涨　{g.flat} 平　{g.down} 跌
            </small>
            <Delta v={g.avg} />
          </div>
        ))}
      </section>
      <p className="ins-note">
        各市场报价时间不同。休市标的使用最近交易日数据，缺失值不参与排名与平均值计算。
      </p>
    </div>
  )
}

function News({ simulated }: { simulated: boolean }) {
  const [requested, request] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(true)
  const [feed, setFeed] = useState<NewsResult>({ items: [], errors: [] })
  useEffect(() => {
    const controller = new AbortController()
    if (simulated && !requested) return
    setBusy(true)
    fetch('/api/news', { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error()
        const result: NewsResult = await r.json()
        if (!controller.signal.aborted) setFeed(result)
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setFeed((current) => ({ ...current, errors: ['无法更新快讯，请检查网络后重试。'] }))
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false)
      })
    const timer = window.setTimeout(() => setRefresh((v) => v + 1), 600000)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [refresh, simulated, requested])
  if (demoBuild)
    return (
      <div className="ins-stack">
        <p>静态演示只使用模拟行情。财经快讯需要自托管服务。</p>
        <a href="https://github.com/zjywlive/asset-bubble#quick-start" target="_blank" rel="noreferrer">
          查看部署指南 ↗
        </a>
      </div>
    )
  if (simulated && !requested)
    return (
      <div className="ins-stack">
        <p>模拟模式默认不联网，加载快讯会单独查询公开新闻源。</p>
        <Button label="加载公开快讯" onClick={() => request(true)} />
      </div>
    )
  return (
    <div className="ins-stack">
      <div className="ins-band">
        <span className="ins-note">公开新闻源 · 每 10 分钟刷新</span>
        <Button
          label="刷新"
          isLoading={busy}
          onClick={() => setRefresh((v) => v + 1)}
          icon={<RefreshCw size={16} />}
        />
      </div>
      {busy && <span role="status">正在获取财经快讯…</span>}
      {!busy && feed.errors.length > 0 && (
        <div role="alert" className="ins-note">
          {feed.errors.join(' · ')}
        </div>
      )}
      {!busy && !feed.items.length && <p>暂时没有快讯，请稍后刷新。</p>}
      <div>
        {feed.items.map((n) => (
          <a className="ins-news" key={n.url} href={n.url} target="_blank" rel="noopener noreferrer">
            <span>
              <small>
                {n.source}　<time dateTime={n.at}>{date.format(new Date(n.at))}</time>
              </small>
              {n.title}
            </span>
            <ArrowUpRight size={16} aria-label="新窗口打开原文" />
          </a>
        ))}
      </div>
    </div>
  )
}

export function Insights({ mode, assets, simulated, open }: Props) {
  const { data, refresh } = useIndicators(simulated || mode === 'news')
  return (
    <div className="ins-root">
      {!simulated && mode !== 'news' && !data && (
        <p role="status" className="ins-note">
          正在读取宏观指标…
        </p>
      )}
      {!!data?.errors.length && (
        <div className="ins-band ins-note" role="status">
          <span>{data.errors.join(' · ')}</span>
          <Button label="重新读取" onClick={refresh} />
        </div>
      )}
      {mode === 'news' ? (
        <News simulated={simulated} />
      ) : mode === 'brief' ? (
        <Brief context={data} assets={assets} simulated={simulated} open={open} />
      ) : (
        <MarketMood data={data} open={open} assets={assets} simulated={simulated} />
      )}
    </div>
  )
}
