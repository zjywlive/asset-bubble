import { ChevronRight, Zap } from 'lucide-react'
import { QuoteRow } from './common.tsx'
import { money, movement, pct, sign, type Asset, type Interval } from './data.ts'
import { fundingRate } from './bubbleMetrics.ts'
import { optionStats, perpStats } from './radarMetrics.ts'
import './radar.css'

type Props = {
  scope: string
  rows: Asset[]
  p: Interval
  open: (id: string) => void
  more: () => void
  expanded?: boolean
}

const percent = (value?: number) => (value == null ? '—' : value.toFixed(1) + '%')
const contracts = (value?: number) => (value == null ? '—' : value.toLocaleString('zh-CN') + ' 张')
const amount = (value?: number) => (value == null ? '—' : '≈' + money(value))

export function Radar({ scope, rows, p, open, more, expanded = false }: Props) {
  const perp = scope === 'perp' ? perpStats(rows) : null
  const option = scope === 'option' ? optionStats(rows) : null
  const title = perp ? '永续费率雷达' : option ? '期权异动' : '异动雷达'
  const metric = (a: Asset) => (perp ? a.funding : movement(a, p))
  const magnitude = (a: Asset) => Math.abs(metric(a) ?? 0)
  const sorted = rows.filter((a) => metric(a) != null).sort((a, b) => magnitude(b) - magnitude(a))
  const call = option?.callShare == null ? undefined : Math.round(option.callShare * 1000) / 10
  const put = call == null ? undefined : 100 - call
  const stats = perp
    ? [
        ['样本 OI', amount(perp.oi)],
        ['OI 加权单期', fundingRate(perp.weighted)],
      ]
    : option
      ? [
          ['Call', percent(call)],
          ['Put', percent(put)],
          ['成交量 P/C', option.ratio?.toFixed(2) ?? '—'],
          ['均值 IV', percent(option.iv)],
        ]
      : []
  const leaders = perp
    ? [sorted.find((a) => a.funding! < 0), sorted.find((a) => a.funding! > 0)].filter((a): a is Asset => !!a)
    : sorted.slice(0, 5)
  if (!expanded)
    return (
      <div className="radar">
        <button className="radar-title" onClick={more}>
          <Zap size={15} />
          {title}
          <ChevronRight size={13} />
        </button>
        {stats.length > 0 && (
          <button className="radar-stat radar-summary" onClick={more}>
            {stats.map(([label, value]) => (
              <span key={label}>
                {label} <b>{value}</b>
              </span>
            ))}
          </button>
        )}
        {leaders.map((a) => (
          <button key={a.id} onClick={() => open(a.id)}>
            {perp && <span className="radar-stat">{a.funding! < 0 ? '最低' : '最高'}</span>}
            {a.id.replace('-PERP', '')}{' '}
            <b className={sign(metric(a))}>{perp ? fundingRate(a.funding) : pct(movement(a, p))}</b>
          </button>
        ))}
        {!sorted.length && <span className="radar-stat">{perp ? '暂无费率' : p + ' 暂无涨跌数据'}</span>}
      </div>
    )

  const list = option || perp ? [...sorted, ...rows.filter((a) => metric(a) == null)] : sorted
  return (
    <div className="settings radar-detail">
      <h3>
        {title} · {rows.length} 个标的{rows.some((a) => a.source === '本地模拟') && ' · 模拟行情'}
      </h3>
      {stats.length > 0 && (
        <dl className="radar-totals">
          {stats.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {option && (
        <div>
          {call != null && (
            <div className="radar-balance" aria-hidden="true">
              <i style={{ width: call + '%' }} />
            </div>
          )}
          <p>
            看涨 {contracts(option.calls)}，看跌 {contracts(option.puts)}。成交占比和 P/C
            按最近常规时段有成交量数据的 {option.volumeCount}/{rows.length} 份合约统计。P/C
            为看跌张数除以看涨张数。
            {option.ivCount
              ? '均值 IV 取有数据的 ' + option.ivCount + ' 份合约的算术平均。'
              : '当前样本缺少隐含波动率（IV）数据。'}
          </p>
        </div>
      )}
      {perp && (
        <p>
          样本 OI 为 {perp.oiCount} 份合约的未平仓名义金额，按美元估算。加权值只计同时有费率和正 OI 的{' '}
          {perp.weightedCount} 份合约。各合约最近一期的结算时长可能不同，未年化。
        </p>
      )}
      <div className="radar-heading">
        <span>按{perp ? '单期费率' : p + ' 涨跌幅'}绝对值排序</span>
        {perp && <span>{p} 涨跌</span>}
        {perp ? <span>费率 / OI</span> : option ? <span>成交量 / IV</span> : null}
      </div>
      {!list.length && <p>当前没有可用数据。</p>}
      <div className="radar-list">
        {list.map((a) =>
          option || perp ? (
            <button key={a.id} className="radar-contract" onClick={() => open(a.id)}>
              <span>
                <b>{a.id}</b>
                <small>{option ? (a.expiry ?? '—') : a.name}</small>
              </span>
              <span className={sign(movement(a, p))}>{pct(movement(a, p))}</span>
              <span>
                <b className={perp ? sign(a.funding) : undefined}>
                  {perp ? fundingRate(a.funding) : contracts(a.sessionVolume)}
                </b>
                <small>{perp ? amount(a.oi) : percent(a.iv)}</small>
              </span>
            </button>
          ) : (
            <QuoteRow key={a.id} a={a} period={p} open={() => open(a.id)} />
          ),
        )}
      </div>
    </div>
  )
}
