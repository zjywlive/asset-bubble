import type { Headline as News } from './feedModel.ts'
import { tr, en, locale, localizeServer } from './lang.ts'
import { portable } from './runtime.ts'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import {
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  Star,
  Swords,
  Search as Lens,
  Trash2,
  Send,
  Share2,
  EyeOff,
  ArrowUpRight,
  ThumbsUp,
  MessageSquareText,
  ArrowLeftRight,
} from 'lucide-react'
import {
  type Asset,
  type Interval,
  type Horizon,
  kinds,
  money,
  price,
  intervals,
  movement,
  matches,
  fmt,
  line,
} from './data.ts'
import { Action, Delta, Mark } from './common.tsx'
import { Chart } from './Compare.tsx'
import { Candles, useCandles } from './Candles.tsx'
import './detail.css'

export type Message = { id: string; body: string; at: number; color?: string; likes?: number }

const bySize = (a: Asset, b: Asset) => (b.cap ?? b.size * 1e9) - (a.cap ?? a.size * 1e9)
function venue(a: Asset) {
  if (a.kind === 'option')
    return [a.expiry?.slice(5).replace('-', '/'), a.id.endsWith('C') ? 'CALL' : 'PUT'].join(' ')
  return localizeServer(a.exchange ?? kinds[a.kind])
}

export function Search({
  assets,
  period,
  open,
}: {
  assets: Asset[]
  period: Interval
  open: (id: string) => void
}) {
  const [q, setQ] = useState(''),
    [index, setIndex] = useState(0)
  const input = useRef<HTMLInputElement>(null),
    list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const f = requestAnimationFrame(() => input.current?.focus())
    return () => cancelAnimationFrame(f)
  }, [])
  const ranks = new Map(
    assets
      .slice()
      .sort(bySize)
      .map((a, i) => [a.id, i + 1]),
  )
  const query = q.trim().toUpperCase()
  const relevance = (a: Asset) =>
    a.id === query ? 3 : a.id.startsWith(query) ? 2 : a.id.includes(query) ? 1 : 0
  const results = assets
    .filter((a) => matches(a, query) || venue(a).toUpperCase().includes(query))
    .sort((a, b) =>
      query
        ? relevance(b) - relevance(a) || bySize(a, b)
        : Math.abs(movement(b, period) ?? 0) - Math.abs(movement(a, period) ?? 0),
    )
  const selected = Math.min(index, results.length - 1)
  return (
    <div className="lookup dt-search">
      <label className="query">
        <Lens />
        <input
          name="asset"
          ref={input}
          type="search"
          aria-label={tr('资产代码或名称', 'Symbol or asset name')}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls="dt-results"
          aria-activedescendant={selected >= 0 ? 'dt-result-' + selected : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={tr('搜索代码、名称、赛道或交易所…', 'Symbol, name, sector or exchange…')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setIndex(0)
            if (list.current) list.current.scrollTop = 0
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || !results.length) return
            if (e.key === 'Enter') {
              e.preventDefault()
              e.stopPropagation()
              open(results[selected].id)
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              const k = (selected + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length
              setIndex(k)
              list.current?.children[k]?.scrollIntoView({ block: 'nearest' })
            }
          }}
        />
      </label>
      <p role="status">
        {query
          ? tr(
              `找到 ${results.length} 个标的`,
              `${results.length} ${results.length === 1 ? 'result' : 'results'}`,
            )
          : tr('全市场热门异动', 'Top movers')}{' '}
        · {period} · {tr('# 为展示规模排名', '# ranks assets by display size')}
      </p>
      <div
        ref={list}
        id="dt-results"
        role="listbox"
        aria-label={tr('匹配的资产', 'Matching assets')}
        className="results"
      >
        {results.map((a, i) => (
          <button
            key={a.id}
            id={'dt-result-' + i}
            role="option"
            aria-selected={i === selected}
            tabIndex={-1}
            className={'quote-row ' + (i === selected ? 'highlight' : '')}
            onClick={() => open(a.id)}
          >
            <small className="dt-rank">#{ranks.get(a.id)}</small>
            <Mark a={a} />
            <span className="identity">
              <span>
                <b>{a.id}</b> <small className="dt-venue">{venue(a)}</small>
              </span>
              <small>
                {a.name} · {a.sector}
              </small>
            </span>
            <span className="quote-values">
              {price(a)}
              <Delta v={movement(a, period)} />
            </span>
          </button>
        ))}
      </div>
      {!results.length ? (
        <p>
          {tr('没有匹配的资产。试试 BTC、苹果或半导体。', 'No matches. Try BTC, Apple or semiconductors.')}
        </p>
      ) : (
        <small>
          {tr('↑ ↓ 选择　Enter 查看详情　Esc 关闭', '↑ ↓ Select · Enter View details · Esc Close')}
        </small>
      )}
    </div>
  )
}

