import { en, tr, locale, localizeServer } from './lang.ts'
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
const date = new Intl.DateTimeFormat(locale, {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})
const source = (simulated: boolean) =>
  simulated ? tr('模拟行情', 'Simulated quotes') : tr('联网报价 · 可能延迟', 'Online quotes · may be delayed')

function breadthCounts({ up, flat, down, missing }: ReturnType<typeof breadth>) {
  return tr(
    `上涨 ${up}　持平 ${flat}　下跌 ${down}　缺失 ${missing}`,
    `Up ${up} · Flat ${flat} · Down ${down} · Missing ${missing}`,
  )
}
function groupCounts({ up, flat, down }: ReturnType<typeof breadth>) {
  return tr(`${up} 涨　${flat} 平　${down} 跌`, `${up} up · ${flat} flat · ${down} down`)
}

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
      aria-label={tr(
        `${label}情绪指数 ${mood.value} 分，${mood.label}`,
        `${label} sentiment score ${mood.value} of 100, ${mood.label}`,
      )}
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
        <span>{tr('0 恐惧', '0 Fear')}</span>
        <span>{tr('100 贪婪', '100 Greed')}</span>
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
  const inflows = signs.filter((v) => v.flow! > 0).length
  return (
    <section>
      <h3>{tr('近 30 日情绪与资金流', 'Sentiment and fund flows · 30 days')}</h3>
      <div className="ins-band ins-note">
        <span>{point.day}</span>
        <span style={{ color: '#ffcb70' }}>F&amp;G {point.value}</span>
        <span>
          {tr('ETF 日净流估算 ', 'Est. daily ETF flow ')}
          {amount(point.flow)}
        </span>
      </div>
      <svg
        className="ins-history"
        viewBox="0 0 620 166"
        role="slider"
        aria-label={tr(
          '按日期查看恐惧指数与现货 ETF 净流',
          'Explore Fear & Greed and spot ETF net flows by date',
        )}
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
        {tr(
          `上方为 Alternative.me 指数，下方为样本 ETF 估算净流。仅按双方有数的日期统计，F&G 低于 25 的 ${signs.length} 天中有 ${inflows} 天录得净流入。空白表示无共同披露。`,
          `The line shows the Alternative.me index. Bars show estimated net flows for the sampled ETFs. The funds saw net inflows on ${inflows} of ${signs.length} days with both data series and an index below 25. Gaps indicate missing reports.`,
        )}
      </p>
    </section>
  )
}
function Funds({ data }: { data: Indicators }) {
  if (!data.funds?.length) return null
  return (
    <section>
      <h3>
        {tr('现货 ETF 持仓变化 · ', 'Spot ETF holdings · ')}
        {data.etfDate}
      </h3>
      <div
        className="ins-table"
        tabIndex={0}
        role="region"
        aria-label={tr('现货 ETF 估算净流', 'Estimated net flows for spot ETFs')}
      >
        <table>
          <thead>
            <tr>
              <th>{tr('代码', 'Ticker')}</th>
              <th>{tr('资产', 'Asset')}</th>
              <th>{tr('日净流', 'Daily net flow')}</th>
              <th>{tr('近 5 期', 'Last 5 reports')}</th>
              <th>{tr('管理规模', 'AUM')}</th>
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
        {tr(
          'XOOMAR 根据发行方公布的持币变化折算美元净流，只统计五只基金共同披露的完整日期。未包括其他产品，并非全市场申赎额。',
          'XOOMAR estimates net flows in USD from changes in reported holdings. This sample covers only dates when all five funds reported. Other funds are excluded.',
        )}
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
      <summary>
        {tr('情绪推演 · 假设得分 ', 'What-if score · ')}
        {result.value} / 100
      </summary>
      <p className="ins-note">
        {tr(
          '滑杆仅用于本次试算，不修改行情或早报。缺少外部数据时以中性值起步。',
          'Sliders affect only this estimate. Quotes and the daily brief stay unchanged. Missing inputs start at neutral values.',
        )}
      </p>
      <Slider
        label={tr('假设 F&G', 'Fear & Greed scenario')}
        min={0}
        max={100}
        value={f}
        onChange={setF}
        valueDisplay="text"
        width="100%"
      />
      <Slider
        label={tr('ETF 日净流（百万美元）', 'Daily ETF net flow ($M)')}
        min={-Math.max(1000, Math.abs(etf))}
        max={Math.max(1000, Math.abs(etf))}
        value={etf}
        onChange={setEtf}
        valueDisplay="text"
        width="100%"
      />
      <Slider
        label={tr('稳定币 7 日市值变化（百万美元）', '7-day change in stablecoin market cap ($M)')}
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
  const groups: Record<string, string> = {
    crypto: tr('加密资金', 'Crypto'),
    stock: tr('美股期权', 'US stocks'),
    all: tr('全市场', 'All markets'),
  }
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
        [tr('传统 F&G', 'Fear & Greed'), '50%', 'Alternative.me · ' + data?.fearAt],
        [
          tr('样本 ETF 估算净流', 'Estimated ETF net flows'),
          '26%',
          amount(data?.etfFlow) + ' · ' + data?.etfDate,
        ],
        [tr('稳定币市值变化', 'Stablecoin market cap change'), '14%', amount(data?.stableNet) + ' · 7D'],
        [tr('加密现货上涨占比', 'Share of spot assets up'), '10%', (today.ratio * 100).toFixed(1) + '%'],
      ]
    : risk
      ? [
          [tr('美股上涨占比', 'Share of US stocks up'), '40%', (today.ratio * 100).toFixed(1) + '%'],
          [
            tr('个股成交 P/C', 'Equity put/call ratio'),
            '38%',
            ratio(data?.equityPutCall) + ' · Cboe ' + data?.putCallDate,
          ],
          [
            tr('科技七巨头相对黄金', 'Magnificent Seven vs. gold'),
            '22%',
            risk.diff.toFixed(2) + tr(' 个百分点', ' pp'),
          ],
        ]
      : [
          [
            tr('24H 上涨占比', 'Share up in 24h'),
            '50%',
            today.avg == null ? '—' : (today.ratio * 100).toFixed(1) + '%',
          ],
          [tr('24H 平均涨跌', 'Mean 24h return'), '30%', pct(today.avg)],
          [tr('7D 平均涨跌', 'Mean 7d return'), '20%', pct(week.avg)],
        ]
  return (
    <div className="ins-stack">
      <div className="ins-band">
        <SegmentedControl size="sm" label={tr('市场范围', 'Market')} value={market} onChange={setMarket}>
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
                    ? tr('本地资金情绪', 'Flow-adjusted sentiment')
                    : risk
                      ? tr('本地风险偏好', 'Risk appetite')
                      : stock
                        ? tr('美股广度评分', 'US market breadth score')
                        : tr('本地广度评分', 'Market breadth score')}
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
                      {name}{' '}
                      <small>
                        {tr('权重 ', 'Weight ')}
                        {w}
                      </small>
                    </span>
                    <b>
                      {mood.scores[i]}
                      {tr(' 分', ' / 100')}
                    </b>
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
            <b>{tr('24H 市场广度', '24h market breadth')}</b>
            <span>{breadthCounts(today)}</span>
          </div>
        </>
      ) : (
        <p>{tr('所选市场暂无 24H 数据。', 'No 24h data for this market.')}</p>
      )}
      <p className="ins-note">
        {adjusted
          ? tr(
              '本地公式采用上列权重。ETF 日净流和稳定币 7 日市值变化分别以 1,000 万、1 亿美元对应 1 分，从 50 分起算并限制在 0–100 分。其余因子直接使用百分制。不同时间发布的观测仅供对照。',
              'The score uses the weights above. Daily net ETF flows and the 7-day change in stablecoin market cap start at 50 and move one point per $10M and $100M respectively. Both stay between 0 and 100. The other inputs use their original scores. Reporting times differ.',
            )
          : risk
            ? tr(
                '本地风险偏好按上列权重计算。Cboe 个股成交 P/C 每低于 1 达 0.1 加 5 分，科技七巨头相对黄金每领先 1 个百分点加 5 分。两项从 50 分起算，限制在 0–100 分，分数越高表示样本风险偏好越强。',
                'The risk score uses the weights above. Each 0.1 drop in the Cboe equity put/call ratio below 1 adds 5 points. Each percentage point by which the Magnificent Seven beat gold adds 5 points. Both inputs start at 50 and stay between 0 and 100. Higher scores indicate more appetite for risk in the sample.',
              )
            : tr(
                '本地评分按上涨占比、日均及周均涨跌计算。日、周均值从 50 分起算，每变动 1 个百分点分别加减 7 分、3 分，限制在 0–100 分。整周缺失按中性计算。',
                'The score combines the share of gainers with mean daily and weekly returns. Starting at 50, each percentage point of daily or weekly return shifts the respective score by 7 or 3 points, bounded between 0 and 100. Missing weekly data counts as neutral.',
              )}
        {crypto &&
          !adjusted &&
          !simulated &&
          tr(
            ' 资金因子未齐，当前仅显示现货样本广度评分。',
            ' Flow data is incomplete. The score uses spot market breadth only.',
          )}
      </p>
      {crypto && (
        <>
          {!simulated && (
            <Metrics
              items={[
                [tr('ETF 日净流估算', 'Est. daily ETF flow'), amount(data?.etfFlow), data?.etfDate ?? '—'],
                [
                  tr('近 5 期 ETF 净流', 'ETF flows · 5 reports'),
                  amount(data?.etf5),
                  tr('五只样本共同披露', 'All five funds reporting'),
                ],
                [
                  tr('美元稳定币市值', 'USD stablecoin cap'),
                  money(data?.stable),
                  '7D ' + amount(data?.stableNet),
                ],
                [
                  tr('DeFi 锁仓量', 'DeFi value locked'),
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
            <h3>{tr('期权与跨市场脉搏', 'Options and cross-market signals')}</h3>
            <Metrics
              items={[
                [
                  tr('总成交 P/C', 'Total put/call ratio'),
                  ratio(data?.putCall),
                  'Cboe · ' + (data?.putCallDate ?? '—'),
                ],
                [
                  tr('个股成交 P/C', 'Equity put/call ratio'),
                  ratio(data?.equityPutCall),
                  'Cboe · ' + (data?.putCallDate ?? '—'),
                ],
                [
                  tr('样本平均 IV', 'Mean option IV'),
                  pct(average).replace('+', ''),
                  tr(
                    options.length + ' 份有效合约',
                    options.length + (options.length === 1 ? ' contract' : ' contracts'),
                  ),
                ],
                ...observations.slice(0, 5),
              ]}
            />
          </section>
          <section>
            <h3>{tr('隐含波动率靠前的期权', 'Options with the highest implied volatility')}</h3>
            {!options.length && (
              <p className="ins-note">
                {tr(
                  '当前样本未提供 IV。成交看跌与看涨比取自 Cboe 日报，和本页自选合约范围不同。',
                  'IV is unavailable for this sample. Cboe daily put/call ratios cover a broader set of contracts than those shown here.',
                )}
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
        'F&G · Alternative.me ' +
          (context?.fearAt ?? '—') +
          tr('，P/C · Cboe ', ' · P/C · Cboe ') +
          (context?.putCallDate ?? '—'),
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
    { title: tr('涨幅前三', 'Top 3 gainers'), rows: ranked.filter((r) => r.delta > 0).slice(0, 3) },
    {
      title: tr('跌幅前三', 'Top 3 losers'),
      rows: ranked
        .filter((r) => r.delta < 0)
        .reverse()
        .slice(0, 3),
    },
  ]
  const stamp = date.format(Math.max(...assets.map((a) => Date.parse(a.at)))) + ' · ' + source(simulated)
  const summary = breadthCounts(stats)
  const signal =
    tr('本地情绪指数 ', 'Sentiment score ') + (mood ? mood.value + ' / 100 · ' + mood.label : '—')
  const gap = en ? ' · ' : '　'
  const text = [
    tr('全球资产早报', 'Daily market brief'),
    stamp,
    '24H ' + summary,
    signal,
    ...lists.flatMap(({ title, rows }) => [
      title,
      ...(rows.length
        ? rows.map(({ a, delta }) => [a.id, price(a), pct(delta)].join(gap))
        : [tr('暂无标的', 'No matching assets')]),
    ]),
    ...highlights.map((row) => row.join(gap)),
    ...credits,
    tr('各市场 24H 平均涨跌', 'Mean 24h return by market'),
    ...groups.map((g) => g.label + gap + pct(g.avg)),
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
  write(tr('全球资产早报', 'Daily market brief'), 64, 105, 60, light, 'left', 690)
  write('Asset Bubble', 1016, 103, 38, muted, 'right')
  write(data.stamp, 64, 178, 32, muted)
  write(tr('24H　', '24h · ') + data.summary, 64, 270, en ? 36 : 42)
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
      write(tr('暂无标的', 'No matching assets'), 64, y, 32, muted)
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
    write(name, 64, y, en ? 28 : 31, light, 'left', 290)
    write(value, 637, y, 31, light, 'right', 278)
    write(note, 1016, y, en ? 24 : 26, muted, 'right', 354)
    y += 62
  }
  for (const credit of data.credits) {
    write(credit, 64, y, 24, muted)
    y += 42
  }
  y += 26
  write(tr('各市场 24H 平均涨跌', 'Mean 24h return by market'), 64, y, 38)
  y += 68
  for (const g of data.groups) {
    write(g.label, 64, y, 34, light, 'left', 292)
    write(groupCounts(g), 750, y, en ? 26 : 30, muted, 'right', 374)
    write(pct(g.avg), 1016, y, 34, tone(g.avg), 'right', 245)
    y += 65
  }
  const link = document.createElement('a')
  link.download =
    tr('资产早报-', 'Asset-Bubble-brief-') + data.stamp.slice(0, 10).replaceAll('/', '-') + '.png'
  link.href = canvas.toDataURL('image/png')
  link.click()
}

function Brief({ assets, open, simulated, context }: Omit<Props, 'mode'> & { context?: Indicators }) {
  const [notice, setNotice] = useState('')
  const [manual, setManual] = useState('')
  if (!assets.length)
    return (
      <p role="status">
        {tr('暂无报价，获取行情后再生成早报。', 'The brief will be available when quotes arrive.')}
      </p>
    )
  const data = report(assets, simulated, context),
    { stats } = data
  async function copy() {
    try {
      await navigator.clipboard.writeText(data.text)
      setManual('')
      setNotice(tr('已复制早报', 'Brief copied'))
    } catch {
      setManual(data.text)
      setNotice(
        tr(
          '浏览器未允许复制，请选择下方文字手动复制。',
          'Clipboard access is blocked. Select and copy the text below.',
        ),
      )
    }
  }
  return (
    <div className="ins-stack">
      <div className="ins-band">
        <span className="ins-note">
          {tr('最新报价 ', 'Latest quote ')}
          {data.stamp}
        </span>
        <div className="ins-actions">
          <Button label={tr('复制早报', 'Copy brief')} icon={<Copy size={16} />} onClick={copy} />
          <Button
            label={tr('下载长图', 'Save PNG')}
            icon={<Download size={16} />}
            onClick={() => {
              try {
                saveImage(data)
                setNotice(tr('已生成 PNG 长图', 'PNG ready'))
              } catch {
                setNotice(
                  tr('无法生成长图，请复制文字版。', 'Could not export the image. Copy the text instead.'),
                )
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
        <textarea
          readOnly
          aria-label={tr('早报文字', 'Brief text')}
          rows={6}
          value={manual}
          onFocus={(e) => e.target.select()}
        />
      )}
      <div>
        <div className="ins-band">
          <strong>{tr('24H 市场广度', '24h market breadth')}</strong>
          <span className="ins-note">{data.signal}</span>
        </div>
        <div className="ins-track" aria-hidden="true">
          {[stats.up, stats.flat, stats.down].map((v, i) => (
            <i key={i} style={{ flex: v, background: ['var(--up)', 'var(--muted)', 'var(--down)'][i] }} />
          ))}
        </div>
        <div className="ins-band">
          <span className="gain">
            {tr('上涨 ', 'Up ')}
            {stats.up}
          </span>
          <span className="ins-note">
            {tr(`持平 ${stats.flat}　缺失 ${stats.missing}`, `Flat ${stats.flat} · Missing ${stats.missing}`)}
          </span>
          <span className="loss">
            {tr('下跌 ', 'Down ')}
            {stats.down}
          </span>
        </div>
      </div>
      {!simulated && (
        <section>
          <h3>{tr('资金与期权', 'Fund flows and options')}</h3>
          <Metrics items={data.highlights.slice(0, 3)} />
          <SourceLine data={context} />
        </section>
      )}
      <div className="ins-lists">
        {data.lists.map(({ title, rows }) => (
          <section key={title}>
            <h3>{title}</h3>
            {!rows.length && <p className="ins-note">{tr('暂无标的', 'No matching assets')}</p>}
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
        <h3>{tr('跨市场脉搏', 'Cross-market signals')}</h3>
        <Metrics items={data.highlights.slice(-6)} />
      </section>
      <section>
        <div className="ins-band">
          <h3>{tr('市场分组', 'Markets')}</h3>
          <span className="ins-note">{tr('24H 等权平均涨跌', '24h equal-weight return')}</span>
        </div>
        {data.groups.map((g) => (
          <div className="ins-group" key={g.label}>
            <span>{g.label}</span>
            <small>{groupCounts(g)}</small>
            <Delta v={g.avg} />
          </div>
        ))}
      </section>
      <p className="ins-note">
        {tr(
          '各市场报价时间不同。休市标的使用最近交易日数据，缺失值不参与排名与平均值计算。',
          'Quote times vary by market. Closed markets show the last session. Rankings and averages exclude missing values.',
        )}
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
    if (demoBuild || (simulated && !requested)) return
    setBusy(true)
    fetch('/api/news', { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error()
        const result: NewsResult = await r.json()
        if (!controller.signal.aborted) setFeed(result)
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setFeed((current) => ({
            ...current,
            errors: [
              tr(
                '无法更新快讯，请检查网络后重试。',
                'Could not refresh news. Check your connection and try again.',
              ),
            ],
          }))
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
        <p>
          {tr(
            '静态演示只使用模拟行情。财经快讯需要自托管服务。',
            'The demo uses simulated quotes. Financial news is available in the self-hosted version.',
          )}
        </p>
        <a href="https://github.com/zjywlive/asset-bubble#quick-start" target="_blank" rel="noreferrer">
          {tr('查看部署指南 ↗', 'Read the deployment guide ↗')}
        </a>
      </div>
    )
  if (simulated && !requested)
    return (
      <div className="ins-stack">
        <p>
          {tr(
            '模拟模式默认不联网，加载快讯会单独查询公开新闻源。',
            'Simulation runs offline by default. Loading news contacts public feeds.',
          )}
        </p>
        <Button label={tr('加载公开快讯', 'Load news')} onClick={() => request(true)} />
      </div>
    )
  return (
    <div className="ins-stack">
      <div className="ins-band">
        <span className="ins-note">
          {tr('公开新闻源 · 每 10 分钟刷新', 'Public feeds · refreshes every 10 minutes')}
        </span>
        <Button
          label={tr('刷新', 'Refresh')}
          isLoading={busy}
          onClick={() => setRefresh((v) => v + 1)}
          icon={<RefreshCw size={16} />}
        />
      </div>
      {busy && <span role="status">{tr('正在获取财经快讯…', 'Loading financial news…')}</span>}
      {!busy && feed.errors.length > 0 && (
        <div role="alert" className="ins-note">
          {feed.errors.map(localizeServer).join(' · ')}
        </div>
      )}
      {!busy && !feed.items.length && (
        <p>{tr('暂时没有快讯，请稍后刷新。', 'No news available. Try refreshing later.')}</p>
      )}
      <div>
        {feed.items.map((n) => (
          <a className="ins-news" key={n.url} href={n.url} target="_blank" rel="noopener noreferrer">
            <span>
              <small>
                {localizeServer(n.source)} · <time dateTime={n.at}>{date.format(new Date(n.at))}</time>
              </small>
              {n.title}
            </span>
            <ArrowUpRight size={16} aria-label={tr('新窗口打开原文', 'Open original article in a new tab')} />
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
          {tr('正在读取宏观指标…', 'Loading market indicators…')}
        </p>
      )}
      {!!data?.errors.length && (
        <div className="ins-band ins-note" role="status">
          <span>{data.errors.map(localizeServer).join(' · ')}</span>
          <Button label={tr('重新读取', 'Retry')} onClick={refresh} />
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
