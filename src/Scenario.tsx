import { tr, en, locale } from './lang.ts'
import { demoBuild } from './runtime.ts'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Switch } from '@astryxdesign/core/Switch'
import { Slider } from '@astryxdesign/core/Slider'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Copy, Download, RotateCcw, Shuffle } from 'lucide-react'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import {
  type Holding,
  type StressPeriod,
  type Result,
  horizonScale,
  parseScenario,
  portfolioImpact,
  project,
  randomFactors,
  sample,
  scenarios,
  summarize,
  threshold,
} from './stressModel.ts'
import { type Asset, factors, fmt, kinds, markets, pct, presets, price, sign, stress } from './data.ts'
import './scenario.css'

type Props = {
  assets: Asset[]
  stars: string[]
  holdings?: Holding[]
  simulated: boolean
  open: (id: string) => void
}

const signed = (n: number) => (n > 0 ? '+' : '') + n

const scenarioNames: Record<string, string> = {
  基准: 'Baseline',
  流动性收紧: 'Liquidity squeeze',
  'AI 热潮': 'AI boom',
  避险升温: 'Risk aversion',
  宽松周期: 'Easing cycle',
  冲突升级: 'Escalation',
  突发疫情: 'Pandemic',
  网络中断: 'Network outage',
  滞胀高息: 'Stagflation',
  黄金繁荣: 'Gold rally',
  自定义: 'Custom',
}
const scenarioName = (key: string) => tr(key, scenarioNames[key] ?? 'Custom')
const factorLabels = en
  ? ['Liquidity', 'Geopolitical risk', 'AI demand', 'Interest rates', 'Net fund flows', 'USD strength']
  : ['流动性', '地缘冲突', 'AI 算力需求', '利率', '基金净流入', '美元强度']
const endpoints = en
  ? [
      ['Tighter', 'Looser'],
      ['Easing', 'Escalating'],
      ['Cooling', 'Surging'],
      ['Cuts', 'Hikes'],
      ['Outflows', 'Inflows'],
      ['Weaker', 'Stronger'],
    ]
  : [
      ['收紧', '宽松'],
      ['缓和', '升级'],
      ['降温', '激增'],
      ['降息', '加息'],
      ['赎回', '申购'],
      ['走弱', '走强'],
    ]
const periodNames = {
  '24H': tr('短时冲击', 'Initial shock'),
  '30D': tr('持续传导', 'Follow-through'),
  '1Y': tr('长期重估', 'Long-term repricing'),
}

function savePoster(title: string, stamp: string, params: string[], summary: string, rows: Result[]) {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 510 + rows.length * 66
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error()
  const light = '#eef5fb',
    muted = '#a8b6c7',
    mint = '#55e6bb',
    rose = '#ff869a'
  ctx.fillStyle = '#0d141c'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const write = (
    content: string,
    x: number,
    y: number,
    size: number,
    color = light,
    right = false,
    max = 950,
  ) => {
    ctx.fillStyle = color
    ctx.font =
      (size > 33 ? '650' : '500') + ' ' + size + 'px Figtree, "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.textAlign = right ? 'right' : 'left'
    ctx.fillText(content, x, y, max)
  }
  write(tr('Asset Bubble     /     压力测试', 'Asset Bubble     /     Stress test'), 58, 76, 31, mint)
  write(title, 58, 156, 46)
  write(stamp, 58, 211, 26, muted)
  params.forEach((v, i) => write(v, 58 + (i % 3) * 324, 272 + Math.floor(i / 3) * 44, 26, light, false, 313))
  write(summary, 58, 383, 32)
  rows.forEach(({ a, change, projected }, i) => {
    const y = 452 + i * 66
    ctx.fillStyle = '#2c3948'
    ctx.fillRect(58, y - 43, 964, 1)
    write(a.id, 58, y, 27, light, false, 272)
    write(price(a), 562, y, 25, muted, true, 245)
    write(price(a, projected), 846, y, 25, light, true, 270)
    write(pct(change), 1022, y, 27, change > 0 ? mint : change < 0 ? rose : muted, true, 162)
  })
  write(
    tr(
      '依次为标的、起始报价、假设报价、假设变动。仅作情景演示，不构成预测。',
      'Asset   /   Starting quote   /   Scenario quote   /   Change. For illustration only.',
    ),
    58,
    canvas.height - 42,
    24,
    muted,
  )
  const anchor = document.createElement('a')
  anchor.href = canvas.toDataURL('image/png')
  anchor.download = tr('Asset-Bubble-情景推演.png', 'Asset-Bubble-Scenario.png')
  anchor.click()
}

