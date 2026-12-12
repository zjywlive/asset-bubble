import { tr } from './lang.ts'
import { assetUrl } from './runtime.ts'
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
  CalendarDays,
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
import { analysisTools, feeds, type Feed, type Tool, type Tab } from './preferences.ts'
import { Action } from './common.tsx'
export const tabs = {
  bubble: [tr('气泡图', 'Bubbles'), Bubbles],
  heat: [tr('热力图', 'Heatmap'), Grid2X2],
  rank: [tr('排行榜', 'Rankings'), ChartNoAxesColumn],
  both: [tr('分屏', 'Split'), PanelsLeftRight],
} as const
export const analyses = {
  compare: [tr('跨市场对比', 'Compare'), ChartNoAxesCombined],
  battle: [tr('资产 PK', 'Head-to-head'), Swords],
  sentiment: [tr('恐惧与贪婪', 'Fear & Greed'), Gauge],
  scenario: [tr('宏观情景推演', 'Scenarios'), Boxes],
  brief: [tr('每日早报', 'Daily brief'), Newspaper],
  news: [tr('财经快讯', 'Market news'), Radio],
  calendar: [tr('财经日历', 'Market calendar'), CalendarDays],
} as const
export const panelTitles = {
  search: tr('搜索资产', 'Search assets'),
  detail: tr('资产详情', 'Asset details'),
  holdings: tr('我的持仓', 'Holdings'),
  alerts: tr('价格预警', 'Price alerts'),
  filter: tr('筛选资产', 'Filter assets'),
  views: tr('自定义视图', 'Custom views'),
  guide: tr('使用指南', 'Guide'),
  awards: tr('探索记录', 'Achievements'),
  radar: tr('异动雷达', 'Market movers'),
  chart: tr('画布工具', 'Chart tools'),
  tools: tr('全部分析工具', 'All tools'),
}
export type Panel = Tool | keyof typeof panelTitles
export type Section = 'display' | 'chart' | 'feeds' | 'local' | 'keys'
export function Brand({ heading = false }: { heading?: boolean }) {
  const Tag = heading ? 'h1' : 'div'
  return (
    <Tag className="brand">
      <img src={assetUrl('asset.svg')} alt="" width="31" height="31" />
      <strong translate="no">Asset Bubble</strong>
    </Tag>
  )
}
export function ViewTabs({ tab, go }: { tab: Tab; go: (k: Tab) => void }) {
  return (
    <nav aria-label={tr('市场视图', 'Market views')} className="phone-tabs">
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
  feed: Feed | null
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
  feed,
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
      aria-label={tr('主导航', 'Main navigation')}
      className={'rail ' + (mini ? 'mini' : '')}
      collapsible={{ isCollapsed: mini, onCollapsedChange: toggle, hasButton: false }}
      header={
        <div className="brand-row">
          {!mini && <Brand heading={!mobile && !inSettings} />}
          {mini && !inSettings && <h1 className="sr-heading">Asset Bubble</h1>}
          {mobile ? (
            <Action icon={<X />} label={tr('关闭导航', 'Close navigation')} run={close} />
          ) : (
            <button
              className="collapse"
              aria-label={mini ? tr('展开侧栏', 'Expand sidebar') : tr('收起侧栏', 'Collapse sidebar')}
              title={mini ? tr('展开侧栏', 'Expand sidebar') : tr('收起侧栏', 'Collapse sidebar')}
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
          aria-label={tr('搜索资产', 'Search assets')}
          title={tr('搜索资产', 'Search assets')}
          onClick={() => act(() => show('search'))}
        >
          <Search />
          {!mini && (
            <>
              <span>{tr('搜索资产', 'Search assets')}</span>
              <kbd>{shortcut} K</kbd>
            </>
          )}
        </button>
      }
      footer={
        <div className="rail-foot">
          <SideNavItem
            label={tr('使用指南', 'Guide')}
            icon={<CircleHelp />}
            onClick={() => act(() => show('guide'))}
            endContent={<kbd aria-hidden>?</kbd>}
          />
          <SideNavItem
            label={tr('设置', 'Settings')}
            icon={<Settings />}
            isSelected={inSettings}
            onClick={() => act(settings)}
            endContent={<kbd aria-hidden>{shortcut} ,</kbd>}
          />
        </div>
      }
    >
      <SideNavSection className="nav-group" title={tr('市场视图', 'Market views')}>
        {(Object.keys(tabs) as Tab[]).map((k) => {
          const [name, Icon] = tabs[k]
          return (
            <SideNavItem
              label={name}
              key={k}
              icon={<Icon />}
              isSelected={tab === k && !feed && !inSettings && scope !== 'star'}
              onClick={() => act(() => go(k))}
            />
          )
        })}
        {feeds
          .filter((k) => !hidden.includes(k))
          .map((k) => {
            const [name, Icon] = analyses[k]
            return (
              <SideNavItem
                key={k}
                label={name}
                icon={<Icon />}
                isSelected={feed === k}
                onClick={() => act(() => show(k))}
              />
            )
          })}
      </SideNavSection>
      <SideNavSection className="nav-group" title={tr('个人工作区', 'Workspace')}>
        <SideNavItem
          label={tr('自选资产', 'Watchlist')}
          isSelected={scope === 'star' && !feed && !inSettings}
          icon={<Star />}
          endContent={count(starCount)}
          onClick={() => act(star)}
        />
        <SideNavItem
          label={tr('我的持仓', 'Holdings')}
          icon={<Wallet />}
          endContent={count(holdCount)}
          onClick={() => act(() => show('holdings'))}
        />
        <SideNavItem
          label={tr('价格预警', 'Price alerts')}
          icon={<Bell />}
          endContent={count(alertCount)}
          onClick={() => act(() => show('alerts'))}
        />
        <SideNavItem
          label={tr('自定义视图', 'Custom views')}
          icon={<BookMarked />}
          onClick={() => act(() => show('views'))}
        />
      </SideNavSection>
      <SideNavSection className="nav-group" title={tr('分析工具', 'Analysis')}>
        {analysisTools
          .filter((k) => !hidden.includes(k))
          .map((k) => {
            const [name, Icon] = analyses[k]
            return <SideNavItem key={k} label={name} icon={<Icon />} onClick={() => act(() => show(k))} />
          })}
        {!!hidden.length && (
          <SideNavItem
            label={tr('全部分析工具', 'All tools')}
            icon={<Grid2X2 />}
            onClick={() => act(() => show('tools'))}
          />
        )}
        <SideNavItem
          label={tr('探索记录', 'Achievements')}
          icon={<Award />}
          onClick={() => act(() => show('awards'))}
        />
      </SideNavSection>
    </SideNav>
  )
  return mobile ? (
    <Drawer
      isOpen={drawer}
      side="start"
      width="min(290px,90vw)"
      label={tr('菜单', 'Menu')}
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
