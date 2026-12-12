import { locale, tr } from './lang.ts'
import { demoBuild, readLocal, writeLocal } from './runtime.ts'
import { useState, useEffect, useRef, type FormEvent } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Switch } from '@astryxdesign/core/Switch'
import { BellRing, Pencil, Trash2, Check, Plus, Bubbles } from 'lucide-react'
import { Action, Delta, Mark } from './common.tsx'
import { type Asset, fmt, kinds, price, sentiment, sign } from './data.ts'
import {
  conditions,
  decodeLedger,
  displayValue,
  evaluateRules,
  eventText,
  holdingUnit,
  isMood,
  isPrice,
  readRule,
  sameContract,
  summarize,
  validAmount,
  validTarget,
  type Condition,
  type Holding,
  type Rule,
  type Ledger,
} from './portfolioModel.ts'
import './portfolio.css'

const names = ['ab:holdings-public', 'ab:holdings-demo']
function read(key: string) {
  try {
    return decodeLedger(readLocal(key))
  } catch {
    return decodeLedger(null)
  }
}
export function usePortfolio(assets: Asset[], simulated: boolean, monitor = true, stale = false) {
  const [books, setBooks] = useState(() => names.map(read))
  const [storageError, setStorageError] = useState(false)
  const [banner, setBanner] = useState({ mode: -1, text: '' })
  const audio = useRef<AudioContext | null>(null)
  const mode = simulated ? 1 : 0
  const ledger = books[mode]
  function update(patch: Partial<Ledger>) {
    setBooks((current) => current.map((b, i) => (i === mode ? { ...b, ...patch } : b)))
  }
  function notify(text: string, sound: boolean) {
    setBanner({
      mode,
      text: (simulated ? tr('模拟预警 · ', 'Demo alert · ') : tr('行情预警 · ', 'Market alert · ')) + text,
    })
    const ctx = audio.current
    if (!sound || !ctx || ctx.state !== 'running') return
    const tone = ctx.createOscillator(),
      gain = ctx.createGain()
    tone.frequency.value = 720
    gain.gain.value = 0.08
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3)
    tone.connect(gain).connect(ctx.destination)
    tone.start()
    tone.stop(ctx.currentTime + 0.32)
  }
  function unlock() {
    if (!window.AudioContext) return
    audio.current ??= new AudioContext()
    void audio.current.resume().catch(() => {})
  }
  useEffect(() => {
    try {
      writeLocal(names[mode], JSON.stringify(ledger))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }, [mode, ledger])
  useEffect(() => {
    if (!monitor || stale || !ledger.rules.length) return
    const { rules, events } = evaluateRules(ledger.rules, assets, Date.now())
    if (rules === ledger.rules) return
    update({ rules, events: [...events, ...ledger.events].slice(0, 80) })
    if (events.length)
      notify(
        events[0].text +
          (events.length > 1
            ? tr(' 等 ' + events.length + ' 条', ' (+' + (events.length - 1) + ' more)')
            : ''),
        ledger.sound,
      )
  }, [assets, ledger, monitor, stale])
  useEffect(() => {
    if (!ledger.sound) return
    window.addEventListener('pointerdown', unlock, { once: true })
    return () => window.removeEventListener('pointerdown', unlock)
  }, [ledger.sound])
  useEffect(
    () => () => {
      void audio.current?.close()
      audio.current = null
    },
    [],
  )
  const holdings = ledger.positions.filter((h) => assets.some((a) => sameContract(h, a) && holdingUnit(a)))
  return {
    holdings,
    stale,
    entries: ledger.positions,
    activeCount: ledger.rules.filter((r) => r.enabled).length,
    notice: mode === banner.mode ? banner.text : '',
    dismiss: () => setBanner({ mode: -1, text: '' }),
    ledger,
    update,
    storageError,
    monitor,
    unlock,
    test: () => {
      if (ledger.sound) unlock()
      notify(tr('测试通知，未使用实际报价', 'Test alert. No market data was used.'), ledger.sound)
    },
  }
}
type Props = {
  mode: 'holdings' | 'alerts'
  assets: Asset[]
  simulated: boolean
  book: ReturnType<typeof usePortfolio>
  open: (id: string) => void
  onViewHoldings?: () => void
}

