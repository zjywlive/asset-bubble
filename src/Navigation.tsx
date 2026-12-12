import { assetBase } from './runtime.ts'
import { SideNav, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav'
import { Drawer } from '@astryxdesign/core/Drawer'
import {
  Bubbles,
  Grid2X2,
  ChartNoAxesColumn,
  PanelsLeftRight,
  ChartNoAxesCombined,
  Swords,
  Newspaper,
  Gauge,
  Boxes,
  Radio,
  Bell,
  Wallet,
  Star,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Search,
  CircleHelp,
  X,
  BookMarked,
  Award,
} from 'lucide-react'
import { tools, type Tool, type Tab } from './preferences.ts'
import { Action } from './common.tsx'
export const tabs = {
  bubble: ['气泡图', Bubbles],
  heat: ['热力图', Grid2X2],
  rank: ['排行榜', ChartNoAxesColumn],
  both: ['分屏', PanelsLeftRight],
} as const
export const analyses = {
  compare: ['跨市场对比', ChartNoAxesCombined],
  battle: ['资产 PK', Swords],
  sentiment: ['恐惧与贪婪', Gauge],
  scenario: ['宏观情景推演', Boxes],
  brief: ['每日早报', Newspaper],
  news: ['财经快讯', Radio],
} as const
export const panelTitles = {
  search: '搜索资产',
  detail: '资产详情',
  holdings: '我的持仓',
  alerts: '价格预警',
  filter: '筛选资产',
  views: '自定义视图',
  guide: '使用指南',
  awards: '探索记录',
  radar: '异动雷达',
  chart: '画布工具',
  tools: '全部分析工具',
}
export type Panel = Tool | keyof typeof panelTitles
export type Section = 'display' | 'chart' | 'feeds' | 'local' | 'keys'
export function Brand({ heading = false }: { heading?: boolean }) {
  const Tag = heading ? 'h1' : 'div'
  return (
    <Tag className="brand">
      <img src={assetBase + 'asset.svg'} alt="" width="31" height="31" />
      <strong translate="no">Asset Bubble</strong>
    </Tag>
  )
}
export function ViewTabs({ tab, go }: { tab: Tab; go: (k: Tab) => void }) {
  return (
    <nav aria-label="市场视图" className="phone-tabs">
      {(Object.keys(tabs) as Tab[]).map((k) => {
        const [label, Icon] = tabs[k]
        return (
          <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>
            <Icon />
            {label}
          </button>
        )
      })}
    </nav>
  )
}
type Props = {
  tab: Tab
  inSettings: boolean
  scope: string
  go: (k: Tab) => void
  show: (k: Panel) => void
  settings: () => void
  star: () => void
  starCount: number
  alertCount: number
  holdCount: number
  hidden: Tool[]
  collapsed: boolean
  toggle: () => void
  mobile: boolean
  drawer: boolean
  close: () => void
}
export function Navigation({
  tab,
  inSettings,
  scope,
  go,
  show,
  settings,
  star,
  starCount,
  alertCount,
  holdCount,
  hidden,
  collapsed,
  toggle,
  mobile,
  drawer,
  close,
}: Props) {
  const mini = collapsed && !mobile
  function act(fn: () => void) {
    if (mobile) close()
    fn()
  }
  function count(n: number) {
    return n ? <span className="nav-count">{n}</span> : null
  }
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'
  const menu = (
    <SideNav
      aria-label="主导航"
      className={'rail ' + (mini ? 'mini' : '')}
      collapsible={{ isCollapsed: mini, onCollapsedChange: toggle, hasButton: false }}
      header={
        <div className="brand-row">
          {!mini && <Brand heading={!mobile && !inSettings} />}
          {mini && !inSettings && <h1 className="sr-heading">Asset Bubble</h1>}
          {mobile ? (
            <Action icon={<X />} label="关闭导航" run={close} />
          ) : (
            <button
              className="collapse"
              aria-label={mini ? '展开侧栏' : '收起侧栏'}
              title={mini ? '展开侧栏' : '收起侧栏'}
              aria-expanded={!mini}
              onClick={toggle}
            >
              {mini ? <PanelLeftOpen /> : <PanelLeftClose />}
            </button>
          )}
        </div>
      }
      topContent={
        <button
          className="nav-search"
          aria-label="搜索资产"
          title="搜索资产"
          onClick={() => act(() => show('search'))}
        >
          <Search />
          {!mini && (
            <>
              <span>搜索资产</span>
              <kbd>{shortcut} K</kbd>
            </>
          )}
        </button>
      }
      footer={
        <div className="rail-foot">
          <SideNavItem
            label="使用指南"
            icon={<CircleHelp />}
            onClick={() => act(() => show('guide'))}
            endContent={<kbd aria-hidden>?</kbd>}
          />
          <SideNavItem
            label="设置"
            icon={<Settings />}
            isSelected={inSettings}
            onClick={() => act(settings)}
            endContent={<kbd aria-hidden>{shortcut} ,</kbd>}
          />
        </div>
      }
    >
      <SideNavSection className="nav-group" title="市场视图">
        {(Object.keys(tabs) as Tab[]).map((k) => {
          const [name, Icon] = tabs[k]
          return (
            <SideNavItem
              label={name}
              key={k}
              icon={<Icon />}
              isSelected={tab === k && !inSettings && scope !== 'star'}
              onClick={() => act(() => go(k))}
            />
          )
        })}
      </SideNavSection>
      <SideNavSection className="nav-group" title="个人工作区">
        <SideNavItem
          label="自选资产"
          isSelected={scope === 'star' && !inSettings}
          icon={<Star />}
          endContent={count(starCount)}
          onClick={() => act(star)}
        />
        <SideNavItem
          label="我的持仓"
          icon={<Wallet />}
          endContent={count(holdCount)}
          onClick={() => act(() => show('holdings'))}
        />
        <SideNavItem
          label="价格预警"
          icon={<Bell />}
          endContent={count(alertCount)}
          onClick={() => act(() => show('alerts'))}
        />
        <SideNavItem label="自定义视图" icon={<BookMarked />} onClick={() => act(() => show('views'))} />
      </SideNavSection>
      <SideNavSection className="nav-group" title="分析工具">
        {tools
          .filter((k) => !hidden.includes(k))
          .map((k) => {
            const [name, Icon] = analyses[k]
            return <SideNavItem key={k} label={name} icon={<Icon />} onClick={() => act(() => show(k))} />
          })}
        {!!hidden.length && (
          <SideNavItem label="全部分析工具" icon={<Grid2X2 />} onClick={() => act(() => show('tools'))} />
        )}
        <SideNavItem label="探索记录" icon={<Award />} onClick={() => act(() => show('awards'))} />
      </SideNavSection>
    </SideNav>
  )
  return mobile ? (
    <Drawer
      isOpen={drawer}
      side="start"
      width="min(290px,90vw)"
      label="菜单"
      className="nav-drawer"
      padding={0}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      {menu}
    </Drawer>
  ) : (
    menu
  )
}
