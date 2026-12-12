import { tr, en, locale, language, switchLanguage, sectorLabel, localizeServer } from './lang.ts'
import { demoBuild, portable, writeLocal } from './runtime.ts'
import { createRoot } from 'react-dom/client'
import { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react'
import { Theme } from '@astryxdesign/core/theme'
import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import english from '@astryxdesign/core/locales/en.generated.js'
import zhCN from '@astryxdesign/core/locales/zh-CN.generated.js'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'
import { Button } from '@astryxdesign/core/Button'
import {
  Star,
  Search as Lens,
  Menu,
  Pause,
  Play,
  Maximize,
  Minimize,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  Orbit,
  Volume2,
  VolumeX,
  Crosshair,
  Magnet,
  Camera,
  Minus,
  Plus,
  Clapperboard,
  MessageSquareText,
  X,
  Ellipsis,
  Settings2,
  Waypoints,
  Split,
  LayoutGrid,
  Layers3,
  Palette,
  Tag,
  Bomb,
  Radio,
} from 'lucide-react'
import { type Asset, type Interval, inMarket, price, movement, pct, sign } from './data.ts'
import { layouts, sizes, clamp } from './physics.ts'
import { Bubbles } from './Bubbles.tsx'
import { Modal, Picker, Action, useSave } from './common.tsx'
import { Details, Search, type Message } from './Details.tsx'
import { Heatmap, Ranking } from './Views.tsx'
import { Compare } from './Compare.tsx'
import { FeedPanel } from './FeedPanel.tsx'
import { Insights } from './Insights.tsx'
import { Scenario } from './Scenario.tsx'
import { usePortfolio, Portfolio } from './Portfolio.tsx'
import { Widget } from './Widget.tsx'
import { Guide } from './Guide.tsx'
import {
  Navigation,
  ViewTabs,
  Brand,
  tabs,
  analyses,
  panelTitles,
  type Panel,
  type Section,
} from './Navigation.tsx'
import { Settings, ViewEditor, Option } from './Settings.tsx'
import { Radar } from './Radar.tsx'
import { MarketBar, Overview, FilterPanel, Status } from './MarketBar.tsx'
import {
  edges,
  colors,
  labels,
  shapes,
  display,
  loadPrefs,
  pageLimit,
  tools,
  scopes,
  baseFilter,
  isPreset,
  type Feed,
  type Prefs,
  type Filter,
  type Preset,
  type Tab,
} from './preferences.ts'
import { replay, useQuotes } from './quotes.ts'
import { exportPoster } from './poster.ts'
import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import '@astryxdesign/theme-neutral/theme.css'
import '@astryxdesign/theme-neutral/fonts.css'
import './style.css'
import './shell.css'

const layoutIcons = { free: Waypoints, orbit: Orbit, split: Split, group: LayoutGrid }
function useMedia(condition: string) {
  const [matches, set] = useState(() => matchMedia(condition).matches)
  useEffect(() => {
    const m = matchMedia(condition)
    const sync = () => set(m.matches)
    m.addEventListener('change', sync)
    return () => m.removeEventListener('change', sync)
  }, [condition])
  return matches
}
function initialFeed() {
  const k = new URLSearchParams(location.search).get('panel')
  return k === 'news' || k === 'calendar' ? k : null
}
function initialSection() {
  const s = new URLSearchParams(location.search).get('settings')
  return s && ['display', 'chart', 'feeds', 'local', 'keys'].includes(s) ? (s as Section) : null
}
function Ticker({
  rows,
  period,
  messages,
  open,
  online,
}: {
  rows: Asset[]
  period: Interval
  messages: Message[]
  open: (id: string) => void
  online: boolean
}) {
  const [headlines, setHeadlines] = useState<{ title: string; url: string; source: string }[]>([])
  useEffect(() => {
    if (!online) return
    const controller = new AbortController()
    const update = () =>
      fetch('/api/news', { signal: controller.signal })
        .then((r) => r.json())
        .then((res) => setHeadlines(res.items.slice(0, 3)))
        .catch(() => setHeadlines([]))
    void update()
    const timer = setInterval(update, 600000)
    return () => {
      controller.abort()
      clearInterval(timer)
    }
  }, [online])
  const news = rows
    .slice()
    .filter((a) => movement(a, period) != null)
    .sort((a, b) => Math.abs(movement(b, period)!) - Math.abs(movement(a, period)!))
    .slice(0, 8)
  const items = [
    ...messages.filter((m) => rows.some((a) => a.id === m.id)).slice(0, 5),
    ...news.map((a) => ({
      id: a.id,
      body: period + ' ' + pct(movement(a, period)) + '  ' + price(a),
      at: 0,
      color: undefined,
    })),
  ]
  return (
    <div className="ticker">
      <div>
        {items.map((m, i) => (
          <span key={m.id + m.at}>
            <button
              style={m.color ? { color: m.color, background: '#121820', paddingInline: 8 } : undefined}
              onClick={() => open(m.id)}
            >
              <b
                className={sign(
                  movement(
                    rows.find((a) => a.id === m.id)!,
                    period,
                  ),
                )}
              >
                {m.id}
              </b>
              {m.body}
            </button>
            {online && headlines[i] && (
              <a target="_blank" rel="noreferrer" href={headlines[i].url}>
                <Radio size={14} />
                {localizeServer(headlines[i].source)} · {headlines[i].title}
              </a>
            )}
          </span>
        ))}
      </div>
    </div>
  )
}
function App() {
  const [initial] = useState(() => new URLSearchParams(location.search))
  const t = initial.get('view') as Tab,
    scope = initial.get('market') ?? 'all'
  const [tab, setTab] = useState<Tab>(Object.hasOwn(tabs, t) ? t : 'bubble')
  const [filter, setFilter] = useState<Filter>({
    ...baseFilter,
    scope: Object.hasOwn(scopes, scope) ? scope : 'all',
  })
  const [prefs, setPrefs] = useState(loadPrefs),
    [stored, setStored] = useState(true)
  const [starData, setStars] = useSave<string[]>('stars', [])
  const [saved, save] = useSave<Message[]>('comments', [])
  const [viewData, setViews] = useSave<Preset[]>('views', [])
  const [records, award] = useSave<Record<string, number>>('explorations', {})
  const stars = useMemo(
    () => (Array.isArray(starData) ? starData.filter((k) => typeof k === 'string') : []),
    [starData],
  )
  const views = useMemo(() => (Array.isArray(viewData) ? viewData.filter(isPreset) : []), [viewData])
  const messages = useMemo(
    () =>
      Array.isArray(saved)
        ? saved.filter((m) => m && typeof m.body === 'string' && typeof m.id === 'string')
        : [],
    [saved],
  )
  function change(patch: Partial<Prefs>) {
    setPrefs((v) => ({ ...v, ...patch }))
  }
  useEffect(() => {
    try {
      writeLocal('ab:prefs:v2', JSON.stringify(prefs))
      setStored(true)
    } catch {
      setStored(false)
    }
  }, [prefs])
  const [section, setSection] = useState<Section | null>(initialSection)
  useEffect(() => {
    if (section) document.querySelector<HTMLElement>('.pref-title h1')?.focus({ preventScroll: true })
  }, [!!section])
  const [panel, setPanel] = useState<Panel | null>(initial.get('asset') ? 'detail' : null)
  const [focus, setFocus] = useState(initial.get('asset') ?? ''),
    [highlight, hover] = useState<string | null>(null)
  const [drawer, setDrawer] = useState(false),
    [wideTablet, expand] = useState(false),
    [immersive, setImmersive] = useState(false)
  const mobile = useMedia('(max-width:780px)'),
    medium = useMedia('(max-width:1120px)')
  const [feed, setFeed] = useState<Feed | null>(initialFeed)
  const visibleFeed = section || immersive ? null : feed
  const overlay = useMedia('(max-width:980px)')
  const docked = !!visibleFeed && !overlay
  const mini = docked || (medium ? !wideTablet : prefs.collapsed)
  const light = useMedia('(prefers-color-scheme: light)'),
    reduce = useMedia('(prefers-reduced-motion: reduce)')
  const theme = prefs.theme === 'auto' ? (light ? 'light' : 'dark') : prefs.theme
  const paused = prefs.motion === 'system' ? reduce : prefs.motion === 'off'
  const [page, setPage] = useState(0),
    [area, setArea] = useState(520000),
    [zoom, scale] = useState(1)
  const [burst, pop] = useState(0),
    [shuffle, mix] = useState(0)
  const [playback, seek] = useState<number | null>(null),
    [playing, play] = useState(false)
  const [toast, notify] = useState(''),
    [burstId, report] = useState('')
  const scene = useRef<HTMLDivElement>(null),
    demoBurst = useRef(false)
  const quotes = useQuotes(demoBuild ? { ...prefs, offline: true, stream: false } : prefs)
  const { assets, simulated, status } = quotes
  const book = usePortfolio(assets, simulated, demoBuild || !simulated || prefs.offline, quotes.failure)
  const p = prefs.period
  const isField = tab === 'bubble' || tab === 'both'
  const LayoutIcon = layoutIcons[prefs.layout]
  const current = assets.find((a) => a.id === focus)
  const paramsUrl = new URL(location.pathname, location.href)
  if (en || initial.has('lang') || demoBuild) paramsUrl.searchParams.set('lang', language)
  if (tab !== 'bubble') paramsUrl.searchParams.set('view', tab)
  if (filter.scope !== 'all') paramsUrl.searchParams.set('market', filter.scope)
  if (feed) paramsUrl.searchParams.set('panel', feed)
  const share = paramsUrl.href
  if (section) paramsUrl.searchParams.set('settings', section)
  if (panel === 'detail' && focus) paramsUrl.searchParams.set('asset', focus)
  useEffect(() => {
    if (!portable) history.replaceState(history.state, '', paramsUrl.href)
  }, [paramsUrl.href])
  useEffect(() => {
    function back() {
      setSection(initialSection())
      setFeed(initialFeed())
      setPanel(null)
      setDrawer(false)
      setImmersive(false)
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [])
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.palette = prefs.palette
    document
      .querySelector('meta[name=theme-color]')
      ?.setAttribute('content', theme === 'dark' ? '#080b10' : '#f7f9fc')
  }, [theme, prefs.palette])
  useEffect(() => {
    if (!mobile) setDrawer(false)
  }, [mobile])
  function unlock(k: string) {
    award((prev) => (prev?.[k] ? prev : { ...prev, [k]: Date.now() }))
  }
  function close() {
    setPanel(null)
  }
  function route(s: Section | null) {
    if (!portable && !section && s) history.pushState({ settings: true }, '', paramsUrl.href)
    close()
    setDrawer(false)
    setSection(s)
    setImmersive(false)
    stopReplay()
  }
  function show(k: Panel) {
    hover(null)
    setDrawer(false)
    if (k === 'news' || k === 'calendar') {
      close()
      setSection(null)
      setImmersive(false)
      setFeed(visibleFeed === k ? null : k)
      return
    }
    setPanel(k)
    if (k === 'detail') return
    if (k === 'compare' || k === 'battle') setFocus('')
    if (k === 'scenario' || k === 'battle' || k === 'brief') unlock(k)
  }
  function open(id: string) {
    setFocus(id)
    show('detail')
  }
  function compare(id: string, battle = false) {
    show(battle ? 'battle' : 'compare')
    setFocus(id)
  }
  function toggle(id: string) {
    if (!stars.includes(id)) unlock('star')
    setStars(stars.includes(id) ? stars.filter((s) => s !== id) : [...stars, id])
  }
  function stopReplay() {
    play(false)
    seek(null)
  }
  function update(next: Filter) {
    setFilter(next)
    hover(null)
    setPage(0)
    stopReplay()
  }
  function go(k: Tab) {
    route(null)
    setTab(k)
    setPage(0)
    hover(null)
  }
  function changeMarket(scope: string) {
    route(null)
    update({ ...baseFilter, scope, mixed: filter.mixed })
  }
  function collapse() {
    if (mobile) setDrawer((v) => !v)
    else if (docked) {
      setFeed(null)
      if (medium) expand(true)
      else change({ collapsed: false })
    } else if (medium) expand((v) => !v)
    else change({ collapsed: !prefs.collapsed })
  }
  function zen() {
    if (!immersive) unlock('zen')
    setImmersive(!immersive)
  }
  function step(by: number) {
    const shape = edges[clamp(edges.indexOf(prefs.shape) + by, 0, edges.length - 1)]
    change({ shape })
  }
  function animate() {
    change({ motion: paused ? 'on' : 'off' })
  }
  function zoomBy(by: number) {
    scale((z) => (by ? clamp(+(z + by).toFixed(2), 0.7, 1.45) : 1))
  }
  useEffect(() => {
    if (prefs.shape === 'triangle') unlock('triangle')
    if (prefs.magnet) unlock('magnet')
  }, [prefs.shape, prefs.magnet])
  useEffect(() => {
    if (book.holdings.length) unlock('portfolio')
  }, [book.holdings.length])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => {
      notify('')
      report('')
    }, 4500)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.isComposing || e.defaultPrevented || e.altKey) return
      const key = e.key.toLowerCase()
      const cmd = e.ctrlKey || e.metaKey
      if (!panel && document.querySelector('[role=dialog]')) return
      if (cmd && key === 'k') {
        e.preventDefault()
        show('search')
        return
      }
      if (panel || drawer) return
      if (cmd && key === ',') {
        e.preventDefault()
        route(section ? null : 'display')
        return
      }
      if (cmd && key === 'b') {
        e.preventDefault()
        collapse()
        return
      }
      if (cmd) return
      if (key === 'escape') {
        if (section) route(null)
        else if (visibleFeed) setFeed(null)
        else if (playback != null) stopReplay()
        else setImmersive(false)
        return
      }
      if ((e.target as Element)?.closest('input,textarea,select,[contenteditable=true]')) return
      if (key === '/') {
        e.preventDefault()
        show('search')
        return
      }
      if (key === '?') {
        show('guide')
        return
      }
      if (section) return
      if (['1', '2', '3', '4'].includes(key)) {
        go((Object.keys(tabs) as Tab[])[+key - 1])
        return
      }
      if (key === 'f') {
        show('sentiment')
        return
      }
      if (!isField) return
      if (key === ' ' && !(e.target as Element)?.closest('button,a,[role=button]')) {
        e.preventDefault()
        animate()
      }
      if (key === 'z') zen()
      if (key === '[' || key === ']') step(key === '[' ? 1 : -1)
      if (key === '+' || key === '=' || key === '-' || key === '0')
        zoomBy(key === '0' ? 0 : key === '-' ? -0.15 : 0.15)
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  })
  const holdings = book.holdings.map((h) => h.id).join('|')
  const market = useMemo(
    () =>
      assets.filter(
        (a) =>
          !prefs.hidden.includes(a.id) &&
          (filter.scope === 'holdings'
            ? holdings.split('|').includes(a.id)
            : filter.scope === 'all'
              ? filter.mixed.some((k) => inMarket(a, k, stars))
              : inMarket(a, filter.scope, stars)),
      ),
    [assets, filter, stars, prefs.hidden, holdings],
  )
  const rows = useMemo(
    () =>
      market.filter(
        (a) =>
          (!filter.sector || filter.sector === a.sector) &&
          (filter.direction === 'all' || (movement(a, p) ?? 0) * (filter.direction === 'up' ? 1 : -1) > 0),
      ),
    [market, filter, p],
  )
  useLayoutEffect(() => {
    const el = scene.current
    if (!el) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) setArea(Math.floor(width * height))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [isField, !!rows.length, section])
  const count = pageLimit(area, prefs.limit, zoom)
  const pages = Math.max(1, Math.ceil(rows.length / count)),
    index = Math.min(page, pages - 1)
  const sorted = useMemo(
    () => rows.slice().sort((a, b) => (b.cap ?? b.size * 1e9) - (a.cap ?? a.size * 1e9)),
    [rows],
  )
  const ranks = useMemo(
    () =>
      new Map(
        assets
          .slice()
          .sort((a, b) => (b.cap ?? b.size * 1e9) - (a.cap ?? a.size * 1e9))
          .map((a, i) => [a.id, i + 1]),
      ),
    [assets],
  )
  const visible = useMemo(() => sorted.slice(index * count, (index + 1) * count), [sorted, index, count])
  const [replayBase, setReplayBase] = useState<Asset[]>([])
  const shown = useMemo(
    () => (playback == null ? visible : replay(replayBase, p, playback / 100)),
    [visible, replayBase, p, playback],
  )
  function startReplay() {
    if (playback != null) {
      stopReplay()
      return
    }
    if (!replay(visible, p, 1).length) {
      notify(
        tr('所选资产缺少这一周期的历史曲线', 'No price history for this interval. Try another time range.'),
      )
      return
    }
    unlock('replay')
    setReplayBase(visible)
    seek(0)
    play(!reduce)
  }
  useEffect(() => {
    if (!playing || playback == null) return
    if (playback >= 100) {
      play(false)
      return
    }
    const timer = setTimeout(() => seek(Math.min(100, playback + 2)), 280)
    return () => clearTimeout(timer)
  }, [playback, playing])
  useLayoutEffect(() => {
    stopReplay()
  }, [p, prefs.offline, simulated, quotes.snap?.external, index, tab])
  useEffect(() => {
    if (immersive && !rows.length) setImmersive(false)
  }, [immersive, rows.length])
  const title = panel
    ? panel in analyses
      ? analyses[panel as keyof typeof analyses][0]
      : panelTitles[panel as keyof typeof panelTitles]
    : ''
  const actions = { rows, period: p, stars, toggle, open, highlight, hover, compare }
  const openSources = () => route('feeds')
  const view: Preset = { ...display(prefs), ...filter, name: '', tab }
  function apply(v: Preset) {
    go(v.tab)
    change(display({ ...prefs, ...v }))
    update({ scope: v.scope, sector: sectorLabel(v.sector), mixed: v.mixed, direction: v.direction })
    notify(tr('已应用「' + v.name + '」', 'Applied “' + v.name + '”'))
  }
  const poster = async () => {
    if (!scene.current) return
    try {
      await exportPoster(
        scene.current,
        scopes[filter.scope as keyof typeof scopes] +
          ' · ' +
          p +
          (playback == null ? '' : tr(' · 历史回放', ' · Historical replay')),
        status + ' · ' + quotes.stamp.toLocaleString(locale),
      )
    } catch {
      notify(tr('海报导出失败，请稍后再试', 'Could not export the poster. Try again.'))
    }
  }
  const controls = [
    [tr('时光回放', 'Replay'), Clapperboard, startReplay, playback != null],
    [tr('弹射洗牌', 'Shuffle'), Shuffle, () => mix((v) => v + 1)],
    [tr('磁力光标', 'Magnetic cursor'), Magnet, () => change({ magnet: !prefs.magnet }), prefs.magnet],
    [
      tr('气泡音效', 'Bubble sounds'),
      prefs.sound ? Volume2 : VolumeX,
      () => change({ sound: !prefs.sound }),
      prefs.sound,
    ],
    [
      tr('飘屏弹幕', 'Scrolling ticker'),
      MessageSquareText,
      () => change({ ticker: !prefs.ticker }),
      prefs.ticker,
    ],
    [
      tr('爆破演示', 'Burst demo'),
      Bomb,
      () => {
        demoBurst.current = true
        pop((v) => v + 1)
      },
    ],
    [tr('缩小', 'Zoom out'), Minus, () => zoomBy(-0.15)],
    [tr('重置视角', 'Reset zoom'), Crosshair, () => zoomBy(0)],
    [tr('放大', 'Zoom in'), Plus, () => zoomBy(0.15)],
    [tr('导出海报', 'Export poster'), Camera, poster],
  ] as const
  return (
    <Theme theme={neutralTheme} mode={theme}>
      <div className={'app-shell' + (immersive ? ' is-zen' : '') + (mini ? ' is-mini' : '')}>
        <a className="skip" href={section ? '#prefs' : '#market'}>
          {tr('跳到主要内容', 'Skip to main content')}
        </a>
        {!immersive && (
          <Navigation
            feed={visibleFeed}
            tab={tab}
            inSettings={!!section}
            scope={filter.scope}
            go={go}
            show={show}
            settings={() => route('display')}
            star={() => changeMarket(filter.scope === 'star' ? 'all' : 'star')}
            starCount={stars.length}
            alertCount={book.activeCount}
            holdCount={book.entries.length}
            hidden={prefs.hiddenTools}
            collapsed={mini}
            toggle={collapse}
            mobile={mobile}
            drawer={drawer}
            close={() => setDrawer(false)}
          />
        )}
        {visibleFeed && (
          <FeedPanel
            mode={visibleFeed}
            overlay={overlay}
            offline={prefs.offline || demoBuild}
            stars={stars}
            assets={assets}
            open={open}
            change={setFeed}
            close={() => setFeed(null)}
          />
        )}
        <div className="app-right">
          {mobile && !immersive && (
            <header className="mobile-top">
              <Action label={tr('打开导航', 'Open navigation')} icon={<Menu />} run={() => setDrawer(true)} />
              <Brand heading={!section} />
              <button className="language-toggle" lang={en ? 'zh-CN' : 'en'} onClick={switchLanguage}>
                {en ? '中文' : 'EN'}
              </button>
              <Action label={tr('搜索资产', 'Search assets')} icon={<Lens />} run={() => show('search')} />
              <Action label={tr('设置', 'Settings')} icon={<Settings2 />} run={() => route('display')} />
            </header>
          )}
          {section && (
            <main id="prefs" tabIndex={-1}>
              <Settings
                scope={filter.scope}
                prefs={prefs}
                change={change}
                section={section}
                route={route}
                quotes={quotes}
                stored={stored}
                count={count}
                stars={stars}
                views={views}
                restore={(v) => {
                  setPrefs(v.preferences)
                  setStars(v.stars)
                  setViews(v.views)
                }}
                share={share}
              />
            </main>
          )}
          <div hidden={!!section} className={'terminal' + (immersive ? ' immersive' : '')}>
            {prefs.summary && !immersive && <Overview quotes={quotes} source={openSources} show={show} />}
            {!immersive && (
              <MarketBar
                prefs={prefs}
                filter={filter}
                update={update}
                setP={(period) => change({ period })}
                market={market}
                show={show}
              />
            )}
            <button className="compact-status" onClick={openSources}>
              {quotes.status}
            </button>
            <main id="market" tabIndex={-1}>
              {!rows.length ? (
                <div className="empty">
                  <Star size={32} />
                  <h2>
                    {filter.scope === 'star' && !stars.length
                      ? tr('还没有自选资产', 'Your watchlist is empty')
                      : filter.scope === 'holdings'
                        ? tr('暂无可显示的持仓', 'No holdings to display')
                        : tr('当前筛选下没有资产', 'No matching assets')}
                  </h2>
                  <p>
                    {filter.scope === 'star'
                      ? tr(
                          '点击气泡或搜索资产，用星标加入自选。',
                          'Open a bubble or search for an asset, then select the star.',
                        )
                      : tr('可以切换市场或重置筛选。', 'Switch markets or reset the filters.')}
                  </p>
                  <div className="inline">
                    <Button
                      label={tr('查看全部市场', 'View all markets')}
                      onClick={() => {
                        update(baseFilter)
                        route(null)
                      }}
                    />
                    <Button
                      label={
                        filter.scope === 'holdings'
                          ? tr('管理持仓', 'Manage holdings')
                          : tr('搜索资产', 'Search assets')
                      }
                      onClick={() => show(filter.scope === 'holdings' ? 'holdings' : 'search')}
                    />
                  </div>
                </div>
              ) : (
                <div className={'workspace ' + tab}>
                  {isField && (
                    <div className={paused ? 'canvas paused' : 'canvas'}>
                      {!immersive && (
                        <div className="chart-top">
                          {prefs.radar && (
                            <Radar
                              scope={filter.scope}
                              rows={rows}
                              p={p}
                              open={open}
                              more={() => show('radar')}
                            />
                          )}
                          <div className="edges" aria-label={tr('气泡边数', 'Bubble shapes')}>
                            {edges.map((k, i) => (
                              <button
                                key={k}
                                onClick={() => change({ shape: k })}
                                aria-label={shapes[k]}
                                title={shapes[k]}
                                aria-pressed={k === prefs.shape}
                              >
                                {['∞', '999', '99', '9', '8', '7', '6', '5', '4', '3'][i]}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      {prefs.ticker && !immersive && !section && (
                        <Ticker online={!simulated} rows={rows} period={p} messages={messages} open={open} />
                      )}
                      <div className="scene" ref={scene}>
                        <Bubbles
                          {...actions}
                          rows={shown}
                          layout={prefs.layout}
                          size={prefs.size}
                          shape={prefs.shape}
                          labels={prefs.labels}
                          colorBy={prefs.color}
                          paused={paused || !!section}
                          toggleStar={toggle}
                          sound={prefs.sound && !section}
                          soundTheme={prefs.soundTheme}
                          elasticity={prefs.elasticity}
                          ranks={ranks}
                          zoom={zoom}
                          burstKey={burst}
                          shuffleKey={shuffle}
                          magnet={prefs.magnet}
                          onBurst={(id) => {
                            unlock('burst')
                            report(id)
                            notify(
                              (demoBurst.current
                                ? tr('爆破演示 · ', 'Burst demo · ')
                                : tr('跌幅穿越 −10% · ', 'Crossed −10% · ')) +
                                id +
                                tr('　查看详情', ' · View details'),
                            )
                            demoBurst.current = false
                          }}
                        />
                        {immersive && (
                          <div className="zen-exit">
                            <Action label={tr('退出沉浸', 'Exit focus mode')} icon={<Minimize />} run={zen} />
                          </div>
                        )}
                      </div>
                      {playback != null && (
                        <div className="replay">
                          <Action
                            label={playing ? tr('暂停回放', 'Pause replay') : tr('继续回放', 'Resume replay')}
                            icon={playing ? <Pause /> : <Play />}
                            run={() => {
                              if (playback >= 100) seek(0)
                              play(!playing)
                            }}
                          />
                          <span>
                            {p} {tr('回放', 'replay')} · {playback}%
                          </span>
                          <input
                            aria-label={tr('回放进度', 'Replay progress')}
                            type="range"
                            min="0"
                            max="100"
                            value={playback}
                            onChange={(e) => {
                              play(false)
                              seek(+e.target.value)
                            }}
                          />
                          <small>
                            {tr('有历史记录', 'With history')} {shown.length}/{replayBase.length} ·{' '}
                            {tr('详情为当前报价', 'Details show current quotes')}
                          </small>
                          <Action label={tr('结束回放', 'End replay')} run={stopReplay} icon={<X />} />
                        </div>
                      )}
                      {!immersive && (
                        <div className="dock">
                          <div className="inline group mapping">
                            <Picker
                              label={tr('气泡布局', 'Bubble layout')}
                              icon={<LayoutIcon />}
                              value={prefs.layout}
                              options={layouts}
                              onChange={(layout) => change({ layout })}
                            />
                            <div className="opt-size">
                              <Picker
                                label={tr('气泡大小', 'Bubble size')}
                                icon={<Layers3 />}
                                value={prefs.size}
                                options={sizes}
                                onChange={(size) => change({ size })}
                              />
                            </div>
                            <div className="opt-color">
                              <Picker
                                label={tr('气泡颜色', 'Bubble color')}
                                icon={<Palette />}
                                value={prefs.color}
                                options={colors}
                                onChange={(color) => change({ color })}
                              />
                            </div>
                            <div className="opt-label">
                              <Picker
                                label={tr('气泡标签', 'Bubble label')}
                                icon={<Tag />}
                                value={prefs.labels}
                                options={labels}
                                onChange={(labels) => change({ labels })}
                              />
                            </div>
                          </div>
                          {pages > 1 && (
                            <div
                              className="pager"
                              aria-label={tr(
                                '当前页显示 ' + visible.length + ' 个标的',
                                visible.length + ' assets on this page',
                              )}
                            >
                              <Action
                                label={tr('上一页', 'Previous page')}
                                icon={<ChevronLeft />}
                                disabled={!index}
                                run={() => setPage(index - 1)}
                              />
                              <span>
                                {index + 1} / {pages}
                              </span>
                              <Action
                                label={tr('下一页', 'Next page')}
                                icon={<ChevronRight />}
                                disabled={index === pages - 1}
                                run={() => setPage(index + 1)}
                              />
                            </div>
                          )}
                          <div className="inline group instruments">
                            {controls.map(([label, Icon, run, active], i) => (
                              <div key={label} className={'instrument inst-' + i}>
                                <Action label={label} icon={<Icon />} run={run} active={active} />
                              </div>
                            ))}
                            <Action
                              label={tr('画布工具', 'Chart tools')}
                              icon={<Ellipsis />}
                              run={() => show('chart')}
                            />
                            <Action
                              label={
                                paused ? tr('播放动画', 'Play animation') : tr('暂停动画', 'Pause animation')
                              }
                              icon={paused ? <Play /> : <Pause />}
                              run={animate}
                            />
                            <Action label={tr('沉浸模式', 'Focus mode')} icon={<Maximize />} run={zen} />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {tab === 'heat' && <Heatmap {...actions} />}
                  {(tab === 'rank' || tab === 'both') && (
                    <div className="rank-area">
                      <Ranking {...actions} compact={tab === 'both'} />
                    </div>
                  )}
                </div>
              )}
            </main>
            {!immersive && (
              <Status rows={rows} p={p} quotes={quotes} source={openSources} summary={prefs.summary} />
            )}
            {mobile && !immersive && <ViewTabs tab={tab} go={go} />}
          </div>
        </div>
        {(book.notice || toast) && (
          <div className="notice" role="status">
            <button
              onClick={() => {
                if (book.notice) {
                  book.dismiss()
                  show('alerts')
                } else if (burstId) open(burstId)
                notify('')
                report('')
              }}
            >
              {book.notice || toast}
            </button>
            <Action
              label={tr('关闭通知', 'Dismiss notification')}
              icon={<X />}
              run={() => {
                book.dismiss()
                notify('')
                report('')
              }}
            />
          </div>
        )}
        {panel && (
          <Modal
            key={panel}
            title={title}
            close={close}
            width={panel === 'scenario' ? 1140 : panel === 'detail' ? 1000 : undefined}
            wide={!['filter', 'search', 'guide', 'chart', 'radar', 'views', 'tools'].includes(panel)}
          >
            {panel === 'tools' && (
              <div className="tool-grid">
                {tools.map((k) => {
                  const [name, Icon] = analyses[k]
                  return (
                    <button key={k} onClick={() => show(k)}>
                      <Icon />
                      {name}
                      <ChevronRight />
                    </button>
                  )
                })}
              </div>
            )}
            {panel === 'search' && <Search assets={assets} period={p} open={open} />}
            {panel === 'detail' &&
              (quotes.loading && simulated ? (
                <p role="status">{tr('正在获取公开报价…', 'Loading public quotes…')}</p>
              ) : current ? (
                <Details
                  key={current.id}
                  a={current}
                  assets={assets}
                  period={p}
                  star={stars.includes(focus)}
                  toggle={() => toggle(focus)}
                  open={open}
                  compare={(battle) => compare(focus, battle)}
                  messages={messages}
                  save={(m) => {
                    save(m)
                    if (m.length > messages.length) {
                      change({ ticker: true })
                      unlock('comment')
                    }
                  }}
                  simulated={simulated}
                  hide={(id) => {
                    change({ hidden: Array.from(new Set([...prefs.hidden, id])) })
                    close()
                    notify(tr('已屏蔽 ' + id + '，可在设置中恢复', id + ' hidden. Restore it in Settings.'))
                  }}
                />
              ) : (
                <p>{tr('此标的暂时没有可用报价。', 'No quote is available for this asset.')}</p>
              ))}
            {(panel === 'compare' || panel === 'battle') && (
              <Compare
                assets={assets}
                initial={
                  focus
                    ? [focus, focus === 'BTC' ? 'NVDA' : 'BTC']
                    : panel === 'battle'
                      ? ['BTC', 'NVDA']
                      : ['NVDA', 'AAPL', 'BTC']
                }
                battle={panel === 'battle'}
                period={p}
                simulated={simulated}
              />
            )}
            {(panel === 'sentiment' || panel === 'brief') && (
              <Insights mode={panel} assets={assets} simulated={simulated} open={open} />
            )}
            {panel === 'scenario' && (
              <Scenario
                assets={assets}
                stars={stars}
                simulated={simulated}
                holdings={book.holdings}
                open={open}
              />
            )}
            {(panel === 'holdings' || panel === 'alerts') && (
              <Portfolio
                mode={panel}
                assets={assets}
                book={book}
                simulated={simulated}
                open={open}
                onViewHoldings={() => {
                  changeMarket('holdings')
                  go('bubble')
                }}
              />
            )}
            {panel === 'views' && <ViewEditor views={views} save={setViews} current={view} apply={apply} />}
            {(panel === 'guide' || panel === 'awards') && (
              <Guide awards={panel === 'awards'} records={records} onSettings={() => route('keys')} />
            )}
            {panel === 'radar' && (
              <Radar scope={filter.scope} rows={rows} p={p} open={open} more={close} expanded />
            )}
            {panel === 'filter' && (
              <FilterPanel
                current={filter}
                available={market}
                apply={(value) => {
                  update(value)
                  close()
                }}
              />
            )}
            {panel === 'chart' && (
              <div className="settings">
                <div className="options">
                  <label>
                    {tr('大小', 'Size')}
                    <Option
                      name={tr('大小', 'Size')}
                      options={sizes}
                      value={prefs.size}
                      set={(size) => change({ size })}
                    />
                  </label>
                  <label>
                    {tr('颜色', 'Color')}
                    <Option
                      name={tr('颜色', 'Color')}
                      options={colors}
                      value={prefs.color}
                      set={(color) => change({ color })}
                    />
                  </label>
                  <label>
                    {tr('标签', 'Label')}
                    <Option
                      name={tr('标签', 'Label')}
                      options={labels}
                      value={prefs.labels}
                      set={(labels) => change({ labels })}
                    />
                  </label>
                  <label>
                    {tr('形状', 'Shape')}
                    <Option
                      name={tr('形状', 'Shape')}
                      options={shapes}
                      value={prefs.shape}
                      set={(shape) => change({ shape })}
                    />
                  </label>
                </div>
                <div className="tool-grid">
                  {controls.map(([label, Icon, run, active]) => (
                    <button
                      key={label}
                      aria-pressed={active}
                      onClick={() => {
                        run()
                        close()
                      }}
                    >
                      <Icon />
                      {label}
                      {label === tr('重置视角', 'Reset zoom') ? ' ' + Math.round(zoom * 100) + '%' : ''}
                    </button>
                  ))}
                </div>
                <Button label={tr('更多气泡设置', 'More bubble settings')} onClick={() => route('chart')} />
              </div>
            )}
          </Modal>
        )}
      </div>
    </Theme>
  )
}
document.documentElement.lang = locale
document.title = tr('Asset Bubble · 全球资产气泡图', 'Asset Bubble · Global market map')
createRoot(document.getElementById('root')!).render(
  <InternationalizationProvider locale={en ? 'en' : 'zh-CN'} messages={{ 'zh-CN': zhCN, en: english }}>
    {!demoBuild && location.pathname === '/widget' ? <Widget /> : <App />}
  </InternationalizationProvider>,
)
