import { tr, locale } from './lang.ts'
import { demoBuild } from './runtime.ts'
import { Button } from '@astryxdesign/core/Button'
import { ProgressBar } from '@astryxdesign/core/ProgressBar'
import {
  Bell,
  Bubbles,
  ChartNoAxesCombined,
  ChevronDown,
  CircleCheck,
  CircleDashed,
  Clock3,
  Expand,
  History,
  Keyboard,
  ListFilter,
  Magnet,
  MessageSquareText,
  Newspaper,
  Orbit,
  SlidersHorizontal,
  Sparkles,
  Star,
  Swords,
  Triangle,
  Wallet,
} from 'lucide-react'
import './guide.css'

const goals = [
  [
    'star',
    tr('关注资产', 'Follow an asset'),
    tr('给一个标的加星，放进自选。', 'Star an asset to add it to your watchlist.'),
    Star,
  ],
  [
    'triangle',
    tr('三角视图', 'Try triangles'),
    tr('把气泡形状切换为三角形。', 'Set the bubble shape to Triangle.'),
    Triangle,
  ],
  [
    'magnet',
    tr('磁力光标', 'Magnetic cursor'),
    tr('开启磁力，观察气泡如何聚拢。', 'Turn on the magnet to attract nearby bubbles.'),
    Magnet,
  ],
  [
    'burst',
    tr('观察爆破', 'Burst a bubble'),
    tr('在气泡图中运行一次爆破演示。', 'Run the burst demo on the bubble chart.'),
    Sparkles,
  ],
  [
    'replay',
    tr('回到过去', 'Go back in time'),
    tr('在气泡图中启动时光回放。', 'Start a replay on the bubble chart.'),
    History,
  ],
  [
    'zen',
    tr('专注看盘', 'Focus on the market'),
    tr('按 Z 或点击沉浸模式。', 'Press Z to hide the controls.'),
    Expand,
  ],
  [
    'comment',
    tr('留下观点', 'Leave a note'),
    tr('在资产详情中发送一条本机弹幕。', 'Post a local comment in Asset details.'),
    MessageSquareText,
  ],
  [
    'battle',
    tr('同场较量', 'Face off'),
    tr('进入资产 PK，查看两项资产的表现。', 'Open Head-to-head to compare two assets.'),
    Swords,
  ],
  [
    'scenario',
    tr('测试假设', 'Test a hypothesis'),
    tr('打开宏观情景推演，查看因素影响。', 'Open Scenarios to see how different factors affect prices.'),
    SlidersHorizontal,
  ],
  [
    'portfolio',
    tr('跟踪组合', 'Track a portfolio'),
    tr('在我的持仓中添加一笔记录。', 'Add a position in Holdings.'),
    Wallet,
  ],
  [
    'brief',
    tr('回顾市场', 'Review the market'),
    tr('打开每日早报，查看市场广度。', 'Open Daily brief to review market breadth.'),
    Newspaper,
  ],
] as const

const topics = [
  [
    tr('先选市场，再看赛道', 'Choose a market and sector'),
    ListFilter,
    tr(
      '选定市场和统计周期，再按赛道或涨跌方向筛选。气泡按画布空间分页，切到排行榜可查看筛选范围内的全部标的。需要再次使用这组筛选时，打开「自定义视图」保存。',
      'Select a market and a time frame, then filter by sector or by gainers and losers. The chart shows as many bubbles as fit on each page. Open Rankings to see every match. Save your filters in Custom views.',
    ),
  ],
  [
    tr('调整布局与动效', 'Change the layout and motion'),
    Orbit,
    tr(
      '拖动气泡可推开相邻标的。选「赛道聚类」看板块，选「多空分层」分开涨跌。按空格暂停移动，按 Z 进入沉浸模式，按 Esc 退出。爆破演示不会改动报价。',
      'Drag a bubble to push its neighbors away. Group bubbles by sector or separate gainers from losers. Press Space to pause, Z to hide the controls and Esc to bring them back. The burst demo leaves prices unchanged.',
    ),
  ],
  [
    tr('核对报价时间', 'Check quote timestamps'),
    Clock3,
    tr(
      '点开资产查看来源和时间。美股 24H 通常相对前收盘，休市时保留最近成交。部分加密现货支持实时推送。页面标注模拟时，价格和曲线用于演示。「—」表示缺值，「≈」表示估算。',
      'Select an asset to see its source and timestamp. For US stocks, 24H usually measures the change since the previous close. Closed markets show the last trade. Some crypto pairs support live updates. Simulated prices and charts are for demonstration only. “—” means unavailable and “≈” marks an estimate.',
    ),
  ],
  [
    tr('边看行情边读快讯', 'Read alongside the chart'),
    Newspaper,
    tr(
      '打开「财经快讯」或「财经日历」，按标题、代码搜索，或点星标只看自选。点高亮代码查看行情。日程按交易所当地日期分组，预计财报日期可能调整。按 Esc 收起侧栏。',
      'Open Market news or Market calendar. Search by headline or symbol, or select the star to see your watchlist. Select a highlighted ticker to inspect its quote. Events use the exchange’s local date. Earnings dates can change. Press Esc to close the panel.',
    ),
  ],
  [
    tr('跨市场比较', 'Compare markets'),
    ChartNoAxesCombined,
    tr(
      '在「跨市场对比」中加入最多四个标的。曲线从各自期初的 0% 开始，鼠标移动或用方向键查看报价和日期。各市场休市时间不同，同一位置的日期可能不同。',
      'In Compare, select up to four assets. Each line starts at 0% at the beginning of its own time frame. Hover or use the arrow keys to inspect prices and dates. Trading hours vary, so dates at the same point can differ.',
    ),
  ],
  [
    tr('记录持仓与预警', 'Track holdings and alerts'),
    Bell,
    demoBuild
      ? tr(
          '可用虚拟数量和成本演练持仓与提醒。本页仅使用模拟数据，刷新后清除所有记录。',
          'Try positions and alerts with sample quantities and costs. This demo uses simulated data and clears your entries on refresh.',
        )
      : tr(
          '在「我的持仓」输入数量和单位成本，组合按可用的美元报价估值。用「价格预警」选择条件与阈值。页面打开并收到数据时才检查预警，同一规则触发后冷却 5 分钟。联网行情和模拟行情的记录分开保存在本机。',
          'In Holdings, enter the quantity and cost per unit. Portfolio values use available USD quotes. In Price alerts, choose a condition and threshold. Alerts are checked while the page is open and receiving data. Each rule has a five-minute cooldown. Live and simulated records are stored separately in this browser.',
        ),
  ],
] as const