export function Scenario({ assets, stars, simulated, open, holdings = [] }: Props) {
  const [period, setPeriod] = useState<StressPeriod>('30D')
  const [onlyBursts, filterBursts] = useState(false)
  const [feedback, notify] = useState('')
  const [manual, showManual] = useState('')
  const [values, setValues] = useState(presets['AI 热潮'])
  const [scope, setScope] = useState('all')
  const [text, setText] = useState('')
  const [message, setMessage] = useState('')
  const [enabled, setEnabled] = useState(false)
  const [ai, setAi] = useState(false)
  const [busy, setBusy] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    if (demoBuild) return
    fetch('/api/scenario', { signal: controller.signal })
      .then((r) => r.json())
      .then((info) => setEnabled(info.enabled === true))
      .catch(() => setEnabled(false))
    return () => {
      controller.abort()
      request.current?.abort()
    }
  }, [])
  function cancel() {
    request.current?.abort()
    setBusy(false)
    setMessage('')
  }
  const active =
    Object.entries(scenarios).find(([, preset]) => preset.every((v, i) => v === values[i]))?.[0] ?? '自定义'
  const all = assets.map((a) => project(a, values, period))
  const portfolio = portfolioImpact(all, holdings)
  const basket = sample(all, scope, stars)
  const stats = summarize(basket)
  const results = onlyBursts ? basket.filter((row) => row.change <= -threshold) : basket
  const strongest = values.reduce((best, val, i) => (Math.abs(val) > Math.abs(values[best]) ? i : best), 0)
  const summary = basket.length
    ? en
      ? [
          basket.length + (basket.length === 1 ? ' asset' : ' assets'),
          'Equal weight ' + pct(stats.avg),
          stats.up + ' up',
          stats.down + ' down',
          stats.stress + (stats.stress === 1 ? ' crash' : ' crashes'),
        ].join('  ·  ')
      : basket.length +
        ' 项等权影响 ' +
        pct(stats.avg) +
        '　上涨 ' +
        stats.up +
        '　下跌 ' +
        stats.down +
        '　爆破 ' +
        stats.stress
    : tr('暂无样本', 'No sample')
  const params = factorLabels.map((name, i) => name + ' ' + signed(values[i]))
  const stamp =
    (simulated
      ? tr('本地模拟报价', 'Simulated prices')
      : tr('公开报价，可能延迟', 'Online quotes may be delayed')) +
    ' · ' +
    new Date().toLocaleString(locale) +
    tr(' · 情景假设', ' · Hypothetical scenario')
  const title = scenarioName(active) + ' · ' + period + ' ' + periodNames[period] + ' · ' + markets[scope]
  const explanation =
    values[strongest] === 0
      ? tr('基准情景保持所有报价不变。', 'The baseline leaves all quotes unchanged.')
      : en
        ? [
            factorLabels[strongest] + ' has the largest input (' + signed(values[strongest]) + ').',
            stats.leaders.length
              ? stats.leaders[0].a.id + ' leads the sample at ' + pct(stats.leaders[0].change) + '.'
              : '',
            stats.laggards.length
              ? stats.laggards[0].a.id + ' falls the most at ' + pct(stats.laggards[0].change) + '.'
              : '',
          ]
            .filter(Boolean)
            .join(' ')
        : factorLabels[strongest] +
          '是本轮强度最高的假设（' +
          signed(values[strongest]) +
          '）。' +
          (stats.leaders.length
            ? '样本中 ' + stats.leaders[0].a.id + ' 涨幅最大，变化 ' + pct(stats.leaders[0].change) + '。'
            : '') +
          (stats.laggards.length
            ? stats.laggards[0].a.id + ' 跌幅最大，变化 ' + pct(stats.laggards[0].change) + '。'
            : '')
  function share() {
    const text = [
      'Asset Bubble · ' + title,
      stamp,
      params.join(tr('，', ', ')),
      summary,
      explanation,
      ...basket.map(
        ({ a, change, projected }) => a.id + ' ' + price(a) + ' → ' + price(a, projected) + ' ' + pct(change),
      ),
      tr(
        '本地压力测试，非预测。未包含持仓。',
        'This hypothetical stress test excludes your holdings. It does not forecast returns.',
      ),
    ].join('\n')
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        notify(tr('已复制完整样本推演。', 'Copied the full scenario sample.'))
        showManual('')
      })
      .catch(() => {
        showManual(text)
        notify(tr('请手动复制推演内容。', 'Select and copy the scenario text below.'))
      })
    if (!navigator.clipboard) {
      showManual(text)
      notify(tr('请手动复制推演内容。', 'Select and copy the scenario text below.'))
    }
  }
  useEffect(() => {
    notify('')
    showManual('')
  }, [values, period, scope])
  const apply = (next: number[]) => {
    cancel()
    setValues(next)
    setText('')
  }
  async function interpret() {
    if (!text.trim() || busy) return
    let prefix = ''
    if (ai) {
      const controller = new AbortController()
      request.current = controller
      setBusy(true)
      setMessage(tr('本机模型正在解读情景…', 'The local model is interpreting your scenario…'))
      try {
        const response = await fetch('/api/scenario', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept-Language': locale },
          body: JSON.stringify({ text }),
          signal: controller.signal,
        })
        if (!response.ok) throw Error()
        const parsed = await response.json()
        if (controller.signal.aborted) return
        setValues(parsed.values)
        setMessage(tr('本机 AI 解读 · ', 'Local AI · ') + parsed.explanation)
        return
      } catch {
        if (controller.signal.aborted) return
        prefix = tr('本机模型不可用，改用规则解析。', 'Local model unavailable. Using keyword rules. ')
      } finally {
        if (!controller.signal.aborted) setBusy(false)
      }
    }
    const { values: parsed, understood, ignored } = parseScenario(text)
    if (!understood.length) {
      setMessage(
        prefix +
          tr(
            '未识别出变化方向。每个短句写一个因素，例如“利率上升，基金流出”。',
            'Include one factor and direction per phrase, for example “Rates rise, funds see outflows”.',
          ),
      )
      return
    }
    setValues(parsed)
    const mapped = understood.map((i) => factorLabels[i] + ' ' + signed(parsed[i])).join(tr('、', ', '))
    setMessage(
      en
        ? prefix +
            'Applied ' +
            mapped +
            '. Other factors reset to zero.' +
            (ignored.length ? ' Skipped “' + ignored.join('”, “') + '”.' : '')
        : prefix +
            '已应用 ' +
            mapped +
            '，其余归零。' +
            (ignored.length ? '未识别“' + ignored.join('、') + '”。' : ''),
    )
  }

  return (
    <div className="scn-root">
      <div className="scn-bar">
        <SegmentedControl
          label={tr('推演周期', 'Scenario horizon')}
          value={period}
          onChange={(v) => setPeriod(v as StressPeriod)}
        >
          {(Object.keys(periodNames) as StressPeriod[]).map((k) => (
            <SegmentedControlItem key={k} label={k} value={k} />
          ))}
        </SegmentedControl>
        <span className="scn-note">
          {periodNames[period]} ·{' '}
          {simulated ? tr('模拟报价', 'Simulated prices') : tr('公开报价', 'Online quotes')} ·{' '}
          {tr('非预测', 'Hypothetical')}
        </span>
        <div className="scn-actions">
          <Button
            variant="ghost"
            icon={<RotateCcw size={15} />}
            label={tr('重置', 'Reset')}
            onClick={() => {
              apply(presets.基准)
              filterBursts(false)
            }}
          />
          <Button
            variant="ghost"
            icon={<Copy size={15} />}
            label={tr('复制推演', 'Copy')}
            isDisabled={!basket.length}
            onClick={share}
          />
          <Button
            icon={<Download size={15} />}
            label={tr('导出海报', 'Export PNG')}
            isDisabled={!basket.length}
            onClick={() => {
              try {
                savePoster(title, stamp, params, summary, basket)
                notify(tr('已生成完整样本海报。', 'Exported the full sample.'))
              } catch {
                notify(tr('海报生成失败，请改用复制推演。', 'Could not export the image. Use Copy instead.'))
              }
            }}
          />
        </div>
      </div>
      <div className="scn-response" role="status">
        {feedback && feedback + tr(' 分享内容不含持仓。', ' Your holdings are excluded.')}
      </div>
      {manual && (
        <textarea
          className="scn-copy"
          aria-label={tr('推演内容', 'Scenario text')}
          readOnly
          value={manual}
          onFocus={(e) => e.currentTarget.select()}
        />
      )}
      <div className="scn-choices">
        {Object.entries(scenarios)
          .filter(([k]) => k !== '基准')
          .map(([name, preset]) => (
            <button type="button" key={name} aria-pressed={active === name} onClick={() => apply(preset)}>
              {scenarioName(name)}
            </button>
          ))}
        <Button
          variant="ghost"
          label={tr('随机情景', 'Randomize')}
          icon={<Shuffle size={15} />}
          onClick={() => apply(randomFactors())}
        />
      </div>
      {enabled && (
        <div className="scn-ai">
          <Switch
            label={tr('用本机 AI 解读输入', 'Use local AI to interpret text')}
            value={ai}
            onChange={(v) => {
              cancel()
              setAi(v)
            }}
          />
          <small>
            {tr(
              '仅提交下方文字，模型只调整参数。推演结果不构成投资建议。',
              'Only your text goes to the local model. It sets the inputs. Results are illustrative only.',
            )}
          </small>
        </div>
      )}
      <form
        className="scn-input"
        onSubmit={(e) => {
          e.preventDefault()
          interpret()
        }}
      >
        <TextInput
          label={tr('用文字描述情景', 'Describe your scenario')}
          isLabelHidden
          placeholder={tr('例如，美元走强，AI 需求下降…', 'Try “USD rises, AI demand falls”…')}
          htmlName="scenario"
          autoComplete="off"
          width="100%"
          value={text}
          onChange={(v) => {
            cancel()
            setText(v.slice(0, 500))
          }}
        />
        <Button isLoading={busy} label={tr('应用情景', 'Apply')} type="submit" isDisabled={!text.trim()} />
      </form>
      <div className="scn-response" role="status">
        {message}
      </div>
      <div className="scn-interpret">
        <strong>{scenarioName(active)}</strong>
        <span>{explanation}</span>
      </div>
      <div className="scn-columns">
        <section className="scn-factors" aria-label={tr('宏观因素', 'Macro factors')}>
          <div className="scn-sliders">
            {factorLabels.map((name, index) => (
              <div key={name}>
                <Slider
                  label={name}
                  width="100%"
                  min={-100}
                  max={100}
                  step={1}
                  valueDisplay="text"
                  formatValue={signed}
                  value={values[index]}
                  onChange={(v: number) => {
                    cancel()
                    setValues((prev) => prev.map((n, i) => (i === index ? v : n)))
                  }}
                />
                <div className="scn-ends">
                  <span>{endpoints[index][0]}</span>
                  <span>{endpoints[index][1]}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="scn-book">
            <h3>{tr('持仓试算', 'Portfolio impact')}</h3>
            {portfolio.positions.length ? (
              <>
                <strong className={sign(portfolio.change)}>{pct(portfolio.change)}</strong>
                <dl>
                  <div>
                    <dt>{tr('当前估值', 'Current value')}</dt>
                    <dd>${fmt(portfolio.now)}</dd>
                  </div>
                  <div>
                    <dt>{tr('假设估值', 'Scenario value')}</dt>
                    <dd>${fmt(portfolio.after)}</dd>
                  </div>
                  <div>
                    <dt>{tr('估值变动', 'Value change')}</dt>
                    <dd className={sign(portfolio.change)}>
                      {portfolio.after >= portfolio.now ? '+' : '−'}$
                      {fmt(Math.abs(portfolio.after - portfolio.now))}
                    </dd>
                  </div>
                </dl>
                <details>
                  <summary>
                    {en
                      ? 'View positions (' + portfolio.positions.length + ')'
                      : '查看 ' + portfolio.positions.length + ' 项持仓'}
                  </summary>
                  {portfolio.positions.map(({ id, change }) => (
                    <button key={id} onClick={() => open(id)}>
                      <span>{id}</span>
                      <span className={sign(change)}>{pct(change)}</span>
                    </button>
                  ))}
                </details>
              </>
            ) : (
              <p className="scn-note">
                {tr(
                  '暂无可计入的持仓。可在「持仓」添加美元计价的标的。',
                  'No eligible positions. Add a USD-priced asset in Holdings.',
                )}
              </p>
            )}
            {portfolio.omitted > 0 && (
              <p className="scn-note">
                {portfolio.omitted}
                {tr(' 项缺少可比的美元报价，已排除。', ' excluded due to missing or mismatched USD quotes.')}
              </p>
            )}
          </div>
        </section>
        <section className="scn-result" aria-label={tr('推演结果', 'Scenario results')}>
          <div className="scn-stats">
            <label>
              <span>{tr('范围', 'Market')}</span>
              <select
                aria-label={tr('推演资产范围', 'Scenario market')}
                value={scope}
                onChange={(e) => setScope(e.target.value)}
              >
                {Object.entries(markets).map(([key, label]) => (
                  <option value={key} key={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <span>
              {en ? 'Equal-weight change (' + basket.length + ')' : basket.length + ' 项等权影响'}{' '}
              <strong className={sign(stats.avg)}>{pct(stats.avg)}</strong>
            </span>
          </div>
          <div className="scn-breadth">
            <span>
              {tr('上涨', 'Up')} {stats.up} · {tr('下跌', 'Down')} {stats.down} · {tr('持平', 'Flat')}{' '}
              {basket.length - stats.up - stats.down}
            </span>
            <span>
              {tr('急涨', 'Surges')} {stats.surge}
            </span>
            <span>
              {tr('压力幅度', 'RMS move')} {stats.dispersion == null ? '—' : fmt(stats.dispersion) + '%'}
            </span>
            <span>
              {tr('情景情绪', 'Sentiment')} {stats.mood ?? '—'} / 100
            </span>
            <button aria-pressed={onlyBursts} onClick={() => filterBursts((v) => !v)}>
              {tr('仅看爆破', 'Crashes only')} {stats.stress}
            </button>
          </div>
          {!results.length ? (
            <p className="scn-empty">
              {onlyBursts
                ? tr('当前样本没有跌幅达到 ', 'No asset in this sample falls by ') +
                  threshold +
                  tr(
                    '% 的标的，可关闭「仅看爆破」。',
                    '% or more. Turn off “Crashes only” to see all assets.',
                  )
                : scope === 'star'
                  ? tr(
                      '暂无可用的自选资产，可先在资产详情中加星。',
                      'Your watchlist has no available quotes. Star an asset in its details to add it.',
                    )
                  : tr('该市场暂无报价，请切换范围。', 'No quotes for this market. Choose another market.')}
            </p>
          ) : (
            <div className="scn-spheres">
              {results.map(({ a, change, projected: amount }) => {
                const projected = price(a, amount)
                const flag =
                  change >= threshold ? tr('急涨', 'Surge') : change <= -threshold ? tr('爆破', 'Crash') : ''
                const hint =
                  a.id + ' ' + flag + ' ' + pct(change) + tr('，假设报价 ', ', scenario quote ') + projected
                return (
                  <button
                    key={a.id}
                    className={'scn-orb scn-' + sign(change) + (flag ? ' scn-exception' : '')}
                    aria-label={hint}
                    title={hint}
                    onClick={() => open(a.id)}
                  >
                    {flag && <em>{flag}</em>}
                    <small>{kinds[a.kind]}</small>
                    <span>{a.id.replace('-PERP', '·P')}</span>
                    <b>{pct(change)}</b>
                    <small className="scn-amount">{projected.replace(' USDT', '₮')}</small>
                  </button>
                )
              })}
            </div>
          )}
          {!!basket.length && (
            <div className="scn-ranking">
              {[1, -1].map((direction) => {
                const top = direction > 0 ? stats.leaders : stats.laggards
                return (
                  <div key={direction}>
                    <h3>{direction > 0 ? tr('涨幅前三', 'Top gainers') : tr('跌幅前三', 'Top losers')}</h3>
                    {top.length ? (
                      top.map(({ a, change }) => (
                        <button key={a.id} onClick={() => open(a.id)}>
                          <span>{a.id}</span>
                          <b className={sign(change)}>{pct(change)}</b>
                        </button>
                      ))
                    ) : (
                      <p>{direction > 0 ? tr('无上涨标的', 'No gainers') : tr('无下跌标的', 'No losers')}</p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
          <p className="scn-note">
            {en
              ? 'Bubbles show scenario quotes. Select one to see the original quote. Moves of ±' +
                threshold +
                '% or more are marked as surges or crashes. Totals and exports include the full sample.'
              : '气泡显示假设报价，点击查看基础行情。变动达到 ±' +
                threshold +
                '% 时标记急涨或爆破。统计与导出使用完整样本。'}
          </p>
        </section>
      </div>
      <details className="scn-math">
        <summary>{tr('查看规则、样本与因子系数', 'Method, sample and factor coefficients')}</summary>
        {en ? (
          <>
            <p>
              We sample up to 24 assets, taking turns across asset classes in descending order of preset size
              within each class. For each asset, multiply the six inputs by their coefficients below, add the
              products and divide by 100. Scale that percentage by the selected horizon (24H ×{' '}
              {horizonScale['24H']}, 30D × 1, 1Y × {horizonScale['1Y']}). We cap losses at 99.99%.
              Equal-weight change is the mean of all sample changes. RMS move is their root mean square.
              Sentiment is 50 plus 50 times the difference between gainers and losers divided by sample size.
              This is a local measure, independent of VIX and the Fear &amp; Greed Index. Bond changes track
              relative changes in yields.
            </p>
            <p>
              Separate changes with commas. Keyword rules assign a magnitude of 25 for slight changes, 60 by
              default and 90 for sharp changes. The direction sets the sign. Unmentioned factors reset to
              zero. Coefficients and time multipliers are hypothetical and include a simplified option
              multiplier. Expiry and trading costs are excluded. Pandemic and network outage scenarios use the
              same six factors. Portfolio values use quote times quantity for every eligible holding,
              independent of the sample or purchase cost. Options use one quoted unit.
            </p>
          </>
        ) : (
          <>
            <p>
              按各类资产的预设规模从大到小轮流取样，最多 24
              项。每项影响（%）为六个因子强度分别乘下表系数、相加后除以 100，再乘以周期倍率（24H ×
              {horizonScale['24H']}、30D ×1、1Y ×{horizonScale['1Y']}），最低为
              −99.99%。等权影响取所示百分比的算术平均。压力幅度为样本变动的均方根。情景情绪为 50 加 50
              乘以涨跌家数之差再除以样本数。这些局部指标与市场
              VIX、恐惧贪婪指数口径不同。债券按收益率相对变化计算，不代表债券价格回报。
            </p>
            <p>
              规则模式下用逗号分隔因素。小幅、一般和大幅按 25、60 和 90
              计，方向取正负，未提及的因素归零。系数为情景假设，已计入期权的简化倍率，各周期为固定参数的压力倍率，未计入合约到期或交易成本。疫情和网络中断通过六项参数间接建模。持仓试算使用所有可比持仓的报价乘数量，期权按报价单位计算，不随样本范围变化，也不按买入成本计算。
            </p>
          </>
        )}
        {!!basket.length && (
          <div
            className="scn-scroll"
            role="region"
            aria-label={tr('各标的因子系数', 'Factor coefficients by asset')}
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">{tr('标的', 'Asset')}</th>
                  {factorLabels.map((name) => (
                    <th key={name} scope="col">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {basket.map(({ a }) => (
                  <tr key={a.id}>
                    <th scope="row">{a.id}</th>
                    {factors.map((f, i) => (
                      <td key={f}>
                        {stress(
                          a,
                          factors.map((_, j) => (i === j ? 100 : 0)),
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </details>
    </div>
  )
}