function usd(value: number) {
  const amount = Math.abs(value)
  return (value < 0 ? '−' : '') + '$' + fmt(amount, amount > 0 && amount < 0.01 ? 8 : 2)
}
function difference(value: number, cost: number) {
  const delta = value - cost
  return (
    <span className={sign(delta)}>
      {delta > 0 ? '+' : ''}
      {usd(delta)} <Delta v={cost > 0 ? (delta / cost) * 100 : undefined} />
    </span>
  )
}
function chooseAsset(rows: Asset[], selected: string, set: (id: string) => void) {
  return (
    <label>
      {tr('标的', 'Asset')}
      <select
        name="asset"
        aria-label={tr('标的', 'Asset')}
        value={selected}
        onChange={(e) => set(e.target.value)}
      >
        {rows.map((a) => (
          <option key={a.id} value={a.id}>
            {a.id} · {a.name}
            {a.expiry ? ' ' + a.expiry : ''}
          </option>
        ))}
        {!selected && (
          <option value="" disabled>
            {tr('暂无可用标的，请重新选择', 'Asset unavailable. Choose another asset.')}
          </option>
        )}
      </select>
    </label>
  )
}

function Holdings({ assets, book, open, onViewHoldings }: Props) {
  const available = assets.filter((a) => holdingUnit(a))
  const [id, setId] = useState(available[0]?.id ?? ''),
    [qty, setQty] = useState(''),
    [cost, setCost] = useState('')
  const [undo, setUndo] = useState<Holding[]>([])
  const [feedback, setFeedback] = useState('')
  const first = useRef<HTMLInputElement>(null)
  const a = id ? available.find((a) => a.id === id) : available[0]
  const selected = a && book.entries.find((h) => sameContract(h, a))
  const {
    total,
    cost: invested,
    previous,
    dailyValue,
    priced,
    comparable,
    rows,
  } = summarize(book.entries, assets)
  const groups = new Map<string, number>()
  for (const { a, value } of rows)
    if (a && value != null) groups.set(a.kind, (groups.get(a.kind) ?? 0) + value)
  function pick(id: string) {
    const asset = available.find((q) => q.id === id)
    const existing = asset && book.entries.find((h) => sameContract(h, asset))
    setId(id)
    setQty(existing ? String(existing.quantity) : '')
    setCost(existing ? String(existing.cost) : '')
    setFeedback('')
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const quantity = Number(qty),
      avg = cost.trim() ? Number(cost) : (selected?.cost ?? a?.price)
    if (!e.currentTarget.checkValidity() || !a || !avg || !validAmount(quantity) || !validAmount(avg)) {
      setFeedback(tr('数量和成本均须为正数。', 'Enter a positive quantity and unit cost.'))
      return
    }
    const next = { id: a.id, quantity, cost: avg, expiry: a.expiry }
    book.update({ positions: [next, ...book.entries.filter((h) => !sameContract(h, a))] })
    setQty(String(quantity))
    setCost(String(avg))
    setFeedback(a.id + tr(' 持仓已更新', ' position saved.'))
    setUndo([])
  }
  function remove(h?: Holding) {
    setUndo(h ? [h] : book.entries)
    book.update({ positions: h ? book.entries.filter((v) => v !== h) : [] })
    setQty('')
    setCost('')
    setFeedback('')
  }
  const palettes = ['var(--accent)', '#7dbbfc', '#e6bc6b', '#bdabf8', '#ff8a9b']
  return (
    <>
      <div className="pf-totals">
        <div>
          {tr('持仓市值 · USD', 'Market value · USD')}
          <strong>{priced ? usd(total) : '—'}</strong>
        </div>
        <div>
          {tr('24H 浮动盈亏', '24h P&L')}
          <strong>{comparable ? difference(dailyValue, previous) : '—'}</strong>
        </div>
        <div>
          {tr('累计盈亏', 'Total P&L')}
          <strong>{priced ? difference(total, invested) : '—'}</strong>
        </div>
      </div>
      {priced > 0 && (
        <div>
          <div className="pf-band" aria-hidden>
            {[...groups].map(([k, v], i) => (
              <i key={k} style={{ width: (v / total) * 100 + '%', background: palettes[i] }} />
            ))}
          </div>
          <div className="pf-distribution">
            {[...groups].map(([k, v], i) => (
              <span key={k}>
                <i style={{ background: palettes[i] }} />
                {kinds[k]} {fmt((v / total) * 100, 1)}%
              </span>
            ))}
          </div>
        </div>
      )}
      {priced < rows.length && (
        <p>
          {tr(
            '未报价或已换月的 ' + (rows.length - priced) + ' 项不计入市值及收益。',
            'Excluded from market value and P&L due to missing quotes or rolled contracts · ' +
              (rows.length - priced),
          )}
        </p>
      )}
      {priced > comparable && (
        <p>
          {tr(
            '有 ' + (priced - comparable) + ' 项缺少 24H 基准，未计入该周期盈亏。',
            'Excluded from 24h P&L due to missing reference prices · ' + (priced - comparable),
          )}
        </p>
      )}
      <form noValidate onSubmit={submit} className="pf-form">
        {chooseAsset(available, a?.id ?? '', pick)}
        <label>
          {tr('数量', 'Quantity')}
          {a ? ' · ' + holdingUnit(a) : ''}
          <input
            name="quantity"
            ref={first}
            required
            type="number"
            min="0"
            step="any"
            placeholder={tr('例如 10', 'e.g. 10')}
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </label>
        <label>
          {tr('平均成本 · USD', 'Avg. cost · USD')}
          <input
            name="cost"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            placeholder={selected ? String(selected.cost) : tr('按最新价', 'Last price')}
            value={cost}
            onChange={(e) => setCost(e.target.value)}
          />
        </label>
        <Button
          type="submit"
          isDisabled={!a}
          icon={selected ? <Check /> : <Plus />}
          label={selected ? tr('更新持仓', 'Update position') : tr('加入持仓', 'Add position')}
        />
      </form>
      <div className="pf-hint">
        {a && (
          <span>
            {a.id} {tr('最新价', 'last price')} {price(a)}
            {tr('。', '. ')}
            {a.kind === 'option'
              ? tr(
                  '期权按标的份数录入，请先按合约实际乘数换算。',
                  'For options, multiply the contract count by the contract multiplier to get the number of units. ',
                )
              : ''}
          </span>
        )}
        {tr(
          '仅计美元直接报价的多头头寸，成本留空时沿用原成本或按最新价建仓。未计费用、分红或交易时间差。',
          'Only long positions quoted in USD are supported. Leave cost blank to keep the existing cost or use the last price for new positions. Calculations exclude fees, dividends and trade timing.',
        )}
      </div>
      {feedback && <p role="status">{feedback}</p>}
      <div className="pf-line">
        <h3>
          {tr('我的持仓 · ', 'Holdings · ')}
          {rows.length}
        </h3>
        {onViewHoldings && (
          <Button
            label={tr('持仓气泡', 'View bubbles')}
            icon={<Bubbles />}
            isDisabled={!priced}
            onClick={onViewHoldings}
          />
        )}
        {!!rows.length && (
          <Button label={tr('清空持仓', 'Clear positions')} variant="ghost" onClick={() => remove()} />
        )}
      </div>
      {!!undo.length && (
        <div className="pf-line" role="status">
          {tr('已移除 ' + undo.length + ' 项', 'Positions removed · ' + undo.length)}
          <Button
            label={tr('撤销', 'Undo')}
            onClick={() => {
              book.update({ positions: [...book.entries, ...undo] })
              setUndo([])
            }}
          />
        </div>
      )}
      {!rows.length ? (
        <p>
          {tr(
            '还没有持仓。选择标的并填写数量，即可跟踪组合盈亏。',
            'Choose an asset and enter a quantity to start tracking your portfolio.',
          )}
        </p>
      ) : (
        <div className="pf-list">
          <div className="pf-holding pf-legend" aria-hidden="true">
            <span>{tr('标的', 'Asset')}</span>
            <span>{tr('数量 / 成本', 'Qty / Cost')}</span>
            <span>{tr('估值 / 权重', 'Value / Weight')}</span>
            <span>{tr('24H / 累计盈亏', '24h / Total P&L')}</span>
            <span>{tr('操作', 'Actions')}</span>
          </div>
          {rows.map(({ a, h, value, cost, previous }) => (
            <div className="pf-holding" key={h.id + h.expiry}>
              <button className="pf-id" disabled={!a} onClick={() => open(h.id)}>
                {a && <Mark a={a} />}
                <span>
                  <b>{h.id}</b>
                  <small>{h.expiry ?? a?.name ?? tr('暂无报价', 'No quote')}</small>
                </span>
              </button>
              <span>
                {h.quantity.toLocaleString(locale, { maximumSignificantDigits: 15 })}{' '}
                {a ? holdingUnit(a) : ''}
                <small>
                  {tr('成本 ', 'Cost ')}
                  {usd(h.cost)}
                </small>
              </span>
              <span>
                {value == null ? tr('暂无报价', 'No quote') : usd(value)}
                <small>
                  {tr('权重 ', 'Weight ')}
                  {value == null ? '—' : fmt((value / total) * 100, 1) + '%'}
                </small>
              </span>
              <span>
                <span className="pf-mobile-label">{tr('24H ', '24h ')}</span>
                {value != null && previous != null ? difference(value, previous) : '—'}
                <small>
                  {tr('累计 ', 'Total ')}
                  {value != null ? difference(value, cost) : '—'}
                </small>
              </span>
              <div className="pf-actions">
                <Action
                  label={tr('编辑 ', 'Edit ') + h.id}
                  disabled={!a}
                  icon={<Pencil />}
                  run={() => {
                    pick(h.id)
                    first.current?.focus()
                  }}
                />
                <Action label={tr('移除 ', 'Remove ') + h.id} icon={<Trash2 />} run={() => remove(h)} />
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
function Alerts({ assets, book, open }: Props) {
  const { rules, events, sound } = book.ledger
  const [kind, setKind] = useState<Condition>('above')
  const [asset, setAsset] = useState(assets[0]?.id ?? ''),
    [target, setTarget] = useState(''),
    [note, setNote] = useState('')
  const [undo, setUndo] = useState<Partial<Ledger>>({})
  const [hint, setHint] = useState('')
  const mood = sentiment(assets)?.value
  const rows = assets.filter((a) =>
    kind === 'funding' ? a.kind === 'perp' : kind === 'iv' ? a.kind === 'option' : true,
  )
  const a = asset ? rows.find((row) => row.id === asset) : rows[0]
  const isIndex = isMood(kind)
  const metric = readRule({ condition: kind, id: a?.id ?? '', expiry: a?.expiry }, assets, mood)
  const suffix = isIndex
    ? tr('分', 'pts')
    : !isPrice(kind) || a?.kind === 'bond'
      ? '%'
      : a?.id === 'DXY'
        ? tr('点', 'points')
        : (a?.currency ?? a?.id.split('/')[1] ?? 'USD')
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (
      !e.currentTarget.checkValidity() ||
      !target.trim() ||
      !validTarget(kind, Number(target)) ||
      (!isIndex && !a)
    ) {
      setHint(
        isIndex
          ? tr('请输入 0 到 100 之间的阈值。', 'Enter a threshold between 0 and 100.')
          : tr('请检查阈值和标的。', 'Choose an asset and enter a valid threshold.'),
      )
      return
    }
    const rule: Rule = {
      id: isIndex ? 'F&G' : (a?.id ?? ''),
      expiry: isIndex ? undefined : a?.expiry,
      key: crypto.randomUUID(),
      enabled: true,
      condition: kind,
      threshold: Number(target),
      note: note.trim(),
    }
    book.update({ rules: [rule, ...rules] })
    setHint(tr('已添加监控规则', 'Alert added.'))
    setTarget('')
    setNote('')
    setUndo({})
  }
  return (
    <>
      <div className="pf-line">
        <h3>
          {tr('监控中 ', 'Active ')}
          {book.activeCount} / {rules.length}
        </h3>
        <Switch
          label={tr('提示音', 'Sound')}
          value={sound}
          onChange={(v) => {
            if (v) book.unlock()
            book.update({ sound: v })
          }}
        />
        <Button
          label={tr('测试通知', 'Test alert')}
          icon={<BellRing />}
          onClick={() => {
            book.test()
            setHint(tr('已发送本机测试通知', 'Test alert sent on this device.'))
          }}
        />
      </div>
      <p>
        {tr(
          '页面打开时随行情检查。首次满足条件即触发，离开后再次进入才能重新触发，每条规则冷却 5 分钟。缺失值不触发。',
          'Alerts run while this page is open. Each alert fires when its condition is first met. It can fire again after five minutes if the value leaves and re-enters the range. Missing values never trigger alerts.',
        )}
      </p>
      <form
        noValidate
        className={isIndex ? 'pf-form pf-ruleform pf-index-form' : 'pf-form pf-ruleform'}
        onSubmit={submit}
      >
        <label>
          {tr('触发条件', 'Condition')}
          <select
            name="condition"
            aria-label={tr('触发条件', 'Condition')}
            value={kind}
            onChange={(e) => {
              const next = e.target.value as Condition
              setKind(next)
              const candidates = assets.filter((row) =>
                next === 'funding' ? row.kind === 'perp' : next === 'iv' ? row.kind === 'option' : true,
              )
              if (!candidates.some((row) => row.id === asset)) setAsset(candidates[0]?.id ?? '')
              setTarget('')
              setHint('')
            }}
          >
            {Object.entries(conditions).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {!isIndex &&
          chooseAsset(rows, a?.id ?? '', (v) => {
            setAsset(v)
            setTarget('')
            setHint('')
          })}
        <label>
          {tr('阈值 · ', 'Threshold · ')}
          {suffix}
          <input
            name="threshold"
            required
            type="number"
            min={
              isIndex || kind === 'rise' || kind === 'iv' || isPrice(kind)
                ? 0
                : kind === 'fall'
                  ? -100
                  : undefined
            }
            max={isIndex ? 100 : kind === 'fall' ? 0 : undefined}
            inputMode="decimal"
            step="any"
            placeholder={kind === 'fall' ? '-5' : tr('阈值', 'Threshold')}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          />
        </label>
        <label>
          {tr('备注', 'Note')}
          <input
            name="note"
            maxLength={60}
            autoComplete="off"
            placeholder={tr('选填', 'Optional')}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <Button
          icon={<Plus />}
          type="submit"
          label={tr('添加规则', 'Add alert')}
          isDisabled={!isIndex && !a}
        />
      </form>
      <div className="pf-line">
        <span>
          {tr('当前 ', 'Current ')}
          {displayValue(kind, metric, a)}
          {metric == null ? tr(' · 暂无数据', ' · Data unavailable') : ''}
        </span>
        {a &&
          ['above', 'below', 'rise', 'fall'].includes(kind) &&
          [2, 5, 10].map((v) => {
            const n = ['above', 'rise'].includes(kind) ? v : -v
            return (
              <Button
                key={v}
                size="sm"
                label={(n > 0 ? '+' : '') + n + '%'}
                onClick={() =>
                  setTarget(String(isPrice(kind) ? Number((a.price * (1 + n / 100)).toPrecision(8)) : n))
                }
              />
            )
          })}
      </div>
      {hint && <p role="status">{hint}</p>}
      {(undo.rules || undo.events) && (
        <div className="pf-line" role="status">
          {undo.rules ? tr('已移除规则', 'Alert removed.') : tr('已移除触发记录', 'Alert history cleared.')}
          <Button
            label={tr('撤销', 'Undo')}
            onClick={() => {
              if (undo.rules) book.update({ rules: [...rules, ...undo.rules] })
              else book.update({ events: [...events, ...(undo.events ?? [])].slice(0, 80) })
              setUndo({})
            }}
          />
        </div>
      )}
      <div className="pf-list">
        {!rules.length && (
          <p>
            {tr(
              '没有预警规则。设置一个价格或涨跌幅阈值开始监控。',
              'Set a price or percentage threshold to create your first alert.',
            )}
          </p>
        )}
        {rules.map((rule) => {
          const item = assets.find((a) => sameContract(rule, a))
          return (
            <div key={rule.key} className="pf-rule">
              <div>
                <button className="pf-link" disabled={!item} onClick={() => open(rule.id)}>
                  {rule.id}
                  {rule.expiry ? ' · ' + rule.expiry : ''}
                </button>{' '}
                {conditions[rule.condition]} {displayValue(rule.condition, rule.threshold, item)}
                <small>
                  {tr('当前 ', 'Current ')}
                  {displayValue(rule.condition, readRule(rule, assets, mood), item)}
                  {rule.note ? ' · ' + rule.note : ''}
                </small>
              </div>
              <Switch
                label={tr('启用 ', 'Enable ') + rule.id + ' ' + conditions[rule.condition]}
                isLabelHidden
                value={rule.enabled}
                onChange={() =>
                  book.update({
                    rules: rules.map((r) =>
                      r.key === rule.key ? { ...r, enabled: !r.enabled, inside: false } : r,
                    ),
                  })
                }
              />
              <Action
                label={tr('删除规则 ', 'Remove alert for ') + rule.id}
                icon={<Trash2 />}
                run={() => {
                  setUndo({ rules: [rule] })
                  book.update({ rules: rules.filter((r) => r.key !== rule.key) })
                }}
              />
            </div>
          )
        })}
      </div>
      <div className="pf-line">
        <h3>
          {tr('近期触发 · ', 'Recent alerts · ')}
          {events.length}
        </h3>
        {!!events.length && (
          <Button
            label={tr('清空记录', 'Clear history')}
            variant="ghost"
            onClick={() => {
              setUndo({ events })
              book.update({ events: [] })
            }}
          />
        )}
      </div>
      {!events.length ? (
        <p>{tr('还没有触发记录。', 'No alerts triggered yet.')}</p>
      ) : (
        events.map((event, i) => (
          <div className="pf-event" key={event.at + '-' + i}>
            <time dateTime={new Date(event.at).toISOString()}>
              {new Date(event.at).toLocaleString(locale, { hour12: false })}
            </time>
            {eventText(event.text)}
          </div>
        ))
      )}
    </>
  )
}
export function Portfolio(props: Props) {
  const { mode, simulated, book } = props
  return (
    <div className="pf-root">
      <div className="pf-hint">
        {simulated
          ? tr('模拟行情', 'Simulated data')
          : book.stale
            ? tr('缓存行情，暂停检查预警', 'Cached quotes. Alerts paused')
            : tr('联网报价，可能延迟', 'Online quotes may be delayed')}{' '}
        ·{' '}
        {demoBuild
          ? tr(
              '试用记录保留到页面刷新，请勿填写真实持仓',
              'Demo entries reset on refresh. Use sample positions only',
            )
          : book.storageError
            ? tr('浏览器存储不可用，仅本次页面有效', 'Browser storage unavailable. Entries reset on refresh')
            : tr(
                '保存在本机浏览器，联网与模拟记录分开',
                'Saved in this browser. Online and simulated data are kept separate',
              )}
        {tr('。', '.')}
      </div>
      {!book.monitor ? (
        <p role="status">
          {tr(
            '正在连接或数据暂不可用。可在行情设置中手动选择模拟模式。',
            'Waiting for quotes. You can switch to simulated data in market settings.',
          )}
        </p>
      ) : mode === 'holdings' ? (
        <Holdings key={String(simulated)} {...props} />
      ) : (
        <Alerts key={String(simulated)} {...props} />
      )}
    </div>
  )
}