type DetailsProps = {
  a: Asset
  assets: Asset[]
  period: Interval
  star: boolean
  toggle: () => void
  open: (id: string) => void
  compare: (battle: boolean) => void
  messages: Message[]
  save: (m: Message[]) => void
  simulated: boolean
  hide: (id: string) => void
}

function chartUrl(a: Asset) {
  const symbol =
    (
      {
        DXY: 'TVC:DXY',
        US10Y: 'TVC:US10Y',
        US30Y: 'TVC:US30Y',
        WTI: 'NYMEX:CL1!',
        BRENT: 'ICEEUR:BRN1!',
      } as Record<string, string>
    )[a.id] ??
    (a.kind === 'crypto'
      ? a.id + 'USD'
      : a.kind === 'perp'
        ? 'BINANCE:' + a.id.split('-')[0] + 'USDT.P'
        : a.id.split(' ')[0].replace('/', ''))
  return 'https://www.tradingview.com/chart/?symbol=' + encodeURIComponent(symbol)
}

function Conversion({ a }: { a: Asset }) {
  const [reverse, flip] = useState(false)
  const [amount, edit] = useState('1')
  if (a.kind === 'bond' || a.id === 'DXY') return null
  const [unit, ccy] = a.id.includes('/') ? a.id.split('/') : [a.id.replace('-PERP', ''), a.currency ?? 'USD']
  const value = Number(amount)
  const converted = reverse ? value / a.price : value * a.price
  const out =
    Number.isFinite(converted) && value >= 0 && amount.trim()
      ? converted.toLocaleString(
          locale,
          reverse || ccy !== 'USD' || converted < 1
            ? { maximumSignificantDigits: 8 }
            : { maximumFractionDigits: 2, minimumFractionDigits: 2 },
        )
      : '—'
  return (
    <div className="dt-convert">
      <label htmlFor="dt-amount">{tr('即时换算', 'Convert at the current price')}</label>
      <div>
        <label>
          <input
            id="dt-amount"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            autoComplete="off"
            name="amount"
            value={amount}
            onChange={(e) => edit(e.target.value)}
          />
          <span>{reverse ? ccy : unit}</span>
        </label>
        <Action
          label={tr('切换换算方向', 'Reverse conversion')}
          icon={<ArrowLeftRight />}
          run={() => {
            flip(!reverse)
            edit('1')
          }}
        />
        <output htmlFor="dt-amount">
          {out} {reverse ? unit : ccy}
        </output>
      </div>
      {['option', 'perp', 'energy'].includes(a.kind) && (
        <small>
          {tr(
            '按报价单位换算，未计合约乘数或杠杆。',
            'Uses the quoted unit. Contract multipliers and leverage are excluded.',
          )}
        </small>
      )}
    </div>
  )
}

