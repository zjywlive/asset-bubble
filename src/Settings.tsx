import { demoBuild } from './runtime.ts'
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
  display: ['外观与导航', Palette],
  chart: ['气泡与交互', Bubbles],
  feeds: ['行情与刷新', Database],
  local: ['数据与分享', HardDrive],
  keys: ['快捷键', Keyboard],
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
            <Button variant="ghost" label="编辑" onClick={() => choose(i)} />
            <Button
              variant="ghost"
              label="删除"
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
          已移除视图
          <Button
            label="撤销"
            onClick={() => {
              save(removed)
              undo(null)
              choose(-1)
            }}
          />
        </div>
      )}
      <h3>{selected < 0 ? '保存当前视图' : '编辑视图'}</h3>
      <TextInput
        label="视图名称"
        placeholder="例如，半导体周度表现…"
        width="100%"
        htmlName="preset"
        autoComplete="off"
        value={value.name}
        onChange={(s) => edit({ ...value, name: s.slice(0, 32) })}
      />
      {error && <small role="alert">已有同名视图，换一个名称。</small>}
      <div className="set-edit-grid">
        <label>
          统计周期
          <Option
            name="统计周期"
            value={value.period}
            options={periodOptions}
            set={(period) => edit({ ...value, period })}
          />
        </label>
        <label>
          布局
          <Option
            name="布局"
            value={value.layout}
            options={layouts}
            set={(layout) => edit({ ...value, layout })}
          />
        </label>
        <label>
          大小
          <Option name="大小" value={value.size} options={sizes} set={(size) => edit({ ...value, size })} />
        </label>
        <label>
          颜色
          <Option
            name="颜色"
            value={value.color}
            options={colors}
            set={(color) => edit({ ...value, color })}
          />
        </label>
        <label>
          标签
          <Option
            name="标签"
            value={value.labels}
            options={labels}
            set={(labels) => edit({ ...value, labels })}
          />
        </label>
        <label>
          形状
          <Option
            name="形状"
            value={value.shape}
            options={shapes}
            set={(shape) => edit({ ...value, shape })}
          />
        </label>
      </div>
      <div className="spread">
        <small>同时保存市场和筛选条件</small>
        {selected >= 0 && <Button variant="ghost" label="取消编辑" onClick={() => choose(-1)} />}
        <Button
          label="保存并应用"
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
  ['⌘ / Ctrl + K', '搜索全部资产'],
  ['/', '快速搜索'],
  ['⌘ / Ctrl + ,', '打开设置'],
  ['⌘ / Ctrl + B', '收起或展开侧栏'],
  ['1 – 4', '切换气泡、热力、排行、分屏'],
  ['Space', '暂停或继续动画'],
  ['[  /  ]', '减少或增加气泡边数'],
  ['− / + / 0', '缩小、放大或重置视角'],
  ['F', '查看市场情绪'],
  ['Z', '切换沉浸模式'],
  ['?', '打开使用指南'],
  ['Esc', '关闭浮层或返回看板'],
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
      Object.values(options).join(' ') + tags,
    )
  }
  row(
    'display',
    'theme',
    '界面主题',
    '选择适合当前环境的明暗模式。',
    <div className="theme-choices">
      {(
        [
          ['dark', '深色', Moon],
          ['light', '浅色', Sun],
          ['auto', '跟随系统', Monitor],
        ] as const
      ).map(([k, name, Icon]) => (
        <button key={k} aria-pressed={prefs.theme === k} onClick={() => set({ theme: k })}>
          <Icon size={17} />
          {name}
        </button>
      ))}
    </div>,
    '明亮 黑色 白色',
  )
  row(
    'display',
    'palette',
    '涨跌配色',
    '气泡和涨跌数值同时切换，正负号始终保留。',
    <div className="color-choices">
      {(
        [
          ['global', '绿涨红跌'],
          ['cn', '红涨绿跌'],
          ['accessible', '蓝涨橙跌'],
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
    '红绿 色盲 无障碍',
    true,
  )
  pick(
    'display',
    'reference',
    '美元报价参考币种',
    '选择美元以外的币种后，悬停卡、详情和榜单会按可用汇率附加折算价。持仓和预警沿用原报价。',
    units,
    '计价 汇率',
  )
  check('display', 'summary', '顶部行情摘要', '显示全球加密市场数据与市场情绪。')
  check('display', 'showSectors', '赛道涨跌栏', '在市场下方显示各赛道的等权涨跌。')
  check('display', 'radar', '异动雷达', '展示当前市场变化幅度最大的标的。')
  check('display', 'collapsed', '收起桌面侧栏', '保留图标，为行情区域留出更多空间。')
  row(
    'display',
    'hiddenTools',
    '侧栏工具',
    '取消勾选的工具仍可从「全部分析工具」打开。',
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
    '对比 推演 早报 快讯 PK 情绪',
    true,
  )
  pick('chart', 'period', '统计周期', '与主看板的时间选择同步。', periodOptions)
  pick('chart', 'layout', '布局方式', '布局改变时保留当前市场。', layouts)
  pick('chart', 'size', '大小依据', '规模优先用市值，缺失时用目录权重。', sizes)
  pick('chart', 'color', '颜色依据', '无对应数据时显示中性灰。', colors)
  pick('chart', 'labels', '气泡标签', '小气泡自动省略次要文字。', labels)
  pick(
    'chart',
    'shape',
    '几何形状',
    '按 [ 或 ] 可逐级切换。',
    Object.fromEntries(edges.map((k) => [k, shapes[k]])),
  )
  pick(
    'chart',
    'limit',
    '每页气泡上限',
    '受画布和缩放限制，当前最多 ' + count + ' 个。',
    { '0': '适应屏幕', '20': '20', '40': '40', '60': '60', '90': '90', '100': '100', '150': '尽量多' },
    '卡顿 性能',
  )
  pick(
    'chart',
    'motion',
    '动态气泡',
    '独立于报价刷新，减少动态时可选择关闭。',
    { system: '跟随系统', on: '始终播放', off: '暂停' },
    '卡顿 动画 减弱运动',
  )
  row(
    'chart',
    'elasticity',
    '流体弹性',
    '调节气泡碰撞后的弹性。',
    <Slider
      label="流体弹性"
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
  check('chart', 'magnet', '磁力光标', '让附近的气泡向指针聚拢。')
  check('chart', 'sound', '气泡音效', '点击和爆破时播放音效。')
  pick('chart', 'soundTheme', '音效风格', '选择气泡声音的音色。', {
    glass: '晶体',
    retro: '街机',
    zen: '颂钵',
  })
  check('chart', 'ticker', '飘屏弹幕', '展示本机留言、异动和财经快讯。')
  const { status, simulated, stamp, snap, assets, loading, connected } = quotes
  row(
    'feeds',
    undefined,
    '行情状态',
    status +
      ' · ' +
      (snap
        ? snap.assets.length + ' / ' + catalogSize + ' 个报价，快照于 ' + stamp.toLocaleString('zh-CN')
        : '当前显示本地演示价格与曲线。'),
    <Button label="刷新行情" isLoading={loading} onClick={quotes.refresh} icon={<RefreshCw size={16} />} />,
  )
  if (demoBuild) {
    row(
      'feeds',
      undefined,
      '静态演示',
      '价格与曲线由浏览器生成。运行 Docker 版即可连接行情、快讯和本机模型。',
      <a href="https://github.com/zjywlive/asset-bubble#quick-start" target="_blank" rel="noreferrer">
        部署指南 ↗
      </a>,
    )
  } else {
    check('feeds', 'offline', '只用模拟行情', '停止联网报价请求。两种模式的持仓和预警独立保存。', '离线 断网')
    pick('feeds', 'refresh', '快照自动刷新', '前台运行时检查更新，服务端缓存约一分钟。', {
      0: '手动',
      60: '每分钟',
      180: '每 3 分钟',
      300: '每 5 分钟',
      900: '每 15 分钟',
    })
    check(
      'feeds',
      'stream',
      '加密现货实时推送',
      '通过 Coinbase WebSocket 订阅部分美元交易对。' +
        (simulated
          ? '模拟模式不连接。'
          : snap?.external
            ? '自定义行情不连接。'
            : connected
              ? '已连接。'
              : '当前使用快照。'),
      'ws 行情源',
    )
    row(
      'feeds',
      undefined,
      '数据源与覆盖范围',
      simulated
        ? '连接成功后显示数据覆盖范围。'
        : assets.filter((a) => Date.now() - Date.parse(a.at) > day).length +
            ' 个报价超过 24 小时，休市时保留上次成交。',
      <div className="source-lines">
        {[
          ['Yahoo Finance', '美股、期权、外汇、美债、原油'],
          ['Nasdaq', '股票市值与成交量'],
          ['CoinGecko', '加密现货与全球市场'],
          ['Binance', 'USDT 永续合约'],
          ['Coinbase', '贵金属与部分现货推送'],
          ['SEC', '美股详情的财年盈利与股本'],
          ['自定义快照', snap?.external ? '已启用，由部署环境提供' : '可在容器中配置 MARKET_FEED_URL'],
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
          美股 24H
          通常相对前收盘。各市场交易时间和更新节奏不同。报价可能延迟，缺失项标为「—」，不以模拟数补齐。
        </p>
      </div>,
      '来源 Nasdaq BTC ETF Yahoo',
      true,
    )
  }
  row(
    'local',
    'hidden',
    '已屏蔽资产',
    '屏蔽仅影响看板，自选和持仓记录仍然保留。',
    <div className="hidden-assets">
      {prefs.hidden.length
        ? prefs.hidden.map((id) => (
            <button key={id} onClick={() => set({ hidden: prefs.hidden.filter((s) => s !== id) })}>
              {id} · 恢复
            </button>
          ))
        : '暂无屏蔽资产'}
    </div>,
    '隐藏 解除',
    true,
  )
  row(
    'local',
    undefined,
    '配置备份',
    '包含显示偏好、自选、屏蔽和自定义视图。持仓、预警与留言不会导出或覆盖。',
    <div className="inline">
      <Button
        label="导出 JSON"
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
            setInfo('文件内容无效，请选择本应用导出的 JSON 备份。')
          }
        }}
      />
      <Button label="导入" icon={<Upload size={15} />} onClick={() => upload.current?.click()} />
    </div>,
    '迁移 恢复 下载',
  )
  row(
    'local',
    undefined,
    '看板链接',
    demoBuild
      ? '分享当前视图与市场，不含个人数据。'
      : '分享视图与市场，不含个人数据。链接仅在可访问本机服务的环境中有效。',
    <Button
      label="复制链接"
      icon={<Link size={15} />}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(share)
          setInfo('已复制看板链接')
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
      '嵌入气泡图',
      '带上当前市场、周期与外观，生成只读小组件。',
      <WidgetLink scope={scope} prefs={prefs} />,
      'iframe 小组件',
      true,
    )
  row('keys', undefined, '键盘操作', '输入文字时不会触发单键快捷键。', <Keys />, '搜索 暂停 恢复 键盘', true)
  const hits = rows.filter(
    (r) =>
      (q || only || r.group === section) &&
      (!q || [r.label, r.help, r.tags, sections[r.group][0]].join(' ').toLowerCase().includes(q)) &&
      (!only || (!!r.key && changed(r.key))),
  )
  const reset = (keys: (keyof Prefs)[]) => {
    undo(backup)
    setInfo('已恢复默认值')
    change(Object.fromEntries(keys.map((k) => [k, defaults[k]])))
  }
  return (
    <section className="preferences" aria-label="设置">
      <div className="pref-title">
        <div className="inline">
          <Action label="返回看板" icon={<ArrowLeft />} run={() => route(null)} />
          <h1 tabIndex={-1}>设置</h1>
        </div>
        <span className="pref-saved" role="status">
          {demoBuild ? (
            '演示设置仅在本页生效'
          ) : stored ? (
            <>
              <Check size={15} />
              已保存到本机
            </>
          ) : (
            '当前浏览器无法保存，仅在本次生效'
          )}
        </span>
      </div>
      <div className="pref-grid">
        <div className="pref-index">
          <TextInput
            label="搜索设置"
            htmlName="settings"
            isLabelHidden
            autoComplete="off"
            width="100%"
            value={query}
            onChange={setQuery}
            placeholder="搜索设置…"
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
            仅看已修改 <span>{(Object.keys(defaults) as (keyof Prefs)[]).filter(changed).length}</span>
          </button>
        </div>
        <div className="pref-scroll" ref={scroll}>
          {info && (
            <div role="status" className="pref-msg">
              {info}
              {last && (
                <Button
                  variant="ghost"
                  label="撤销"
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
            <h2>匹配 {hits.length} 项</h2>
          ) : (
            <div className="spread">
              <h2>{sections[section][0]}</h2>
              {hits.some((r) => r.key && changed(r.key)) && (
                <Button
                  variant="ghost"
                  label="恢复本组默认"
                  icon={<RotateCcw size={15} />}
                  onClick={() => reset(hits.flatMap((r) => (r.key ? [r.key] : [])))}
                />
              )}
            </div>
          )}
          {!hits.length && (
            <div className="pref-empty">
              <p>没有匹配的设置。</p>
              <Button
                label="清除筛选"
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
                      aria-label={'恢复默认 · ' + r.label}
                      title="恢复默认"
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
        <Modal title="导入本机设置" close={() => setPending(null)}>
          <p>
            即将替换显示偏好、{pending.stars.length} 项自选和 {pending.views.length}{' '}
            个自定义视图。确认后可撤销。
          </p>
          <div className="inline">
            <Button label="取消" onClick={() => setPending(null)} />
            <Button
              label="确认导入"
              variant="primary"
              onClick={() => {
                undo(backup)
                restore(pending)
                setPending(null)
                setInfo('已导入备份')
              }}
            />
          </div>
        </Modal>
      )}
    </section>
  )
}
