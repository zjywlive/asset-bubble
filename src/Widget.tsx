import { tr, language } from './lang.ts'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Theme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'
import { Button } from '@astryxdesign/core/Button'
import { Copy, ExternalLink, Play, Pause } from 'lucide-react'
import { Bubbles } from './Bubbles.tsx'
import { inMarket, markets } from './data.ts'
import { cleanPrefs, pageLimit, type Prefs } from './preferences.ts'
import { useQuotes } from './quotes.ts'
import './widget.css'

function publicMarket(scope: string) {
  return scope !== 'star' && Object.hasOwn(markets, scope) ? scope : 'all'
}

export function WidgetLink({ scope, prefs }: { scope: string; prefs: Prefs }) {
  const { period, layout, shape, theme, palette } = prefs
  const market = publicMarket(scope)
  const params = new URLSearchParams({ market, period, layout, shape, theme, palette, lang: language })
  if (prefs.offline) params.set('demo', '1')
  const url = new URL('/widget?' + params, location.origin).href
  const snippet = `<iframe title="Asset Bubble · ${markets[market]}" src="${url.replaceAll('&', '&amp;')}" width="100%" height="420" style="border:0" loading="lazy"></iframe>`
  const code = useRef<HTMLTextAreaElement>(null)
  const [message, setMessage] = useState('')
  useEffect(() => setMessage(''), [snippet])
  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet)
      setMessage(tr('嵌入代码已复制', 'Embed code copied'))
    } catch {
      code.current?.select()
      setMessage(tr('请手动复制已选中的代码', 'Copy the selected code manually.'))
    }
  }
  return (
    <div className="widget-link">
      <p>
        {tr(
          '仅限本机 localhost 或 127.0.0.1 页面嵌入。随画布大小显示部分标的，不读取个人数据。',
          'Embed this widget on a page served from localhost or 127.0.0.1. It shows as many assets as fit on the chart and does not read personal data.',
        )}
      </p>
      {scope !== market && (
        <p>
          {tr(
            '自选和持仓为私人视图，小组件改用全部市场。',
            'Your watchlist and holdings are private. The widget will show all markets instead.',
          )}
        </p>
      )}
      <textarea
        ref={code}
        aria-label={tr('小组件嵌入代码', 'Widget embed code')}
        readOnly
        spellCheck={false}
        rows={4}
        value={snippet}
      />
      <div>
        <Button label={tr('复制嵌入代码', 'Copy embed code')} icon={<Copy size={16} />} onClick={copy} />
        <a href={url} target="_blank" rel="noreferrer">
          {tr('预览小组件', 'Preview widget')} <ExternalLink size={15} />
        </a>
        <span role="status">{message}</span>
      </div>
    </div>
  )
}

function widgetOptions() {
  const params = new URLSearchParams(location.search)
  const prefs = cleanPrefs({
    period: params.get('period'),
    layout: params.get('layout'),
    shape: params.get('shape'),
    theme: params.get('theme'),
    palette: params.get('palette'),
    offline: params.get('demo') === '1',
    stream: false,
  })
  return { market: publicMarket(params.get('market') ?? ''), prefs }
}

export function Widget() {
  const [{ market, prefs }] = useState(widgetOptions)
  const { assets, status, simulated, failure } = useQuotes(prefs)
  const [paused, pause] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [light, setLight] = useState(() => matchMedia('(prefers-color-scheme: light)').matches)
  const theme = prefs.theme === 'auto' ? (light ? 'light' : 'dark') : prefs.theme
  const field = useRef<HTMLDivElement>(null)
  const [limit, setLimit] = useState(1)
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.dataset.palette = prefs.palette
  }, [theme, prefs.palette])
  useEffect(() => {
    const color = matchMedia('(prefers-color-scheme: light)')
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const syncColor = () => setLight(color.matches)
    const syncMotion = () => pause(motion.matches)
    color.addEventListener('change', syncColor)
    motion.addEventListener('change', syncMotion)
    const observer = new ResizeObserver(
      ([
        {
          contentRect: { width, height },
        },
      ]) => setLimit(pageLimit(width * height, 0, 1)),
    )
    observer.observe(field.current!)
    return () => {
      observer.disconnect()
      color.removeEventListener('change', syncColor)
      motion.removeEventListener('change', syncMotion)
    }
  }, [])
  const sorted = useMemo(
    () =>
      assets
        .filter((a) => inMarket(a, market, []))
        .sort((a, b) => (b.cap ?? b.size * 1e9) - (a.cap ?? a.size * 1e9)),
    [assets, market],
  )
  const rows = useMemo(() => sorted.slice(0, limit), [sorted, limit])
  function open(asset: string) {
    window.open(
      '/?' + new URLSearchParams({ market, asset, lang: language }),
      '_blank',
      'noopener,noreferrer',
    )
  }
  return (
    <Theme theme={neutralTheme} mode={theme}>
      <main className="market-widget" aria-label={tr('只读市场气泡图', 'Read-only market bubbles')}>
        <header>
          <img src="/asset.svg" alt="" width="22" height="22" />
          <b>
            {markets[market]} · {prefs.period}
          </b>
          <span className="widget-count">
            {rows.length} / {sorted.length}
          </span>
          <span role="status" className={simulated || failure ? 'widget-warning' : ''}>
            {status}
          </span>
          <Button
            isIconOnly
            label={paused ? tr('播放动画', 'Play animation') : tr('暂停动画', 'Pause animation')}
            icon={paused ? <Play /> : <Pause />}
            variant="ghost"
            onClick={() => pause(!paused)}
          />
        </header>
        <div className="widget-field" ref={field}>
          {rows.length ? (
            <Bubbles
              rows={rows}
              period={prefs.period}
              layout={prefs.layout}
              shape={prefs.shape}
              size={prefs.size}
              labels={prefs.labels}
              paused={paused}
              stars={[]}
              highlight={null}
              hover={() => {}}
              open={open}
            />
          ) : (
            <p>{tr('当前市场暂无报价', 'No quotes available for this market.')}</p>
          )}
        </div>
      </main>
    </Theme>
  )
}
