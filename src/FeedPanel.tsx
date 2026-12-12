import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Drawer } from '@astryxdesign/core/Drawer'
import {
  ArrowUpRight,
  CalendarPlus,
  MapPin,
  Landmark,
  ChartCandlestick,
  Radio,
  Newspaper,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-react'
import { Action, logos } from './common.tsx'
import { type Asset } from './data.ts'
import {
  age,
  calendarFile,
  dayLabel,
  errorLabel,
  eventKinds,
  feedOptions,
  matchesFeed,
  noteFor,
  samples,
  tickers,
  titleFor,
  type Entry,
  type FeedData,
  type Headline,
  type MarketEvent,
} from './feedModel.ts'
import { locale, localizeServer, tr } from './lang.ts'
import { feeds, type Feed } from './preferences.ts'
import { demoBuild } from './runtime.ts'
import './feed.css'

type Props = {
  mode: Feed
  overlay: boolean
  offline: boolean
  stars: string[]
  assets: Asset[]
  open: (id: string) => void
  change: (k: Feed) => void
  close: () => void
}
const names = { news: tr('财经快讯', 'News'), calendar: tr('财经日历', 'Calendar') }

function useFeed(mode: Feed, example: boolean) {
  const [data, setData] = useState<FeedData | null>(() => (example ? samples(mode, Date.now()) : null))
  const [loading, setLoading] = useState(!example)
  const [failed, setFailed] = useState(false)
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    if (example) return
    const controller = new AbortController()
    async function load() {
      setLoading(true)
      try {
        const res = await fetch('/api/' + mode, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        })
        if (!res.ok) throw Error()
        const result: FeedData = await res.json()
        if (controller.signal.aborted) return
        const unavailable = !result.items.length && !!result.errors.length
        setData((previous) => (unavailable && previous ? { ...previous, errors: result.errors } : result))
        setFailed(unavailable)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void load()
    const timer = setInterval(() => {
      if (!document.hidden) void load()
    }, 600000)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [mode, example, nonce])
  return { data, loading, failed, refresh: () => setNonce((v) => v + 1) }
}

function Thumbnail({ item }: { item: Headline }) {
  const [broken, setBroken] = useState(false)
  const Fallback =
    item.source === '美联储'
      ? Landmark
      : item.source === '香港电台'
        ? Radio
        : item.source === 'Nasdaq'
          ? ChartCandlestick
          : Newspaper
  const mark = logos[item.symbols?.[0] ?? '']
  return (
    <span className="feed-thumb" aria-hidden>
      {item.image && !broken ? (
        <img
          width={64}
          height={64}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          src={item.image}
          onError={() => setBroken(true)}
        />
      ) : mark ? (
        <img className="feed-logo" width={30} height={30} src={mark} alt="" />
      ) : (
        <Fallback size={24} />
      )}
    </span>
  )
}

function saveEvent(item: MarketEvent) {
  const file = new Blob([calendarFile(item, new Date())], { type: 'text/calendar;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = item.id + '.ics'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function EntryCard({
  item,
  now,
  available,
  open,
}: {
  item: Entry
  now: number
  available: Set<string>
  open: Props['open']
}) {
  const event = 'date' in item
  const ids = tickers(item)
  const title = titleFor(item)
  const chips = ids.length ? (
    <div className="feed-tickers" translate="no">
      {ids.map((id) =>
        available.has(id) && !(event && item.market === 'TWSE') ? (
          <button
            key={id}
            onClick={() => open(id)}
            aria-label={tr('查看 ' + id + ' 行情', 'View ' + id + ' quote')}
          >
            {id}
          </button>
        ) : (
          <span key={id}>{id}</span>
        ),
      )}
    </div>
  ) : null
  if (event) {
    const csv = item.source === 'Alpha Vantage'
    return (
      <article className="feed-card feed-event">
        <div className="event-top">
          {chips}
          <span>
            {eventKinds[item.kind]} · {item.market === 'TWSE' ? tr('台股', 'TWSE') : tr('美股', 'US')}
          </span>
        </div>
        <h3>{title}</h3>
        {noteFor(item) && <p>{noteFor(item)}</p>}
        {item.location && (
          <p>
            <MapPin size={14} />
            {item.location}
          </p>
        )}
        {item.url && (
          <div className="event-foot">
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              {item.source}
              {csv ? ' · CSV' : ''}
              <ArrowUpRight size={13} />
            </a>
            <Action
              small
              label={tr('下载日历文件', 'Download calendar file') + ' · ' + item.symbol}
              icon={<CalendarPlus size={16} />}
              run={() => saveEvent(item)}
            />
          </div>
        )}
      </article>
    )
  }
  const story = (
    <>
      <Thumbnail item={item} />
      <div>
        <h3 title={title}>{title}</h3>
        <p>
          {localizeServer(item.source)}
          <span>·</span>
          <time dateTime={item.at} title={new Date(item.at).toLocaleString(locale)}>
            {age(item.at, now)}
          </time>
          {item.url && <ArrowUpRight size={14} aria-label={tr('新窗口打开原文', 'Open in a new tab')} />}
        </p>
      </div>
    </>
  )
  return (
    <article className="feed-card">
      {item.url ? (
        <a className="feed-story" href={item.url} target="_blank" rel="noopener noreferrer">
          {story}
        </a>
      ) : (
        <div className="feed-story">{story}</div>
      )}
      {chips}
    </article>
  )
}

function List({
  mode,
  example,
  stars,
  assets,
  open,
  loadPublic,
}: Pick<Props, 'mode' | 'stars' | 'assets' | 'open'> & {
  example: boolean
  loadPublic: () => void
}) {
  const [query, setQuery] = useState('')
  const [watched, setWatched] = useState(false)
  const [kind, setKind] = useState('')
  const { data, loading, failed, refresh } = useFeed(mode, example)
  const [now, setTime] = useState(Date.now)
  const available = useMemo(
    () => new Set(assets.filter((a) => mode === 'news' || a.kind === 'stock').map((a) => a.id)),
    [assets, mode],
  )
  const options = useMemo(() => feedOptions(mode, data?.items ?? [], kind), [mode, data, kind])
  const rows = useMemo(
    () => data?.items.filter((i) => matchesFeed(i, query, watched ? stars : null, kind)) ?? [],
    [data, query, watched, stars, kind],
  )
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (list.current) list.current.scrollTop = 0
  }, [query, watched, kind])
  useEffect(() => {
    if (mode !== 'news') return
    const timer = setInterval(() => setTime(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [mode])
  const placeholder = tr('标题或代码…', 'Title or ticker…')
  const watch = tr('只看自选', 'Watchlist only')
  const filtered = !!(query || kind || watched)
  return (
    <>
      <div className="feed-tools">
        <label>
          <Search size={16} />
          <input
            type="search"
            name="feed-query"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            aria-label={tr('搜索标题或代码', 'Search title or ticker')}
          />
        </label>
        <Action
          small
          label={watch}
          icon={<Star size={17} fill={watched ? 'currentColor' : 'none'} />}
          active={watched}
          run={() => setWatched(!watched)}
        />
        {!example && (
          <Action
            small
            label={tr('刷新', 'Refresh')}
            icon={<RefreshCw size={16} />}
            disabled={loading}
            run={refresh}
          />
        )}
      </div>
      <div className="feed-context">
        <select
          name="feed-filter"
          aria-label={mode === 'calendar' ? tr('日程类型', 'Event type') : tr('快讯筛选', 'News filter')}
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="">
            {mode === 'calendar' ? tr('全部日程', 'All events') : tr('全部快讯', 'All news')}
          </option>
          {mode === 'news' && <option value="linked">{tr('关联资产', 'Linked assets')}</option>}
          {(mode === 'calendar' || !example) &&
            options.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
        </select>
        {example ? (
          <span className="feed-sim">{tr('模拟示例', 'Simulated')}</span>
        ) : mode === 'calendar' ? (
          <span>{tr('未来两周 · 当地日期', '2 weeks · Local dates')}</span>
        ) : (
          <span>{tr('最新发布', 'Newest first')}</span>
        )}
      </div>
      {example && !demoBuild && (
        <button className="connect-feed" onClick={loadPublic}>
          {tr('联网读取公开数据', 'Load public data online')} <ArrowUpRight size={14} />
        </button>
      )}
      <div
        className="feed-list"
        ref={list}
        tabIndex={0}
        aria-label={names[mode]}
        role="region"
        aria-busy={loading}
      >
        {loading && (
          <p className="feed-message" role="status">
            {tr('正在读取…', 'Loading…')}
          </p>
        )}
        {failed && !loading && (
          <p className="feed-message" role="status">
            {data?.items.length
              ? tr('刷新失败，保留上次的内容。', 'Refresh failed. Showing earlier results.')
              : tr('暂时无法读取数据，请稍后重试。', 'Could not load data. Try again later.')}
            <button onClick={refresh}>{tr('重试', 'Retry')}</button>
          </p>
        )}
        {!!data?.errors.length && (
          <details className="feed-errors">
            <summary>
              {failed
                ? tr('查看来源错误', 'Source errors')
                : tr('部分来源暂不可用', 'Some sources are unavailable')}
            </summary>
            {data.errors.map((e) => (
              <p key={e}>{errorLabel(e)}</p>
            ))}
          </details>
        )}
        {!loading && !failed && data && !rows.length && (
          <p className="feed-message" role="status">
            {watched && !stars.length
              ? tr('还没有自选资产。', 'Your watchlist is empty.')
              : filtered
                ? tr('没有匹配的内容。', 'No matches found.')
                : tr('暂无内容，请稍后刷新。', 'No items yet. Try again later.')}
            {filtered && (
              <button
                onClick={() => {
                  setWatched(false)
                  setQuery('')
                  setKind('')
                }}
              >
                {tr('清除筛选', 'Clear filters')}
              </button>
            )}
          </p>
        )}
        {rows.map((item, i) => {
          const prev = rows[i - 1]
          const heading = 'date' in item && (!prev || !('date' in prev) || prev.date !== item.date)
          return (
            <Fragment key={'date' in item ? item.id : item.url || item.at}>
              {heading && (
                <h2 className="feed-day">
                  <time dateTime={item.date}>{dayLabel(item.date)}</time>
                </h2>
              )}
              <EntryCard item={item} now={now} open={open} available={available} />
            </Fragment>
          )
        })}
      </div>
    </>
  )
}

export function FeedPanel({ mode, overlay, offline, change, close, ...rest }: Props) {
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (overlay) return
    const previous = document.activeElement
    if (!(previous instanceof HTMLElement) || previous === document.body) return
    panel.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({ preventScroll: true })
    return () => {
      if (previous.isConnected && document.activeElement === document.body)
        previous.focus({ preventScroll: true })
    }
  }, [overlay])
  const [connected, setConnected] = useState(false)
  const example = demoBuild || (offline && !connected)
  const content = (
    <aside ref={panel} className="feed-panel" aria-label={names[mode]}>
      <div className="feed-head" role="group" aria-label={tr('切换资讯', 'Switch feed')}>
        {feeds.map((k) => (
          <button key={k} aria-pressed={mode === k} onClick={() => change(k)}>
            {names[k]}
          </button>
        ))}
        <Action small icon={<X size={18} />} label={tr('关闭侧栏', 'Close panel')} run={close} />
      </div>
      <List
        {...rest}
        key={mode + example}
        mode={mode}
        example={example}
        loadPublic={() => setConnected(true)}
      />
    </aside>
  )
  return overlay ? (
    <Drawer
      isOpen
      side="start"
      width="min(390px,100vw)"
      label={names[mode]}
      padding={0}
      className="feed-drawer"
      onOpenChange={(v) => {
        if (!v) close()
      }}
    >
      {content}
    </Drawer>
  ) : (
    content
  )
}
