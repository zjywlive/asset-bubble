import { tr, locale } from './lang.ts'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import { Star } from 'lucide-react'
import { logos, Mark, Spark, Delta } from './common.tsx'
import { movement, pct, price, money, type Asset, type Interval } from './data.ts'
import {
  arrange,
  clamp,
  simulate,
  type Node,
  type Label,
  type Layout,
  type Size,
  type Magnet,
} from './physics.ts'
import {
  amount,
  contour,
  fundingRate,
  labelFor,
  sideCount,
  tone,
  turnover,
  venue,
  type BubbleColor,
} from './bubbleMetrics.ts'
import './bubbles.css'

type FieldProps = {
  rows: Asset[]
  period: Interval
  layout: Layout
  size: Size
  stars: string[]
  shape: string
  labels: string
  paused: boolean
  open: (id: string) => void
  highlight: string | null
  hover: (id: string | null) => void
  colorBy?: BubbleColor
  burstKey?: number
  shuffleKey?: number
  zoom?: number
  magnet?: boolean
  ranks?: Map<string, number>
  sound?: boolean
  soundTheme?: 'glass' | 'retro' | 'zen'
  elasticity?: number
  toggleStar?: (id: string) => void
  onBurst?: (id: string) => void
}
type Drag = { id: string; x: number; y: number; moved: boolean; last: number }
type Burst = { id: string; key: number; demo: boolean }
type Tip = { id: string; x: number; y: number }

function setPositions(nodes: Node[], buttons: Map<string, HTMLDivElement>) {
  for (const n of nodes) {
    const el = buttons.get(n.id)
    if (!el) continue
    el.style.transform =
      'translate3d(' +
      (n.x - n.goal).toFixed(2) +
      'px,' +
      (n.y - n.goal).toFixed(2) +
      'px,0) scale(' +
      (n.r / n.goal).toFixed(4) +
      ')'
  }
}
function Hint({ a, period, rank, tip }: { a: Asset; period: Interval; rank?: number; tip: Tip }) {
  const prices = a.intraday?.prices ?? []
  const low = a.dayLow ?? (prices.length ? Math.min(...prices) : null)
  const high = a.dayHigh ?? (prices.length ? Math.max(...prices) : null)
  return (
    <div className="tip" role="tooltip" style={{ left: tip.x, top: tip.y }}>
      <div className="spread">
        <strong>{a.id}</strong>
        <small>
          {rank ? '#' + rank + ' · ' : ''}
          {venue(a)}
        </small>
      </div>
      <small>
        {a.name} · {a.sector}
      </small>
      <div className="spread">
        <b>{price(a)}</b>
        <span>
          {period} <Delta v={movement(a, period)} />
        </span>
      </div>
      {a.reference && <small>{a.reference}</small>}
      <Spark a={a} period={period} />
      <dl>
        <div>
          <dt>{a.kind === 'perp' ? tr('持仓量 OI', 'Open interest') : tr('市值', 'Market cap')}</dt>
          <dd>{money(a.kind === 'perp' ? a.oi : a.cap)}</dd>
        </div>
        <div>
          <dt>
            {a.volume == null && a.turnoverUSD != null
              ? tr('成交估算', 'Est. volume')
              : tr('24H 成交额', '24H volume')}
          </dt>
          <dd>{amount(a)}</dd>
        </div>
        <div>
          <dt>
            {a.kind === 'perp'
              ? tr('资金费率', 'Funding rate')
              : a.kind === 'option'
                ? tr('隐含波动率', 'Implied vol.')
                : tr('换手率', 'Turnover')}
          </dt>
          <dd>{a.kind === 'perp' ? fundingRate(a.funding) : pct(turnover(a)).replace(/^\+/, '')}</dd>
        </div>
      </dl>
      {low != null && high != null && (
        <small>
          {a.dayLow != null ? tr('日内', 'Day range') : tr('分时', 'Intraday range')} {price(a, low)} –{' '}
          {price(a, high)}
        </small>
      )}
      <small>
        {a.source} ·{' '}
        {new Date(a.at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false })}
      </small>
    </div>
  )
}

