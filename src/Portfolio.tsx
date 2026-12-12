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
    setBanner({ mode, text: (simulated ? '模拟预警 · ' : '行情预警 · ') + text })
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
      notify(events[0].text + (events.length > 1 ? ' 等 ' + events.length + ' 条' : ''), ledger.sound)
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
      notify('测试通知，未使用实际报价', ledger.sound)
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
      标的
      <select aria-label="标的" value={selected} onChange={(e) => set(e.target.value)}>
        {rows.map((a) => (
          <option key={a.id} value={a.id}>
            {a.id} · {a.name}
            {a.expiry ? ' ' + a.expiry : ''}
          </option>
        ))}
        {!selected && (
          <option value="" disabled>
            暂无可用标的，请重新选择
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
  function submit(e: FormEvent) {
    e.preventDefault()
    const quantity = Number(qty),
      avg = cost.trim() ? Number(cost) : (selected?.cost ?? a?.price)
    if (!a || !avg || !validAmount(quantity) || !validAmount(avg)) {
      setFeedback('数量和成本均须为正数。')
      return
    }
    const next = { id: a.id, quantity, cost: avg, expiry: a.expiry }
    book.update({ positions: [next, ...book.entries.filter((h) => !sameContract(h, a))] })
    setQty(String(quantity))
    setCost(String(avg))
    setFeedback(a.id + ' 持仓已更新')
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
          持仓市值 · USD<strong>{priced ? usd(total) : '—'}</strong>
        </div>
        <div>
          24H 浮动盈亏<strong>{comparable ? difference(dailyValue, previous) : '—'}</strong>
        </div>
        <div>
          累计盈亏<strong>{priced ? difference(total, invested) : '—'}</strong>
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
      {priced < rows.length && <p>未报价或已换月的 {rows.length - priced} 项不计入市值及收益。</p>}
      {priced > comparable && <p>有 {priced - comparable} 项缺少 24H 基准，未计入该周期盈亏。</p>}
      <form onSubmit={submit} className="pf-form">
        {chooseAsset(available, a?.id ?? '', pick)}
        <label>
          数量{a ? ' · ' + holdingUnit(a) : ''}
          <input
            name="quantity"
            ref={first}
            required
            type="number"
            min="0"
            step="any"
            placeholder="例如 10"
            inputMode="decimal"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </label>
        <label>
          平均成本 · USD
          <input
            name="cost"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            placeholder={selected ? String(selected.cost) : '按最新价'}
            value={cost}
            onChange={(e) => setCost(e.target.value)}
          />
        </label>
        <Button
          type="submit"
          isDisabled={!a}
          icon={selected ? <Check /> : <Plus />}
          label={selected ? '更新持仓' : '加入持仓'}
        />
      </form>
      <div className="pf-hint">
        {a && (
          <span>
            {a.id} 最新价 {price(a)}。
            {a.kind === 'option' ? '期权按标的份数录入，请先按合约实际乘数换算。' : ''}
          </span>
        )}
        仅计美元直接报价的多头头寸，成本留空时沿用原成本或按最新价建仓。未计费用、分红或交易时间差。
      </div>
      {feedback && <p role="status">{feedback}</p>}
      <div className="pf-line">
        <h3>我的持仓 · {rows.length}</h3>
        {onViewHoldings && (
          <Button label="持仓气泡" icon={<Bubbles />} isDisabled={!priced} onClick={onViewHoldings} />
        )}
        {!!rows.length && <Button label="清空持仓" variant="ghost" onClick={() => remove()} />}
      </div>
      {!!undo.length && (
        <div className="pf-line" role="status">
          已移除 {undo.length} 项
          <Button
            label="撤销"
            onClick={() => {
              book.update({ positions: [...book.entries, ...undo] })
              setUndo([])
            }}
          />
        </div>
      )}
      {!rows.length ? (
        <p>还没有持仓。选择标的并填写数量，即可跟踪组合盈亏。</p>
      ) : (
        <div className="pf-list">
          <div className="pf-holding pf-legend" aria-hidden="true">
            <span>标的</span>
            <span>数量 / 成本</span>
            <span>估值 / 权重</span>
            <span>24H / 累计盈亏</span>
            <span>操作</span>
          </div>
          {rows.map(({ a, h, value, cost, previous }) => (
            <div className="pf-holding" key={h.id + h.expiry}>
              <button className="pf-id" disabled={!a} onClick={() => open(h.id)}>
                {a && <Mark a={a} />}
                <span>
                  <b>{h.id}</b>
                  <small>{h.expiry ?? a?.name ?? '暂无报价'}</small>
                </span>
              </button>
              <span>
                {h.quantity} {a ? holdingUnit(a) : ''}
                <small>成本 {usd(h.cost)}</small>
              </span>
              <span>
                {value == null ? '暂无报价' : usd(value)}
                <small>权重 {value == null ? '—' : fmt((value / total) * 100, 1) + '%'}</small>
              </span>
              <span>
                <span className="pf-mobile-label">24H </span>
                {value != null && previous != null ? difference(value, previous) : '—'}
                <small>累计 {value != null ? difference(value, cost) : '—'}</small>
              </span>
              <div className="pf-actions">
                <Action
                  label={'编辑 ' + h.id}
                  disabled={!a}
                  icon={<Pencil />}
                  run={() => {
                    pick(h.id)
                    first.current?.focus()
                  }}
                />
                <Action label={'移除 ' + h.id} icon={<Trash2 />} run={() => remove(h)} />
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
    ? '分'
    : !isPrice(kind) || a?.kind === 'bond'
      ? '%'
      : a?.id === 'DXY'
        ? '点'
        : (a?.currency ?? a?.id.split('/')[1] ?? 'USD')
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!target.trim() || !validTarget(kind, Number(target)) || (!isIndex && !a)) {
      setHint('请检查阈值和标的。')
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
    setHint('已添加监控规则')
    setTarget('')
    setNote('')
    setUndo({})
  }
  return (
    <>
      <div className="pf-line">
        <h3>
          监控中 {book.activeCount} / {rules.length}
        </h3>
        <Switch
          label="提示音"
          value={sound}
          onChange={(v) => {
            if (v) book.unlock()
            book.update({ sound: v })
          }}
        />
        <Button
          label="测试通知"
          icon={<BellRing />}
          onClick={() => {
            book.test()
            setHint('已发送本机测试通知')
          }}
        />
      </div>
      <p>
        页面打开时随行情检查。首次满足条件即触发，离开后再次进入才能重新触发，每条规则冷却 5
        分钟。缺失值不触发。
      </p>
      <form className="pf-form pf-ruleform" onSubmit={submit}>
        <label>
          触发条件
          <select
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
          阈值 · {suffix}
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
            placeholder={kind === 'fall' ? '-5' : '阈值'}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
          />
        </label>
        <label>
          备注
          <input
            name="note"
            maxLength={60}
            autoComplete="off"
            placeholder="选填"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <Button icon={<Plus />} type="submit" label="添加规则" isDisabled={!isIndex && !a} />
      </form>
      <div className="pf-line">
        <span>
          当前 {displayValue(kind, metric, a)}
          {metric == null ? ' · 暂无数据' : ''}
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
          已移除{undo.rules ? '规则' : '触发记录'}
          <Button
            label="撤销"
            onClick={() => {
              if (undo.rules) book.update({ rules: [...rules, ...undo.rules] })
              else book.update({ events: [...events, ...(undo.events ?? [])].slice(0, 80) })
              setUndo({})
            }}
          />
        </div>
      )}
      <div className="pf-list">
        {!rules.length && <p>没有预警规则。设置一个价格或涨跌幅阈值开始监控。</p>}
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
                  当前 {displayValue(rule.condition, readRule(rule, assets, mood), item)}
                  {rule.note ? ' · ' + rule.note : ''}
                </small>
              </div>
              <Switch
                label={'启用 ' + rule.id + ' ' + conditions[rule.condition]}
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
                label={'删除规则 ' + rule.id}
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
        <h3>近期触发 · {events.length}</h3>
        {!!events.length && (
          <Button
            label="清空记录"
            variant="ghost"
            onClick={() => {
              setUndo({ events })
              book.update({ events: [] })
            }}
          />
        )}
      </div>
      {!events.length ? (
        <p>还没有触发记录。</p>
      ) : (
        events.map((event, i) => (
          <div className="pf-event" key={event.at + '-' + i}>
            <time dateTime={new Date(event.at).toISOString()}>
              {new Date(event.at).toLocaleString('zh-CN', { hour12: false })}
            </time>
            {event.text}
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
        {simulated ? '模拟行情' : book.stale ? '缓存行情，暂停检查预警' : '联网报价，可能延迟'} ·{' '}
        {demoBuild
          ? '试用记录保留到页面刷新，请勿填写真实持仓'
          : book.storageError
            ? '浏览器存储不可用，仅本次页面有效'
            : '保存在本机浏览器，联网与模拟记录分开'}
        。
      </div>
      {!book.monitor ? (
        <p role="status">正在连接或数据暂不可用。可在行情设置中手动选择模拟模式。</p>
      ) : mode === 'holdings' ? (
        <Holdings key={String(simulated)} {...props} />
      ) : (
        <Alerts key={String(simulated)} {...props} />
      )}
    </div>
  )
}
