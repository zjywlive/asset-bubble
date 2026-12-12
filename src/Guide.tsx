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
  ['star', '关注资产', '给一个标的加星，放进自选。', Star],
  ['triangle', '三角视图', '把气泡形状切换为三角形。', Triangle],
  ['magnet', '磁力光标', '开启磁力，观察气泡如何聚拢。', Magnet],
  ['burst', '观察爆破', '在气泡图中运行一次爆破演示。', Sparkles],
  ['replay', '回到过去', '在气泡图中启动时光回放。', History],
  ['zen', '专注看盘', '按 Z 或点击沉浸模式。', Expand],
  ['comment', '留下观点', '在资产详情中发送一条本机弹幕。', MessageSquareText],
  ['battle', '同场较量', '进入资产 PK，查看两项资产的表现。', Swords],
  ['scenario', '测试假设', '打开宏观情景推演，查看因素影响。', SlidersHorizontal],
  ['portfolio', '跟踪组合', '在我的持仓中添加一笔记录。', Wallet],
  ['brief', '回顾市场', '打开每日早报，查看市场广度。', Newspaper],
] as const

const topics = [
  [
    '先选市场，再看赛道',
    ListFilter,
    '选定市场和统计周期，再按赛道或涨跌方向筛选。气泡按画布空间分页，切到排行榜可查看筛选范围内的全部标的。需要再次使用这组筛选时，打开「自定义视图」保存。',
  ],
  [
    '调整布局与动效',
    Orbit,
    '拖动气泡可推开相邻标的。选「赛道聚类」看板块，选「多空分层」分开涨跌。按空格暂停移动，按 Z 进入沉浸模式，按 Esc 退出。爆破演示不会改动报价。',
  ],
  [
    '核对报价时间',
    Clock3,
    '点开资产查看来源和时间。美股 24H 通常相对前收盘，休市时保留最近成交。部分加密现货支持实时推送。页面标注模拟时，价格和曲线用于演示。「—」表示缺值，「≈」表示估算。',
  ],
  [
    '跨市场比较',
    ChartNoAxesCombined,
    '在「跨市场对比」中加入最多四个标的。曲线从各自期初的 0% 开始，鼠标移动或用方向键查看报价和日期。各市场休市时间不同，同一位置的日期可能不同。',
  ],
  [
    '记录持仓与预警',
    Bell,
    demoBuild
      ? '可用虚拟数量和成本演练持仓与提醒。本页仅使用模拟数据，刷新后清除所有记录。'
      : '在「我的持仓」输入数量和单位成本，组合按可用的美元报价估值。用「价格预警」选择条件与阈值。页面打开并收到数据时才检查预警，同一规则触发后冷却 5 分钟。联网行情和模拟行情的记录分开保存在本机。',
  ],
] as const

const dots = [
  ['#43c5fa', '股票、外汇等'],
  ['#fb7295', '期权'],
  ['#ffb52c', '加密现货'],
  ['#ff9750', '永续合约'],
]
const dateFormat = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })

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
          <h3>{completed === rows.length ? '全部探索完成' : '本机探索进度'}</h3>
          <strong>
            {completed} / {rows.length}
          </strong>
        </div>
        <ProgressBar
          label="已完成的探索"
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
                  <time dateTime={date.toISOString()}>已解锁 · {dateFormat.format(date)}</time>
                ) : (
                  <p>{hint}</p>
                )}
              </div>
              {done ? <CircleCheck size={18} aria-hidden /> : <CircleDashed size={16} aria-label="待探索" />}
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
        读懂气泡
      </h3>
      <p>
        点击气泡查看详情，加星后可在「自选资产」中找到。默认按规模调整大小，缺少市值时使用预设权重。颜色默认绿涨红跌，可在设置中更换。
      </p>
      <div className="ab-guide-dots" role="group" aria-label="气泡右上角圆点图例">
        <b>右上角圆点</b>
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
        <Button label="查看全部快捷键" icon={<Keyboard size={17} />} onClick={onSettings} />
      </div>
    </div>
  )
}
