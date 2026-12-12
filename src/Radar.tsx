import { tr, locale } from './lang.ts'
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
const contracts = (value?: number) => (value == null ? '—' : value.toLocaleString(locale) + tr(' 张', ''))
const amount = (value?: number) => (value == null ? '—' : '≈' + money(value))

export function Radar({ scope, rows, p, open, more, expanded = false }: Props) {
  const perp = scope === 'perp' ? perpStats(rows) : null
  const option = scope === 'option' ? optionStats(rows) : null
  const title = perp
    ? tr('永续费率雷达', 'Perp funding')
    : option
      ? tr('期权异动', 'Option moves')
      : tr('异动雷达', 'Top movers')
  const metric = (a: Asset) => (perp ? a.funding : movement(a, p))
  const magnitude = (a: Asset) => Math.abs(metric(a) ?? 0)
  const sorted = rows.filter((a) => metric(a) != null).sort((a, b) => magnitude(b) - magnitude(a))
  const call = option?.callShare == null ? undefined : Math.round(option.callShare * 1000) / 10
  const put = call == null ? undefined : 100 - call
  const stats = perp
    ? [
        [tr('样本 OI', 'Sample OI'), amount(perp.oi)],
        [tr('OI 加权单期', 'OI-weighted rate'), fundingRate(perp.weighted)],
      ]
    : option
      ? [
          ['Call', percent(call)],
          ['Put', percent(put)],
          [tr('成交量 P/C', 'Volume P/C'), option.ratio?.toFixed(2) ?? '—'],
          [tr('均值 IV', 'Mean IV'), percent(option.iv)],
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
            {perp && (
              <span className="radar-stat">{a.funding! < 0 ? tr('最低', 'Low') : tr('最高', 'High')}</span>
            )}
            {a.id.replace('-PERP', '')}{' '}
            <b className={sign(metric(a))}>{perp ? fundingRate(a.funding) : pct(movement(a, p))}</b>
          </button>
        ))}
        {!sorted.length && (
          <span className="radar-stat">
            {perp
              ? tr('暂无费率', 'No funding rates available')
              : tr(p + ' 暂无涨跌数据', 'No ' + p + ' changes available')}
          </span>
        )}
      </div>
    )

  const list = option || perp ? [...sorted, ...rows.filter((a) => metric(a) == null)] : sorted
  return (
    <div className="settings radar-detail">
      <h3>
        {title} · {rows.length} {tr('个标的', rows.length === 1 ? 'asset' : 'assets')}
        {rows.some((a) => a.source === tr('本地模拟', 'Simulated')) && tr(' · 模拟行情', ' · Simulated')}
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
            {tr(
              `看涨 ${contracts(option.calls)}，看跌 ${contracts(option.puts)}。成交占比和 P/C 按最近常规时段有成交量数据的 ${option.volumeCount}/${rows.length} 份合约统计。P/C 为看跌张数除以看涨张数。`,
              `Calls ${contracts(option.calls)} · Puts ${contracts(option.puts)}. The volume split and put/call ratio use the ${option.volumeCount} of ${rows.length} options with reported volume in the last regular session. P/C divides put volume by call volume. `,
            )}
            {option.ivCount
              ? tr(
                  `均值 IV 取有数据的 ${option.ivCount} 份合约的算术平均。`,
                  `Mean IV is the simple average of ${option.ivCount} available implied volatility readings.`,
                )
              : tr(
                  '当前样本缺少隐含波动率（IV）数据。',
                  'Implied volatility (IV) is unavailable for this sample.',
                )}
          </p>
        </div>
      )}
      {perp && (
        <p>
          {tr(
            `样本 OI 为 ${perp.oiCount} 份合约的未平仓名义金额，按美元估算。加权值只计同时有费率和正 OI 的 ${perp.weightedCount} 份合约。各合约最近一期的结算时长可能不同，未年化。`,
            `Sample open interest (OI) is the estimated USD notional across ${perp.oiCount} contracts. The weighted rate uses ${perp.weightedCount} contracts with a reported funding rate and positive OI. Rates cover the latest funding interval, which can vary by contract. They are not annualized.`,
          )}
        </p>
      )}
      <div className="radar-heading">
        <span>
          {perp
            ? tr('按单期费率绝对值排序', 'By absolute funding rate')
            : tr('按' + p + ' 涨跌幅绝对值排序', 'By absolute ' + p + ' change')}
        </span>
        {perp && (
          <span>
            {p} {tr('涨跌', 'change')}
          </span>
        )}
        {perp ? (
          <span>{tr('费率 / OI', 'Rate / OI')}</span>
        ) : option ? (
          <span>{tr('成交量 / IV', 'Volume / IV')}</span>
        ) : null}
      </div>
      {!list.length && <p>{tr('当前没有可用数据。', 'No data available.')}</p>}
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