const colors = {
  [tr('白色', 'White')]: '#f2f5f9',
  [tr('薄荷绿', 'Mint')]: '#70edbc',
  [tr('金色', 'Gold')]: '#ffd26c',
  [tr('天蓝', 'Sky blue')]: '#80c9ff',
  [tr('粉色', 'Pink')]: '#ff9bb5',
}
function Notes({
  a,
  messages,
  save,
  enable,
}: {
  a: Asset
  messages: Message[]
  save: (m: Message[]) => void
  enable: () => void
}) {
  const [text, setText] = useState('')
  const [color, paint] = useState(Object.values(colors)[0])
  const [removed, undo] = useState<Message | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const local = messages.filter((m) => m.id === a.id)
  const top = local.slice().sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0))[0]
  return (
    <section className="dt-notes" aria-label={tr('本机弹幕', 'Local comments')}>
      <form
        className="comment"
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          save([{ id: a.id, body: text.trim(), at: Date.now(), color }, ...messages].slice(0, 80))
          setText('')
          enable()
        }}
      >
        <input
          ref={input}
          name="comment"
          autoComplete="off"
          maxLength={60}
          aria-label={tr('本机弹幕', 'Local comments')}
          placeholder={tr('写一条本机弹幕…', 'Add a comment…')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          style={{ color }}
        />
        <Button
          type="submit"
          label={tr('发送', 'Post')}
          icon={<Send size={16} />}
          isDisabled={!text.trim()}
        />
      </form>
      <div className="dt-note-tools">
        <div role="group" aria-label={tr('弹幕颜色', 'Comment color')}>
          {Object.entries(colors).map(([name, c]) => (
            <button
              key={c}
              aria-label={name}
              aria-pressed={color === c}
              onClick={() => paint(c)}
              style={{ color: c }}
            >
              <i />
            </button>
          ))}
        </div>
        <div>
          {[
            tr('放量观察', 'Watch volume'),
            tr('等待回调', 'Wait for a pullback'),
            tr('长期关注', 'Watch long term'),
          ].map((s) => (
            <button
              key={s}
              onClick={() => {
                setText(s)
                input.current?.focus()
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      {local.length > 0 && (
        <div className="dt-notelist">
          {local.map((m) => (
            <div className="spread user-note" key={m.at}>
              <span style={m.color ? { color: m.color } : undefined}>
                {m === top && !!m.likes && <small>{tr('本机热评　', 'Top comment · ')}</small>}
                {m.body}
              </span>
              <button
                className="dt-like"
                aria-label={tr(
                  `点赞 ${m.body}，已有 ${m.likes ?? 0} 赞`,
                  `Like ${m.body}, ${m.likes ?? 0} ${m.likes === 1 ? 'like' : 'likes'}`,
                )}
                onClick={() => save(messages.map((t) => (t === m ? { ...m, likes: (m.likes ?? 0) + 1 } : t)))}
              >
                <ThumbsUp size={14} />
                {m.likes ?? 0}
              </button>
              <Action
                small
                label={tr('删除弹幕', 'Delete comment')}
                icon={<Trash2 />}
                run={() => {
                  undo(m)
                  save(messages.filter((n) => n !== m))
                }}
              />
            </div>
          ))}
        </div>
      )}
      {removed && (
        <div className="spread" role="status">
          {tr('已移除弹幕', 'Comment removed')}
          <Button
            label={tr('撤销', 'Undo')}
            onClick={() => {
              save([removed, ...messages].slice(0, 80))
              undo(null)
            }}
          />
        </div>
      )}
    </section>
  )
}

function RelatedNews({ a, assets }: { a: Asset; assets: Asset[] }) {
  const [items, set] = useState<News[]>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/news', { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error()
        const data = await r.json()
        if (!data.items?.length) throw Error()
        if (!controller.signal.aborted) set(data.items)
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true)
      })
    return () => controller.abort()
  }, [])
  const id = a.id.split(/[ -]/)[0]
  const name = assets.find((asset) => asset.id === id)?.name ?? a.name
  const keywords = name
    .split(en ? /[ ·/()]+/ : /[ ·/（）]/)
    .filter(
      (v) =>
        v.length > 1 &&
        !['永续', '美元', 'ETF', 'USD', 'USDT', 'PERPETUAL', 'THE', 'AND', 'INC', 'CORP'].includes(
          v.toUpperCase(),
        ),
    )
  const code = new RegExp('\\b' + id.replaceAll('.', '\\.') + '\\b', 'i')
  const related = items
    ?.filter(
      (item) =>
        item.symbols?.includes(id) ||
        (id.length > 1 && code.test(item.title)) ||
        keywords.some((word) => item.title.toLowerCase().includes(word.toLowerCase())),
    )
    .slice(0, 3)
  return (
    <section className="dt-news">
      <h4>{tr('相关快讯', 'Related news')}</h4>
      {related?.length ? (
        related.map((item) => (
          <a key={item.url} href={item.url} target="_blank" rel="noreferrer">
            <span>
              {item.title}
              <small>
                {localizeServer(item.source)} · {new Date(item.at).toLocaleString(locale)}
              </small>
            </span>
            <ArrowUpRight size={16} />
          </a>
        ))
      ) : (
        <p>
          {failed
            ? tr('暂时无法获取公开快讯。', 'News is temporarily unavailable.')
            : !items
              ? tr('正在加载快讯…', 'Loading news…')
              : tr('最近的公开快讯中没有匹配到该标的。', 'No recent headlines match this asset.')}
        </p>
      )}
    </section>
  )
}