const dots = [
  ['#43c5fa', tr('股票、外汇等', 'Stocks, FX and more')],
  ['#fb7295', tr('期权', 'Options')],
  ['#ffb52c', tr('加密现货', 'Spot crypto')],
  ['#ff9750', tr('永续合约', 'Perpetuals')],
]
const dateFormat = new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' })

type Props = { awards: boolean; records: Record<string, number>; onSettings: () => void }

export function Guide({ awards, records, onSettings }: Props) {
  if (awards) {
    const rows = goals.map(([id, title, hint, Icon]) => {
      const value = records[id]
      const date = new Date(value)
      const done = Number.isFinite(value) && value > 0 && Number.isFinite(date.getTime())
      return { id, title, hint, Icon, date, done }
    })
    const completed = rows.filter((row) => row.done).length
    return (
      <div className="ab-guide">
        <div className="ab-guide-heading">
          <h3>
            {completed === rows.length
              ? tr('全部探索完成', 'All achievements earned')
              : tr('本机探索进度', 'Your progress')}
          </h3>
          <strong>
            {completed} / {rows.length}
          </strong>
        </div>
        <ProgressBar
          label={tr('已完成的探索', 'Achievements earned')}
          isLabelHidden
          value={completed}
          max={rows.length}
          variant="success"
        />
        <ul className="ab-goals">
          {rows.map(({ id, title, hint, Icon, date, done }) => (
            <li key={id} className={done ? 'ab-done' : undefined}>
              <Icon size={20} aria-hidden />
              <div>
                <h4>{title}</h4>
                {done ? (
                  <time dateTime={date.toISOString()}>
                    {tr('已解锁', 'Earned')} · {dateFormat.format(date)}
                  </time>
                ) : (
                  <p>{hint}</p>
                )}
              </div>
              {done ? (
                <CircleCheck size={18} aria-hidden />
              ) : (
                <CircleDashed size={16} aria-label={tr('待探索', 'Not yet earned')} />
              )}
            </li>
          ))}
        </ul>
      </div>
    )
  }

  return (
    <div className="ab-guide">
      <h3>
        <Bubbles size={20} aria-hidden />
        {tr('读懂气泡', 'Reading the bubbles')}
      </h3>
      <p>
        {tr(
          '点击气泡查看详情，加星后可在「自选资产」中找到。默认按规模调整大小，缺少市值时使用预设权重。颜色默认绿涨红跌，可在设置中更换。',
          'Select a bubble to see details or star it to add it to your watchlist. By default, bubble size reflects market cap when available and a preset weight otherwise. Green indicates gains and red indicates losses. You can change the colors in Settings.',
        )}
      </p>
      <div
        className="ab-guide-dots"
        role="group"
        aria-label={tr('气泡右上角圆点图例', 'Asset types indicated by the top-right dot')}
      >
        <b>{tr('右上角圆点', 'Top-right dot')}</b>
        {dots.map(([color, title]) => (
          <span key={title}>
            <i style={{ backgroundColor: color }} />
            {title}
          </span>
        ))}
      </div>
      {topics.map(([title, Icon, text]) => (
        <details key={title}>
          <summary>
            <Icon size={17} aria-hidden />
            {title}
            <ChevronDown size={16} aria-hidden />
          </summary>
          <p>{text}</p>
        </details>
      ))}
      <div className="ab-guide-footer">
        <Button
          label={tr('查看全部快捷键', 'View keyboard shortcuts')}
          icon={<Keyboard size={17} />}
          onClick={onSettings}
        />
      </div>
    </div>
  )
}
