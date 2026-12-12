import { en, locale, tr, switchLanguage } from './lang.ts'
import { demoBuild, portable } from './runtime.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Switch } from '@astryxdesign/core/Switch'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Slider } from '@astryxdesign/core/Slider'
import {
  ArrowLeft,
  Palette,
  Bubbles,
  Database,
  HardDrive,
  Keyboard,
  Search,
  Check,
  RotateCcw,
  Download,
  Upload,
  RefreshCw,
  Sun,
  Moon,
  Monitor,
  ChevronRight,
  Link,
} from 'lucide-react'
import {
  defaults,
  units,
  shapes,
  colors,
  labels,
  parseBackup,
  tools,
  edges,
  type Prefs,
  type Preset,
} from './preferences.ts'
import { layouts, sizes } from './physics.ts'
import { catalogSize, intervals, day } from './data.ts'
import { analyses, tabs, type Section } from './Navigation.tsx'
import { Action, Modal } from './common.tsx'
import type { Quotes } from './quotes.ts'
import { WidgetLink } from './Widget.tsx'
import './settings.css'
type Change = (patch: Partial<Prefs>) => void
const periodOptions = Object.fromEntries(intervals.map((v) => [v, v])) as Record<
  (typeof intervals)[number],
  string
>
const sections = {
  display: [tr('外观与导航', 'Appearance'), Palette],
  chart: [tr('气泡与交互', 'Bubbles'), Bubbles],
  feeds: [tr('行情与刷新', 'Market data'), Database],
  local: [tr('数据与分享', 'Data & sharing'), HardDrive],
  keys: [tr('快捷键', 'Shortcuts'), Keyboard],
} as const
export function Option<K extends string>({
  name,
  options,
  value,
  set,
}: {
  name: string
  options: Record<K, string>
  value: K
  set: (k: K) => void
}) {
  return (
    <select className="option" aria-label={name} value={value} onChange={(e) => set(e.target.value as K)}>
      {Object.entries<string>(options).map(([key, label]) => (
        <option key={key} value={key}>
          {label}
        </option>
      ))}
    </select>
  )
}
export function ViewEditor({
  views,
  save,
  apply,
  current,
}: {
  views: Preset[]
  save: (v: Preset[]) => void
  apply: (v: Preset) => void
  current: Preset
}) {
  const [selected, set] = useState(-1),
    [value, edit] = useState(current),
    [removed, undo] = useState<Preset[] | null>(null)
  const error = views.some((v, i) => i !== selected && v.name === value.name.trim())
  function choose(i: number) {
    set(i)
    edit(i === -1 ? current : views[i])
  }
  return (
    <div className="view-editor">
      <div className="view-list">
        {views.map((v, i) => (
          <div key={i} className="spread">
            <button onClick={() => apply(v)}>
              <b>{v.name}</b>
              <small>
                {tabs[v.tab][0]} · {v.period} · {layouts[v.layout]}
              </small>
            </button>
            <Button variant="ghost" label={tr('编辑', 'Edit')} onClick={() => choose(i)} />
            <Button
              variant="ghost"
              label={tr('删除', 'Delete')}
              onClick={() => {
                undo(views)
                save(views.filter((_, j) => j !== i))
                choose(-1)
              }}
            />
          </div>
        ))}
      </div>
      {removed && (
        <div className="spread" role="status">
          {tr('已移除视图', 'View removed')}
          <Button
            label={tr('撤销', 'Undo')}
            onClick={() => {
              save(removed)
              undo(null)
              choose(-1)
            }}
          />
        </div>
      )}
      <h3>{selected < 0 ? tr('保存当前视图', 'Save current view') : tr('编辑视图', 'Edit view')}</h3>
      <TextInput
        label={tr('视图名称', 'View name')}
        placeholder={tr('例如，半导体周度表现…', 'e.g. Semiconductors this week…')}
        width="100%"
        htmlName="preset"
        autoComplete="off"
        value={value.name}
        onChange={(s) => edit({ ...value, name: s.slice(0, 32) })}
      />
      {error && (
        <small role="alert">{tr('已有同名视图，换一个名称。', 'This name is taken. Choose another.')}</small>
      )}
      <div className="set-edit-grid">
        <label>
          {tr('统计周期', 'Time frame')}
          <Option
            name={tr('统计周期', 'Time frame')}
            value={value.period}
            options={periodOptions}
            set={(period) => edit({ ...value, period })}
          />
        </label>
        <label>
          {tr('布局', 'Layout')}
          <Option
            name={tr('布局', 'Layout')}
            value={value.layout}
            options={layouts}
            set={(layout) => edit({ ...value, layout })}
          />
        </label>
        <label>
          {tr('大小', 'Size')}
          <Option
            name={tr('大小', 'Size')}
            value={value.size}
            options={sizes}
            set={(size) => edit({ ...value, size })}
          />
        </label>
        <label>
          {tr('颜色', 'Color')}
          <Option
            name={tr('颜色', 'Color')}
            value={value.color}
            options={colors}
            set={(color) => edit({ ...value, color })}
          />
        </label>
        <label>
          {tr('标签', 'Label')}
          <Option
            name={tr('标签', 'Label')}
            value={value.labels}
            options={labels}
            set={(labels) => edit({ ...value, labels })}
          />
        </label>
        <label>
          {tr('形状', 'Shape')}
          <Option
            name={tr('形状', 'Shape')}
            value={value.shape}
            options={shapes}
            set={(shape) => edit({ ...value, shape })}
          />
        </label>
      </div>
      <div className="spread">
        <small>{tr('同时保存市场和筛选条件', 'Includes the current market and filters.')}</small>
        {selected >= 0 && (
          <Button variant="ghost" label={tr('取消编辑', 'Cancel edit')} onClick={() => choose(-1)} />
        )}
        <Button
          label={tr('保存并应用', 'Save and apply')}
          variant="primary"
          isDisabled={error || !value.name.trim() || (selected < 0 && views.length >= 40)}
          onClick={() => {
            const next = { ...value, name: value.name.trim() }
            save(selected < 0 ? [...views, next] : views.map((v, i) => (i === selected ? next : v)))
            apply(next)
          }}
        />
      </div>
    </div>
  )
}
export const shortcuts = [
  ['⌘ / Ctrl + K', tr('搜索全部资产', 'Search all assets')],
  ['/', tr('快速搜索', 'Quick search')],
  ['⌘ / Ctrl + ,', tr('打开设置', 'Open settings')],
  ['⌘ / Ctrl + B', tr('收起或展开侧栏', 'Toggle the sidebar')],
  ['1 – 4', tr('切换气泡、热力、排行、分屏', 'Switch between Bubbles, Heatmap, Rankings and Split')],
  ['Space', tr('暂停或继续动画', 'Pause or resume motion')],
  ['[  /  ]', tr('减少或增加气泡边数', 'Decrease or increase the number of sides')],
  ['− / + / 0', tr('缩小、放大或重置视角', 'Zoom out, zoom in or reset')],
  ['F', tr('查看市场情绪', 'Open Fear & Greed')],
  ['Z', tr('切换沉浸模式', 'Toggle focus mode')],
  ['?', tr('打开使用指南', 'Open the guide')],
  ['Esc', tr('关闭浮层或返回看板', 'Close a dialog or return to the dashboard')],
]
export function Keys() {
  return (
    <div className="shortcuts">
      {shortcuts.map(([key, title]) => (
        <div className="spread" key={key}>
          {title}
          <kbd>{key}</kbd>
        </div>
      ))}
    </div>
  )
}
type SettingsProps = {
  scope: string
  prefs: Prefs
  change: Change
  section: Section
  route: (s: Section | null) => void
  quotes: Quotes
  stored: boolean
  count: number
  stars: string[]
  views: Preset[]
  restore: (v: ReturnType<typeof parseBackup>) => void
  share: string
}
export function Settings({
  scope,
  prefs,
  change,
  section,
  route,
  quotes,
  stored,
  count,
  stars,
  views,
  restore,
  share,
}: SettingsProps) {
  const [query, setQuery] = useState(''),
    [only, setOnly] = useState(false)
  const [last, undo] = useState<ReturnType<typeof parseBackup> | null>(null),
    [pending, setPending] = useState<ReturnType<typeof parseBackup> | null>(null)
  const [info, setInfo] = useState(''),
    upload = useRef<HTMLInputElement>(null),
    scroll = useRef<HTMLDivElement>(null)
  const backup = { preferences: prefs, stars, views }
  const q = query.trim().toLowerCase()
  const changed = (key: keyof Prefs) => JSON.stringify(prefs[key]) !== JSON.stringify(defaults[key])
  const set = (patch: Partial<Prefs>) => {
    change(patch)
    undo(null)
    setInfo('')
  }
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
  }, [section, q, only, info])
  const rows: {
    group: Section
    key?: keyof Prefs
    label: string
    help: string
    value: ReactNode
    tags: string
    wide: boolean
  }[] = []
  function row(
    group: Section,
    key: keyof Prefs | undefined,
    label: string,
    help: string,
    value: ReactNode,
    tags = '',
    wide = false,
  ) {
    rows.push({ group, key, label, help, value, tags, wide })
  }
  function check(group: Section, key: keyof Prefs, label: string, help: string, tags = '') {
    row(
      group,
      key,
      label,
      help,
      <Switch label={label} isLabelHidden value={!!prefs[key]} onChange={(v) => set({ [key]: v })} />,
      tags,
    )
  }
  function pick(
    group: Section,
    key: keyof Prefs,
    label: string,
    help: string,
    options: Record<string, string>,
    tags = '',
  ) {
    row(
      group,
      key,
      label,
      help,
      <Option
        name={label}
        options={options}
        value={String(prefs[key])}
        set={(v) => set({ [key]: typeof prefs[key] === 'number' ? Number(v) : v })}
      />,
      [...Object.values(options), tags].join(' '),
    )
  }
  row(
    'display',
    undefined,
    tr('界面语言', 'Language'),
    demoBuild
      ? tr(
          '切换语言会重新加载演示并清除临时记录。',
          'Switching languages reloads the demo and clears temporary entries.',
        )
      : tr('切换语言后自动重新加载看板。', 'Switching languages reloads the dashboard.'),
    <div className="theme-choices" role="group" aria-label={tr('界面语言', 'Language')}>
      <button
        type="button"
        lang="zh-CN"
        aria-pressed={!en}
        onClick={() => {
          if (en) switchLanguage()
        }}
      >
        简体中文
      </button>
      <button
        type="button"
        lang="en"
        aria-pressed={en}
        onClick={() => {
          if (!en) switchLanguage()
        }}
      >
        English
      </button>
    </div>,
    'language English Chinese 中文 语言 简体中文',
  )
  row(
    'display',
    'theme',
    tr('界面主题', 'Theme'),
    tr('选择适合当前环境的明暗模式。', 'Choose a theme or follow your device settings.'),
    <div className="theme-choices">
      {(
        [
          ['dark', tr('深色', 'Dark'), Moon],
          ['light', tr('浅色', 'Light'), Sun],
          ['auto', tr('跟随系统', 'System'), Monitor],
        ] as const
      ).map(([k, name, Icon]) => (
        <button key={k} aria-pressed={prefs.theme === k} onClick={() => set({ theme: k })}>
          <Icon size={17} />
          {name}
        </button>
      ))}
    </div>,
    tr('明亮 黑色 白色 深色 浅色 跟随系统', 'dark light system brightness black white'),
  )
  row(
    'display',
    'palette',
    tr('涨跌配色', 'Gain and loss colors'),
    tr(
      '气泡和涨跌数值同时切换，正负号始终保留。',
      'Colors apply to bubbles and values. Plus and minus signs stay visible.',
    ),
    <div className="color-choices">
      {(
        [
          ['global', tr('绿涨红跌', 'Green / red')],
          ['cn', tr('红涨绿跌', 'Red / green')],
          ['accessible', tr('蓝涨橙跌', 'Blue / orange')],
        ] as const
      ).map(([k, title]) => (
        <button
          key={k}
          data-palette={k}
          aria-pressed={prefs.palette === k}
          onClick={() => set({ palette: k })}
        >
          <span>
            <b className="gain">+2.8%</b>
            <b className="loss">−1.5%</b>
          </span>
          {title}
        </button>
      ))}
    </div>,
    tr('红绿 色盲 无障碍', 'green red blue orange color blind colorblind accessible contrast'),
    true,
  )
  pick(
    'display',
    'reference',
    tr('美元报价参考币种', 'Reference currency'),
    tr(
      '选择美元以外的币种后，悬停卡、详情和榜单会按可用汇率附加折算价。持仓和预警沿用原报价。',
      'Show a second currency alongside USD prices in tooltips, details and rankings when a rate is available. Holdings and alerts keep their original currency.',
    ),
    units,
    tr('计价 汇率', 'fx exchange rate'),
  )
  check(
    'display',
    'summary',
    tr('顶部行情摘要', 'Market summary'),
    tr(
      '显示全球加密市场数据与市场情绪。',
      'Show global crypto figures and market sentiment above the chart.',
    ),
  )
  check(
    'display',
    'showSectors',
    tr('赛道涨跌栏', 'Sector performance'),
    tr(
      '在市场下方显示各赛道的等权涨跌。',
      'Show the equally weighted change for each sector below the markets.',
    ),
  )
  check(
    'display',
    'radar',
    tr('异动雷达', 'Market movers'),
    tr('展示当前市场变化幅度最大的标的。', 'Highlight the largest moves in the selected market.'),
  )
  check(
    'display',
    'collapsed',
    tr('收起桌面侧栏', 'Collapse desktop sidebar'),
    tr('保留图标，为行情区域留出更多空间。', 'Show only icons to leave more room for charts.'),
  )
  row(
    'display',
    'hiddenTools',
    tr('侧栏工具', 'Sidebar tools'),
    tr('取消勾选的工具仍可从「全部分析工具」打开。', 'Unchecked tools are still available under All tools.'),
    <div className="custom-tools">
      {tools.map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            name={k}
            checked={!prefs.hiddenTools.includes(k)}
            onChange={(e) =>
              set({
                hiddenTools: e.target.checked
                  ? prefs.hiddenTools.filter((s) => s !== k)
                  : [...prefs.hiddenTools, k],
              })
            }
          />
          {analyses[k][0]}
        </label>
      ))}
    </div>,
    tr(
      '对比 推演 早报 快讯 日历 财报 PK 情绪',
      'compare scenarios daily brief news calendar earnings head-to-head fear greed sentiment',
    ),
    true,
  )
  pick(
    'chart',
    'period',
    tr('统计周期', 'Time frame'),
    tr('与主看板的时间选择同步。', 'Matches the time frame on the dashboard.'),
    periodOptions,
  )
  pick(
    'chart',
    'layout',
    tr('布局方式', 'Layout'),
    tr('布局改变时保留当前市场。', 'Changing the layout keeps the current market.'),
    layouts,
  )
  pick(
    'chart',
    'size',
    tr('大小依据', 'Size by'),
    tr(
      '规模优先用市值，缺失时用目录权重。',
      'Market size uses market cap when available and a preset weight otherwise.',
    ),
    sizes,
  )
  pick(
    'chart',
    'color',
    tr('颜色依据', 'Color by'),
    tr('无对应数据时显示中性灰。', 'Gray indicates missing data.'),
    colors,
  )
  pick(
    'chart',
    'labels',
    tr('气泡标签', 'Bubble labels'),
    tr('小气泡自动省略次要文字。', 'Smaller bubbles hide secondary text.'),
    labels,
  )
  pick(
    'chart',
    'shape',
    tr('几何形状', 'Bubble shape'),
    tr('按 [ 或 ] 可逐级切换。', 'Press [ or ] to cycle through shapes.'),
    Object.fromEntries(edges.map((k) => [k, shapes[k]])),
  )
  pick(
    'chart',
    'limit',
    tr('每页气泡上限', 'Bubbles per page'),
    tr(
      `受画布和缩放限制，当前最多 ${count} 个。`,
      `With the current chart size and zoom, up to ${count} bubbles fit.`,
    ),
    {
      '0': tr('适应屏幕', 'Fit to screen'),
      '20': '20',
      '40': '40',
      '60': '60',
      '90': '90',
      '100': '100',
      '150': tr('尽量多', 'Maximum'),
    },
    tr('卡顿 性能', 'lag performance'),
  )
  pick(
    'chart',
    'motion',
    tr('动态气泡', 'Bubble motion'),
    tr('独立于报价刷新，减少动态时可选择关闭。', 'Pause motion without stopping quote updates.'),
    { system: tr('跟随系统', 'System'), on: tr('始终播放', 'Always on'), off: tr('暂停', 'Paused') },
    tr('卡顿 动画 减弱运动', 'lag animation reduced motion accessibility'),
  )
  row(
    'chart',
    'elasticity',
    tr('流体弹性', 'Bounce'),
    tr('调节气泡碰撞后的弹性。', 'Adjust how strongly bubbles bounce after a collision.'),
    <Slider
      label={tr('流体弹性', 'Bounce')}
      isLabelHidden
      valueDisplay="text"
      formatValue={(v) => v + '%'}
      min={0}
      max={100}
      step={5}
      width={195}
      value={prefs.elasticity}
      onChange={(elasticity: number) => set({ elasticity })}
    />,
  )
  check(
    'chart',
    'magnet',
    tr('磁力光标', 'Magnetic cursor'),
    tr('让附近的气泡向指针聚拢。', 'Pull nearby bubbles toward the pointer.'),
  )
  check(
    'chart',
    'sound',
    tr('气泡音效', 'Bubble sounds'),
    tr('点击和爆破时播放音效。', 'Play a sound when you select or burst a bubble.'),
  )
  pick(
    'chart',
    'soundTheme',
    tr('音效风格', 'Sound theme'),
    tr('选择气泡声音的音色。', 'Choose how bubbles sound.'),
    {
      glass: tr('晶体', 'Crystal'),
      retro: tr('街机', 'Arcade'),
      zen: tr('颂钵', 'Singing bowl'),
    },
  )
  check(
    'chart',
    'ticker',
    tr('飘屏弹幕', 'Scrolling ticker'),
    demoBuild
      ? tr('展示本机留言和行情异动。', 'Show local comments and market moves on the chart.')
      : tr('展示本机留言、异动和财经快讯。', 'Show local comments, market moves and news on the chart.'),
  )
  const { status, simulated, stamp, snap, assets, loading, connected } = quotes
  const older = assets.filter((a) => Date.now() - Date.parse(a.at) > day).length
  row(
    'feeds',
    undefined,
    tr('行情状态', 'Quote status'),
    status +
      ' · ' +
      (snap
        ? snap.assets.length +
          ' / ' +
          catalogSize +
          tr(' 个报价，快照于 ', ' quotes as of ') +
          stamp.toLocaleString(locale)
        : tr('当前显示本地演示价格与曲线。', 'Prices and charts use simulated data.')),
    <Button
      label={tr('刷新行情', 'Refresh quotes')}
      isLoading={loading}
      onClick={quotes.refresh}
      icon={<RefreshCw size={16} />}
    />,
  )
  if (demoBuild) {
    row(
      'feeds',
      undefined,
      tr('静态演示', 'Static demo'),
      tr(
        '价格与曲线由浏览器生成。运行 Docker 版即可连接行情、快讯和本机模型。',
        'Your browser generates these prices and charts. Run the Docker version to connect market feeds, news and local AI.',
      ),
      <a href="https://github.com/zjywlive/asset-bubble#quick-start" target="_blank" rel="noreferrer">
        {tr('部署指南 ↗', 'Deployment guide ↗')}
      </a>,
    )
  } else {
    check(
      'feeds',
      'offline',
      tr('只用模拟行情', 'Simulated quotes only'),
      tr(
        '停止联网报价请求。两种模式的持仓和预警独立保存。',
        'Stop requesting market data. Each mode keeps its own holdings and alerts.',
      ),
      tr('离线 断网', 'offline demo disconnected'),
    )
    pick(
      'feeds',
      'refresh',
      tr('快照自动刷新', 'Auto-refresh'),
      tr(
        '前台运行时检查更新，服务端缓存约一分钟。',
        'Check for updates while this tab is visible. The server caches quotes for about a minute.',
      ),
      {
        0: tr('手动', 'Manual'),
        60: tr('每分钟', 'Every minute'),
        180: tr('每 3 分钟', 'Every 3 minutes'),
        300: tr('每 5 分钟', 'Every 5 minutes'),
        900: tr('每 15 分钟', 'Every 15 minutes'),
      },
    )
    check(
      'feeds',
      'stream',
      tr('加密现货实时推送', 'Live crypto prices'),
      tr(
        '通过 Coinbase WebSocket 订阅部分美元交易对。',
        'Stream selected USD pairs over Coinbase WebSocket. ',
      ) +
        (simulated
          ? tr('模拟模式不连接。', 'Off in simulation mode.')
          : snap?.external
            ? tr('自定义行情不连接。', 'Off with a custom feed.')
            : connected
              ? tr('已连接。', 'Connected.')
              : tr('当前使用快照。', 'Using snapshots.')),
      tr('ws 行情源', 'ws feed streaming ticker'),
    )
    row(
      'feeds',
      undefined,
      tr('数据源与覆盖范围', 'Sources and coverage'),
      simulated
        ? tr('连接成功后显示数据覆盖范围。', 'Coverage will appear once connected.')
        : tr(
            `${older} 个报价超过 24 小时，休市时保留上次成交。`,
            `Quotes older than 24 hours · ${older}. Closed markets show the last trade.`,
          ),
      <div className="source-lines">
        {[
          [
            'Yahoo Finance',
            tr('美股、期权、外汇、美债、原油', 'US stocks, options, FX, Treasuries and crude oil'),
          ],
          ['Nasdaq', tr('市值、成交量、除息和拆并股', 'Market caps, volume, dividends and splits')],
          ['Alpha Vantage', tr('美股预计财报日期', 'Expected US earnings dates')],
          ['TWSE', tr('台股股东大会与会址', 'Taiwan shareholder meetings and venues')],
          [
            tr('财经快讯', 'Market news'),
            tr(
              '香港电台、美联储、Nasdaq、CNBC 和 Cointelegraph',
              'RTHK, Federal Reserve, Nasdaq, CNBC and Cointelegraph',
            ),
          ],
          ['CoinGecko', tr('加密现货与全球市场', 'Crypto spot prices and global totals')],
          ['Binance', tr('USDT 永续合约', 'USDT perpetuals')],
          ['Coinbase', tr('贵金属与部分现货推送', 'Precious metals and selected spot feeds')],
          ['SEC', tr('美股详情的财年盈利与股本', 'Annual earnings and shares outstanding for US stocks')],
          [
            tr('自定义快照', 'Custom snapshot'),
            snap?.external
              ? tr('已启用，由部署环境提供', 'Enabled on the server')
              : tr('可在容器中配置 MARKET_FEED_URL', 'Set MARKET_FEED_URL in the container'),
          ],
        ].map(([name, desc]) => (
          <div key={name}>
            <b>{name}</b>
            <span>{desc}</span>
          </div>
        ))}
        {snap?.errors.map((e) => (
          <p key={e}>{e}</p>
        ))}
        <p>
          {tr(
            '美股 24H 通常相对前收盘。各市场交易时间和更新节奏不同。报价可能延迟，缺失项标为「—」，不以模拟数补齐。',
            'For US stocks, 24H usually compares the current price with the previous close. Trading hours and refresh rates vary. Quotes may be delayed. Missing values appear as “—” and are never filled with simulated data.',
          )}
        </p>
      </div>,
      tr('来源 Nasdaq BTC ETF Yahoo', 'sources Nasdaq BTC ETF Yahoo'),
      true,
    )
  }
  row(
    'local',
    'hidden',
    tr('已屏蔽资产', 'Hidden assets'),
    tr(
      '屏蔽仅影响看板，自选和持仓记录仍然保留。',
      'Hiding assets only affects the dashboard. Your watchlist and holdings stay intact.',
    ),
    <div className="hidden-assets">
      {prefs.hidden.length
        ? prefs.hidden.map((id) => (
            <button key={id} onClick={() => set({ hidden: prefs.hidden.filter((s) => s !== id) })}>
              {id} · {tr('恢复', 'Unhide')}
            </button>
          ))
        : tr('暂无屏蔽资产', 'No hidden assets.')}
    </div>,
    tr('隐藏 解除', 'unhide restore'),
    true,
  )
  row(
    'local',
    undefined,
    tr('配置备份', 'Settings backup'),
    tr(
      '包含显示偏好、自选、屏蔽和自定义视图。持仓、预警与留言不会导出或覆盖。',
      'Back up preferences, your watchlist, hidden assets and custom views. Holdings, alerts and comments are never exported or overwritten.',
    ),
    <div className="inline backup-actions">
      <Button
        label={tr('导出 JSON', 'Export JSON')}
        icon={<Download size={15} />}
        onClick={() => {
          const link = document.createElement('a')
          link.download = 'asset-bubble-config.json'
          link.href = URL.createObjectURL(
            new Blob([JSON.stringify({ format: 'asset-bubble/v2', ...backup }, null, 2)], {
              type: 'application/json',
            }),
          )
          link.click()
          setTimeout(() => URL.revokeObjectURL(link.href), 3000)
        }}
      />
      <input
        ref={upload}
        type="file"
        accept=".json"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          try {
            if (file.size > 400000) throw Error()
            setPending(parseBackup(await file.text()))
          } catch {
            undo(null)
            setInfo(
              tr(
                '文件内容无效，请选择本应用导出的 JSON 备份。',
                'Invalid file. Choose a JSON backup exported by Asset Bubble.',
              ),
            )
          }
        }}
      />
      <Button
        label={tr('导入', 'Import')}
        icon={<Upload size={15} />}
        onClick={() => upload.current?.click()}
      />
    </div>,
    tr('迁移 恢复 下载', 'migrate restore download upload import export JSON'),
  )
  if (!portable)
    row(
      'local',
      undefined,
      tr('看板链接', 'Dashboard link'),
      demoBuild
        ? tr('分享当前视图与市场，不含个人数据。', 'Share the current view and market without personal data.')
        : tr(
            '分享视图与市场，不含个人数据。链接仅在可访问本机服务的环境中有效。',
            'Share the view and market without personal data. Recipients need access to this local server.',
          ),
      <Button
        label={tr('复制链接', 'Copy link')}
        icon={<Link size={15} />}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(share)
            setInfo(tr('已复制看板链接', 'Dashboard link copied'))
          } catch {
            setInfo(share)
          }
        }}
      />,
    )
  if (!demoBuild)
    row(
      'local',
      undefined,
      tr('嵌入气泡图', 'Embed the chart'),
      tr(
        '带上当前市场、周期与外观，生成只读小组件。',
        'Create a read-only widget with the current market, time frame and appearance.',
      ),
      <WidgetLink scope={scope} prefs={prefs} />,
      tr('iframe 小组件', 'iframe widget embed code'),
      true,
    )
  row(
    'keys',
    undefined,
    tr('键盘操作', 'Keyboard shortcuts'),
    tr('输入文字时不会触发单键快捷键。', 'Single-key shortcuts are disabled while typing.'),
    <Keys />,
    tr('搜索 暂停 恢复 键盘', 'search pause resume keyboard'),
    true,
  )
  const hits = rows.filter(
    (r) =>
      (q || only || r.group === section) &&
      (!q || [r.label, r.help, r.tags, sections[r.group][0]].join(' ').toLowerCase().includes(q)) &&
      (!only || (!!r.key && changed(r.key))),
  )
  const reset = (keys: (keyof Prefs)[]) => {
    undo(backup)
    setInfo(tr('已恢复默认值', 'Defaults restored'))
    change(Object.fromEntries(keys.map((k) => [k, defaults[k]])))
  }
  return (
    <section className="preferences" aria-label={tr('设置', 'Settings')}>
      <div className="pref-title">
        <div className="inline">
          <Action label={tr('返回看板', 'Back to dashboard')} icon={<ArrowLeft />} run={() => route(null)} />
          <h1 tabIndex={-1}>{tr('设置', 'Settings')}</h1>
        </div>
        <span className="pref-saved" role="status">
          {demoBuild ? (
            tr('演示设置仅在本页生效', 'Demo resets on refresh')
          ) : stored ? (
            <>
              <Check size={15} />
              {tr('已保存到本机', 'Saved locally')}
            </>
          ) : (
            tr('当前浏览器无法保存，仅在本次生效', 'Storage unavailable. Changes last until refresh.')
          )}
        </span>
      </div>
      <div className="pref-grid">
        <div className="pref-index">
          <TextInput
            label={tr('搜索设置', 'Search settings')}
            htmlName="settings"
            isLabelHidden
            autoComplete="off"
            width="100%"
            value={query}
            onChange={setQuery}
            placeholder={tr('搜索设置…', 'Search settings…')}
            hasClear
            startIcon={<Search size={16} />}
          />
          <div className="pref-links">
            {(Object.keys(sections) as Section[]).map((k) => {
              const [name, Icon] = sections[k]
              return (
                <button
                  key={k}
                  aria-current={!q && !only && section === k ? 'page' : undefined}
                  onClick={() => {
                    setQuery('')
                    setOnly(false)
                    setInfo('')
                    undo(null)
                    route(k)
                  }}
                >
                  <Icon size={17} />
                  {name}
                </button>
              )
            })}
          </div>
          <button className="modified" aria-pressed={only} onClick={() => setOnly(!only)}>
            {tr('仅看已修改', 'Modified only')}{' '}
            <span>{(Object.keys(defaults) as (keyof Prefs)[]).filter(changed).length}</span>
          </button>
        </div>
        <div className="pref-scroll" ref={scroll}>
          {info && (
            <div role="status" className="pref-msg">
              {info}
              {last && (
                <Button
                  variant="ghost"
                  label={tr('撤销', 'Undo')}
                  onClick={() => {
                    restore(last)
                    setInfo('')
                    undo(null)
                  }}
                />
              )}
            </div>
          )}
          {q || only ? (
            <h2>
              {tr(`匹配 ${hits.length} 项`, `${hits.length} ${hits.length === 1 ? 'result' : 'results'}`)}
            </h2>
          ) : (
            <div className="spread">
              <h2>{sections[section][0]}</h2>
              {hits.some((r) => r.key && changed(r.key)) && (
                <Button
                  variant="ghost"
                  label={tr('恢复本组默认', 'Reset section')}
                  icon={<RotateCcw size={15} />}
                  onClick={() => reset(hits.flatMap((r) => (r.key ? [r.key] : [])))}
                />
              )}
            </div>
          )}
          {!hits.length && (
            <div className="pref-empty">
              <p>{tr('没有匹配的设置。', 'No matching settings.')}</p>
              <Button
                label={tr('清除筛选', 'Clear filters')}
                onClick={() => {
                  setQuery('')
                  setOnly(false)
                }}
              />
            </div>
          )}
          {hits.map((r) => (
            <div key={r.label} className={'pref-row' + (r.wide ? ' wide' : '')}>
              <div className="pref-copy">
                {(q || only) && (
                  <small>
                    {sections[r.group][0]}
                    <ChevronRight size={12} />
                  </small>
                )}
                <h3>
                  {r.label}
                  {r.key && changed(r.key) && (
                    <button
                      aria-label={tr('恢复默认 · ', 'Reset · ') + r.label}
                      title={tr('恢复默认', 'Reset')}
                      onClick={() => reset([r.key!])}
                    >
                      <RotateCcw size={14} />
                    </button>
                  )}
                </h3>
                <p>{r.help}</p>
              </div>
              {r.value}
            </div>
          ))}
        </div>
      </div>
      {pending && (
        <Modal title={tr('导入本机设置', 'Import settings')} close={() => setPending(null)}>
          <p>
            {tr(
              `即将替换显示偏好、${pending.stars.length} 项自选和 ${pending.views.length} 个自定义视图。确认后可撤销。`,
              `This will replace your preferences, watchlist (${pending.stars.length}) and custom views (${pending.views.length}). You can undo the import.`,
            )}
          </p>
          <div className="inline">
            <Button label={tr('取消', 'Cancel')} onClick={() => setPending(null)} />
            <Button
              label={tr('确认导入', 'Confirm import')}
              variant="primary"
              onClick={() => {
                undo(backup)
                restore(pending)
                setPending(null)
                setInfo(tr('已导入备份', 'Backup imported'))
              }}
            />
          </div>
        </Modal>
      )}
    </section>
  )
}