export function Details({
  a,
  assets,
  period,
  star,
  toggle,
  open,
  compare,
  messages,
  save,
  simulated,
  hide,
}: DetailsProps) {
  const [p, set] = useState<Horizon>(period)
  const [mode, change] = useState('line')
  const [flow, setFlow] = useState(true)
  const [copied, setCopied] = useState('')
  const index = assets.findIndex((b) => b.id === a.id)
  const btc = assets.find((b) => b.id === 'BTC')
  const history = useCandles(a, p, simulated)
  const bars = history?.candles ?? []
  const prices = line(a, p).prices
  const spread = bars.length ? bars.flatMap((c) => [c.high, c.low]) : prices.length > 1 ? prices : []
  const pe = a.pe ?? history?.pe,
    shares = a.shares ?? history?.shares
  const dayHigh = a.dayHigh ?? (a.intraday?.prices.length ? Math.max(...a.intraday.prices) : undefined)
  const dayLow = a.dayLow ?? (a.intraday?.prices.length ? Math.min(...a.intraday.prices) : undefined)
  const turnover =
    a.sessionVolume && shares
      ? (100 * a.sessionVolume) / shares
      : a.volume && a.cap
        ? (100 * a.volume) / a.cap
        : undefined
  const fields = [
    ...(a.kind === 'perp'
      ? [
          [tr('未平仓名义额', 'Open interest (USD)'), money(a.oi)],
          [tr('资金费率', 'Funding rate'), a.funding != null ? fmt(a.funding, 4) + '%' : '—'],
        ]
      : [[tr('市值', 'Market cap'), money(a.cap)]]),
    ...(a.kind === 'crypto'
      ? [[tr('流通量', 'Circulating supply'), shares != null ? fmt(shares, 0) : '—']]
      : []),
    ...(a.kind === 'stock'
      ? [
          [tr('市盈率（财年）', 'P/E (fiscal year)'), pe != null ? fmt(pe) + '×' : '—'],
          [tr('在外股数', 'Shares outstanding'), shares != null ? fmt(shares, 0) : '—'],
        ]
      : []),
    ...(a.kind === 'option'
      ? [[tr('隐含波动率', 'Implied volatility'), a.iv != null ? fmt(a.iv) + '%' : '—']]
      : []),
    ...(a.sessionVolume != null
      ? [
          [
            a.kind === 'option'
              ? tr('成交量（张）', 'Volume (contracts)')
              : tr('成交量（股）', 'Volume (shares)'),
            fmt(a.sessionVolume, 0),
          ],
        ]
      : []),
    a.volume == null && a.turnoverUSD != null
      ? [tr('估算成交额', 'Est. traded value'), money(a.turnoverUSD)]
      : [tr('24H 成交额', '24h traded value'), money(a.volume)],
    ...(turnover != null
      ? [
          [
            a.sessionVolume && shares
              ? tr('估算换手率', 'Est. turnover')
              : tr('成交额 / 市值', 'Volume / market cap'),
            fmt(turnover) + '%',
          ],
        ]
      : []),
    [
      a.dayHigh != null && a.dayLow != null
        ? tr('日内区间', 'Day range')
        : tr('分时采样区间', 'Sampled range'),
      dayLow != null && dayHigh != null ? price(a, dayLow) + ' – ' + price(a, dayHigh) : '—',
    ],
    [tr('52 周高点', '52-week high'), a.high52 ? price(a, a.high52) : '—'],
    ...(a.high52 ? [[tr('距高点', 'From 52-week high'), fmt((a.price / a.high52 - 1) * 100) + '%']] : []),
  ]
  const local = messages.filter((m) => m.id === a.id)
  const link = new URL(location.href)
  link.searchParams.set('asset', a.id)
  async function share() {
    try {
      await navigator.clipboard.writeText(link.href)
      setCopied(tr('已复制本地链接', 'Link copied'))
    } catch {
      setCopied(link.href)
    }
  }
  return (
    <div className="details dt-root">
      <div className="dt-title">
        <div className="detail-top">
          <Mark a={a} />
          <div className="identity">
            <h3>
              {a.id} <small className="dt-venue">{venue(a)}</small>
            </h3>
            <small>
              {a.name} · {a.sector}
              {a.expiry && tr(' · 到期 ', ' · Expires ') + a.expiry}
            </small>
          </div>
          <Action
            label={tr('上一个标的', 'Previous asset')}
            icon={<ChevronLeft />}
            run={() => open(assets[(index - 1 + assets.length) % assets.length].id)}
          />
          <Action
            label={tr('下一个标的', 'Next asset')}
            icon={<ChevronRight />}
            run={() => open(assets[(index + 1) % assets.length].id)}
          />
        </div>
        <div className="detail-actions">
          <Button
            label={star ? tr('已自选', 'Watching') : tr('加自选', 'Watch')}
            onClick={toggle}
            icon={<Star size={16} fill={star ? '#ffd36b' : 'none'} />}
          />
          <Button
            label={tr('对比', 'Compare')}
            icon={<ChartNoAxesCombined size={16} />}
            onClick={() => compare(false)}
          />
          <Button
            label={tr('PK', 'Head-to-head')}
            icon={<Swords size={16} />}
            onClick={() => compare(true)}
          />
          {!portable && (
            <Action label={tr('复制资产链接', 'Copy asset link')} icon={<Share2 />} run={share} />
          )}
          <Action label={tr('隐藏资产', 'Hide asset')} icon={<EyeOff />} run={() => hide(a.id)} />
        </div>
      </div>
      {copied && (
        <div role="status" className="dt-clipboard">
          {copied === link.href ? (
            <input
              readOnly
              aria-label={tr('本地链接', 'Asset link')}
              value={copied}
              onFocus={(e) => e.target.select()}
            />
          ) : (
            copied
          )}{' '}
          {tr('· 仅可在可访问此服务的设备打开', '· Requires access to this server')}
        </div>
      )}
      <div className="dt-price">
        <strong>{price(a)}</strong>
        {a.reference && <small>{a.reference}</small>}
        <Delta v={movement(a, p)} />
        <small>{p}</small>
      </div>
      <div className="dt-content">
        <div className="dt-market">
          <div className="dt-controls">
            <SegmentedControl label={tr('图表类型', 'Chart type')} value={mode} onChange={change}>
              <SegmentedControlItem value="line" label={tr('折线', 'Line')} />
              <SegmentedControlItem value="bars" label={tr('K 线', 'Candles')} />
              {btc && a.id !== 'BTC' && <SegmentedControlItem value="btc" label={tr('叠加 BTC', 'vs BTC')} />}
            </SegmentedControl>
            <button aria-pressed={flow} onClick={() => setFlow(!flow)}>
              <MessageSquareText size={15} />
              {flow ? tr('弹幕开', 'Comments on') : tr('弹幕关', 'Comments off')}
            </button>
          </div>
          <div className="dt-range">
            {spread.length > 0 && (
              <small>
                {bars.length ? tr('K 线最高', 'Candle high') : tr('采样最高', 'Sample high')}{' '}
                <b className="gain">{price(a, Math.max(...spread))}</b>
                {tr('　最低 ', ' · Low ')}
                <b className="loss">{price(a, Math.min(...spread))}</b>
              </small>
            )}
          </div>
          <div className="dt-chart">
            {mode === 'bars' ? (
              <Candles a={a} history={history} period={p} key={p} />
            ) : (
              <Chart
                key={mode + p}
                assets={mode === 'btc' && btc ? [a, btc] : [a]}
                relative={mode === 'btc' && !!btc}
                period={p}
                simulated={simulated}
              />
            )}
            {flow && !!local.length && (
              <div className="dt-float" aria-hidden>
                {local.slice(0, 3).map((m, i) => (
                  <span key={m.at} style={{ color: m.color, animationDelay: -i * 4 + 's' }}>
                    {m.body}
                  </span>
                ))}
              </div>
            )}
          </div>
          {mode === 'btc' && (
            <small>
              {tr(
                '两条曲线均以各自期初为 0%，按各自最新报价对齐。',
                'Both lines start at 0% and end at each asset’s latest quote.',
              )}
            </small>
          )}
          <div className="returns">
            {intervals.map((k) => (
              <button key={k} onClick={() => set(k)} aria-pressed={p === k}>
                {k}
                <Delta v={movement(a, k)} />
              </button>
            ))}
          </div>
        </div>
        <dl className="dt-stats">
          {fields.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
          <div>
            <dt>{tr('数据来源', 'Source')}</dt>
            <dd>{localizeServer(a.source)}</dd>
          </div>
          <div>
            <dt>{tr('报价时间', 'Quote time')}</dt>
            <dd>{new Date(a.at).toLocaleString(locale)}</dd>
          </div>
        </dl>
      </div>
      {a.kind === 'stock' && !simulated && (a.turnoverUSD != null || shares != null || pe != null) && (
        <p>
          {(shares != null || pe != null) &&
            tr(
              '美股股数与财年每股收益取自 SEC 披露，可能滞后。',
              'Share counts and annual EPS come from SEC filings and may lag. ',
            )}
          {history?.peFiscalEnd &&
            tr(`财年截至 ${history.peFiscalEnd}。`, `Fiscal year ended ${history.peFiscalEnd}. `)}
          {history?.sharesAsOf &&
            tr(`股数截至 ${history.sharesAsOf}。`, `Shares as of ${history.sharesAsOf}. `)}
          {a.turnoverUSD != null &&
            tr(
              '估算成交额按最近交易日成交股数乘以最新价计算。',
              'Estimated traded value equals the latest price times the most recent session’s volume.',
            )}
        </p>
      )}
      <Conversion a={a} />
      <Notes a={a} messages={messages} save={save} enable={() => setFlow(true)} />
      {!simulated && <RelatedNews a={a} assets={assets} />}
      <a className="dt-external" target="_blank" rel="noreferrer" href={chartUrl(a)}>
        TradingView {a.kind === 'option' ? tr('正股图表', 'underlying chart') : tr('图表', 'chart')}{' '}
        <ArrowUpRight size={16} />
      </a>
    </div>
  )
}