export function Bubbles({
  rows,
  period,
  layout,
  size,
  stars,
  shape,
  labels,
  paused,
  open,
  highlight,
  hover,
  colorBy = 'change',
  burstKey = 0,
  shuffleKey = 0,
  zoom = 1,
  magnet = false,
  ranks,
  sound = false,
  soundTheme = 'glass',
  elasticity = 65,
  toggleStar,
  onBurst,
}: FieldProps) {
  const field = useRef<HTMLDivElement>(null)
  const buttons = useRef(new Map<string, HTMLDivElement>()),
    model = useRef<Node[]>([])
  const drag = useRef<Drag | null>(null)
  const pointer = useRef<Magnet | null>(null)
  const holdTimer = useRef<number | undefined>(undefined)
  const [holding, setHolding] = useState(false)
  const [box, setBox] = useState({ width: 0, height: 0 })
  const [scene, setScene] = useState<{ nodes: Node[]; labels: Label[] }>({ nodes: [], labels: [] })
  const [tip, setTip] = useState<Tip | null>(null)
  const [burst, setBurst] = useState<Burst | null>(null)
  const lastLayout = useRef(layout)
  const seenBurst = useRef(burstKey)
  const seenShuffle = useRef(shuffleKey)
  const threshold = useRef(new Map<string, number>())
  const cooled = useRef(new Map<string, number>())
  const audio = useRef<AudioContext | null>(null)
  const { width, height } = box
  const sides = sideCount(shape)
  const clip = useMemo(() => contour(sides), [sides])
  const byId = new Map(rows.map((a) => [a.id, a]))
  const selected = tip ? byId.get(tip.id) : null
  function ring(frequency: number) {
    if (!sound || !window.AudioContext) return
    try {
      const ctx = (audio.current ??= new AudioContext())
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
      const oscillator = ctx.createOscillator()
      const gain = ctx.createGain()
      const t = ctx.currentTime
      oscillator.type = soundTheme === 'retro' ? 'triangle' : 'sine'
      const pitch = soundTheme === 'zen' ? 0.5 : soundTheme === 'retro' ? 0.75 : 1
      oscillator.frequency.setValueAtTime(frequency * pitch, t)
      const duration = soundTheme === 'zen' ? 0.85 : 0.32
      gain.gain.setValueAtTime(0.03, t)
      gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
      oscillator.connect(gain).connect(ctx.destination)
      oscillator.start(t)
      oscillator.stop(t + duration + 0.02)
    } catch {
      /* Sound is optional on muted or restricted browsers. */
    }
  }
  useEffect(
    () => () => {
      window.clearTimeout(holdTimer.current)
      void audio.current?.close()
    },
    [],
  )
  useLayoutEffect(() => {
    const el = field.current!
    const measure = () => setBox({ width: el.clientWidth, height: el.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    if (!width || !height) return
    const previous = new Map(model.current.map((n) => [n.id, n]))
    const next = arrange(rows, width, height, layout, period, size, model.current, zoom)
    const fresh = !next.nodes.some((n) => previous.has(n.id))
    const switched = lastLayout.current !== layout
    lastLayout.current = layout
    const resized = next.nodes.some((n) => {
      const before = previous.get(n.id)?.bounds
      return (
        !before ||
        before.w !== n.bounds.w ||
        before.h !== n.bounds.h ||
        before.x !== n.bounds.x ||
        before.y !== n.bounds.y
      )
    })
    const reset =
      fresh || switched || resized || next.nodes.some((n) => Math.abs(n.goal - n.r) > n.goal * 0.6)
    if (reset || paused) {
      if (reset) {
        for (let i = 0; i < 30; i++) simulate(next.nodes, 0, 1, undefined, true)
      } else {
        // Keep a paused or hand-arranged chart stable when only a quote changes.
        for (const n of next.nodes) n.r = n.goal
      }
      for (let i = 0; i < 30; i++) simulate(next.nodes, 0, 0)
      for (const n of next.nodes) n.vx = n.vy = 0
    }
    if (switched && !paused) {
      for (const n of next.nodes) {
        const prev = previous.get(n.id),
          el = buttons.current.get(n.id)
        if (!prev || !el) continue
        el.getAnimations().forEach((animation) => animation.cancel())
        el.animate([{ translate: prev.x - n.x + 'px ' + (prev.y - n.y) + 'px' }, { translate: '0 0' }], {
          duration: 540,
          easing: 'cubic-bezier(.18,.76,.22,1)',
        })
      }
    }
    model.current = next.nodes
    setScene(next)
    setPositions(next.nodes, buttons.current)
  }, [rows, width, height, layout, period, size, paused, zoom])
  useLayoutEffect(() => {
    setPositions(scene.nodes, buttons.current)
  }, [scene])
  useEffect(() => {
    if (paused) return
    let frame = 0,
      last = 0
    const draw = (t: number) => {
      if (t - last >= 1000 / 50) {
        const step = clamp((t - last) / 16.667, 0.2, 2)
        last = t
        const target = (holding || magnet) && !drag.current ? pointer.current : null
        simulate(model.current, t / 1000, step, drag.current?.id, false, target ?? undefined, elasticity)
        setPositions(model.current, buttons.current)
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [paused, magnet, holding, elasticity])
  useEffect(() => {
    setTip(null)
  }, [layout, shape, width, height])
  useEffect(() => {
    if (seenShuffle.current === shuffleKey) return
    seenShuffle.current = shuffleKey
    for (const n of model.current) {
      const { x, y, w, h } = n.bounds
      n.tx = x + Math.random() * w
      n.ty = y + Math.random() * h
      n.vx = (n.tx - n.x) * 0.16
      n.vy = (n.ty - n.y) * 0.16
      if (paused) {
        n.x = n.tx
        n.y = n.ty
        n.vx = n.vy = 0
      }
    }
    if (paused) {
      for (let i = 0; i < 40; i++) simulate(model.current, 0, 0)
      setPositions(model.current, buttons.current)
    }
    ring(932)
  }, [shuffleKey, paused])
  useEffect(() => {
    const demo = seenBurst.current !== burstKey
    seenBurst.current = burstKey
    const now = Date.now()
    let trigger: Asset | undefined
    const next = new Map<string, number>()
    for (const a of rows) {
      const v = movement(a, period)
      if (v == null || a.source.startsWith(tr('回放', 'Replay')) || a.source === tr('本地模拟', 'Simulated'))
        continue
      const key = a.id + '|' + period + '|' + a.source + '|' + (a.expiry ?? '')
      next.set(key, v)
      const previous = threshold.current.get(key)
      if (previous != null && previous > -10 && v <= -10 && now - (cooled.current.get(a.id) ?? 0) > 3600000)
        trigger = a
    }
    threshold.current = next
    if (demo && rows.length) {
      const candidates = rows
        .slice()
        .sort((a, b) => (movement(a, period) ?? Infinity) - (movement(b, period) ?? Infinity))
      trigger = candidates[Math.max(0, burstKey - 1) % Math.min(5, candidates.length)]
    }
    if (!trigger || (!demo && paused)) return
    if (!demo) cooled.current.set(trigger.id, now)
    setBurst({ id: trigger.id, key: now, demo })
    setTip(null)
    ring(620)
    onBurst?.(trigger.id)
  }, [rows, period, burstKey, paused])
  useEffect(() => {
    if (!burst) return
    const timer = window.setTimeout(() => setBurst(null), 1860)
    return () => window.clearTimeout(timer)
  }, [burst])
  function show(n: Node) {
    if (drag.current) return
    hover(n.id)
    const w = Math.min(width - 10, 308),
      h = height < 276 ? 135 : 267
    setTip({
      id: n.id,
      x: clamp(n.x + (n.x < width / 2 ? n.r + 10 : -n.r - w - 10), 4, width - w - 4),
      y: clamp(n.y - h * 0.48, 4, Math.max(4, height - h - 4)),
    })
  }
  function hide() {
    hover(null)
    setTip(null)
  }
  function down(e: PointerEvent<HTMLButtonElement>, n: Node) {
    if (!e.isPrimary || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: n.id, x: e.clientX, y: e.clientY, moved: false, last: e.timeStamp }
    hide()
  }
  function move(e: PointerEvent<HTMLButtonElement>, n: Node) {
    const d = drag.current
    if (!d || d.id !== n.id || !e.isPrimary) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5 && !d.moved) return
    d.moved = true
    const bounds = field.current!.getBoundingClientRect()
    const dt = Math.max(8, e.timeStamp - d.last)
    n.vx = clamp(((e.clientX - d.x) / dt) * 12, -35, 35)
    n.vy = clamp(((e.clientY - d.y) / dt) * 12, -35, 35)
    d.last = e.timeStamp
    d.x = e.clientX
    d.y = e.clientY
    n.x = e.clientX - bounds.left
    n.y = e.clientY - bounds.top
    if (layout === 'free') {
      n.tx = n.x
      n.ty = n.y
    }
    if (paused) {
      simulate(model.current, 0, 0, n.id)
      setPositions(model.current, buttons.current)
    }
  }
  const moved = useRef(false)
  function release(e: PointerEvent<HTMLButtonElement>, n: Node) {
    moved.current = !!drag.current?.moved
    if (e.type === 'pointercancel' || paused || e.timeStamp - (drag.current?.last ?? 0) > 70) n.vx = n.vy = 0
    if (moved.current) ring(740)
    drag.current = null
  }
  function resetPull() {
    window.clearTimeout(holdTimer.current)
    setHolding(false)
    pointer.current = null
  }
  function track(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || paused) return
    const el = field.current!
    const bounds = el.getBoundingClientRect()
    const x = e.clientX - bounds.left,
      y = e.clientY - bounds.top
    pointer.current = { x, y }
    if (holding || e.type === 'pointerdown') {
      el.style.setProperty('--mx', x + 'px')
      el.style.setProperty('--my', y + 'px')
    }
  }
  return (
    <div
      className={'field sides-' + sides + (paused ? ' at-rest' : '') + (height < 276 ? ' short-field' : '')}
      style={{ '--orb-clip': clip } as CSSProperties}
      ref={field}
      aria-label={tr(
        '市场气泡，点击查看详情，可拖动气泡',
        'Market bubbles. Select for details or drag to move.',
      )}
      onPointerDown={(e) => {
        if (e.currentTarget !== e.target || !e.isPrimary || e.button !== 0 || paused) return
        track(e)
        e.currentTarget.setPointerCapture(e.pointerId)
        holdTimer.current = window.setTimeout(() => setHolding(true), 300)
      }}
      onPointerMove={(e) => {
        if ((magnet || holding) && !drag.current) track(e)
      }}
      onPointerLeave={resetPull}
      onPointerUp={resetPull}
      onPointerCancel={resetPull}
    >
      {holding && !paused && <i className="pull-ring" aria-hidden />}
      {scene.labels.map((l) => (
        <span key={l.title} style={{ left: l.x, top: l.y, maxWidth: l.width }} className="cluster-name">
          {l.title}
        </span>
      ))}
      {scene.nodes.map((n) => {
        const a = byId.get(n.id)
        if (!a) return null
        const v = movement(a, period),
          d = n.goal * 2,
          starred = stars.includes(a.id)
        const { direction, power } = tone(a, period, colorBy)
        const name = a.id.replace('-PERP', '·P')
        const long = labelFor(a, period, labels, ranks?.get(a.id))
        const factor = sides === 3 ? 0.63 : sides === 4 ? 0.74 : sides >= 5 && sides <= 9 ? 0.88 : 1
        const diameter = d * factor
        const ts = Math.min(28, Math.max(12, Math.min(diameter * 0.18, (diameter * 1.21) / name.length)))
        const ds = Math.min(21, Math.max(12, Math.min(diameter * 0.127, (diameter * 1.12) / long.length)))
        const showName = diameter >= Math.max(30, name.length * (sides === 3 ? 8.7 : 7.25))
        const showData = showName && diameter >= Math.max(sides === 3 ? 62 : 50, long.length * 7.1)
        const showVenue = showData && diameter >= Math.max(83, venue(a).length * (sides === 3 ? 14 : 10.5))
        const popping = burst?.id === a.id
        const style = {
          width: d,
          height: d,
          '--intensity': power,
          '--symbol': ts + 'px',
          '--change': ds + 'px',
          '--logo': Math.min(29, d * 0.174) + 'px',
          '--r': n.goal + 'px',
          '--angle': Math.sin(n.phase) * (sides === 3 ? 11 : 17) + 'deg',
        } as CSSProperties
        return (
          <div
            key={n.id}
            ref={(el) => {
              if (el) buttons.current.set(n.id, el)
              else buttons.current.delete(n.id)
            }}
            className={
              'orb-frame ' + direction + (popping ? ' popping' : '') + (highlight === n.id ? ' hot' : '')
            }
            style={style}
            data-sides={sides}
            data-rank={ranks?.get(a.id)}
          >
            <button
              className="orb"
              aria-label={a.id + ' ' + a.name + ' ' + pct(v) + (labels !== 'change' ? ' ' + long : '')}
              data-asset={a.id}
              onPointerDown={(e) => down(e, n)}
              onPointerMove={(e) => move(e, n)}
              onPointerUp={(e) => release(e, n)}
              onPointerCancel={(e) => release(e, n)}
              onLostPointerCapture={() => {
                drag.current = null
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === 'mouse') show(n)
              }}
              onPointerLeave={hide}
              onFocus={(e) => {
                if (e.currentTarget.matches(':focus-visible')) show(n)
              }}
              onBlur={hide}
              onClick={(e) => {
                if (e.detail && moved.current) {
                  moved.current = false
                  return
                }
                hide()
                ring(554)
                open(n.id)
              }}
            >
              <span className="skin" />
              {diameter >= 54 && <span aria-hidden className={'orb-dot ' + a.kind} />}
              <span className="orb-text">
                {showVenue &&
                  (a.kind === 'crypto' && logos[a.id] ? (
                    <Mark a={a} />
                  ) : (
                    <span className="tag">{venue(a)}</span>
                  ))}
                {showName && <b>{name}</b>}
                {showData && <span>{long}</span>}
                {!showName && d >= 22 && <Mark a={a} />}
              </span>
            </button>
            {diameter >= 61 && (toggleStar || starred) && (
              <button
                className={'orb-star' + (starred ? ' saved' : '')}
                aria-label={
                  starred
                    ? tr('取消自选 ' + a.id, 'Remove ' + a.id + ' from watchlist')
                    : tr('加入自选 ' + a.id, 'Add ' + a.id + ' to watchlist')
                }
                aria-pressed={starred}
                disabled={!toggleStar}
                onClick={() => toggleStar?.(a.id)}
              >
                <Star fill={starred ? 'currentColor' : 'none'} />
              </button>
            )}
            {popping && (
              <div key={burst.key} className="burst" role="status">
                <svg viewBox="0 0 100 100" aria-hidden>
                  <path d="M27 8 41 31 35 39 53 49 44 68 49 75 36 95M53 49 76 61 82 56 99 63M53 49 61 34 57 24 73 4M35 39 14 43 4 37" />
                </svg>
                {Array.from({ length: 26 }, (_, i) => (
                  <i
                    key={i}
                    style={
                      {
                        rotate: i * 137.5 + 'deg',
                        '--length': 1.18 + Math.sin(i * 8) * 0.31 + '',
                        '--diameter': 3 + (i % 5) + 'px',
                      } as CSSProperties
                    }
                  />
                ))}
                <b>
                  {burst.demo ? tr('演示', 'Demo') : tr('异动', 'Move')} {a.id} {pct(v)}
                </b>
              </div>
            )}
          </div>
        )
      })}
      {tip && selected && <Hint a={selected} period={period} rank={ranks?.get(selected.id)} tip={tip} />}
    </div>
  )
}
