import { tr, en } from './lang.ts'
import { assetUrl, readLocal, writeLocal } from './runtime.ts'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Dialog } from '@astryxdesign/core/Dialog'
import { Star, X, ChevronDown, Check } from 'lucide-react'
import {
  type Asset,
  type Interval,
  type Horizon,
  intervals,
  line,
  price,
  pct,
  movement,
  sign,
  kinds,
} from './data.ts'

export function useSave<T>(name: string, init: T) {
  const [value, set] = useState<T>(() => {
    try {
      return JSON.parse(readLocal('ab:' + name) ?? 'null') ?? init
    } catch {
      return init
    }
  })
  useEffect(() => {
    try {
      writeLocal('ab:' + name, JSON.stringify(value))
    } catch {
      /* Browser may disable storage. */
    }
  }, [name, value])
  return [value, set] as const
}
export function Action({
  icon,
  label,
  run,
  active,
  disabled = false,
  small = false,
}: {
  icon: ReactNode
  label: string
  run: () => void
  active?: boolean
  disabled?: boolean
  small?: boolean
}) {
  return (
    <Button
      label={label}
      isIconOnly
      icon={icon}
      variant="ghost"
      onClick={run}
      data-title={label}
      isDisabled={disabled}
      aria-pressed={active}
      className={'action ' + (small ? 'compact ' : '') + (active ? 'on' : '')}
    />
  )
}
export function Modal({
  title,
  children,
  close,
  wide = false,
  width,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
  width?: number
}) {
  return (
    <Dialog
      isOpen
      onOpenChange={(v) => {
        if (!v) close()
      }}
      width={width ?? (wide ? 900 : 600)}
      maxHeight="90dvh"
      aria-label={title}
      className="dialog"
    >
      <div className="modal">
        <div className="modal-head">
          <h2>{title}</h2>
          <Action label={tr('关闭', 'Close')} icon={<X />} run={close} />
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </Dialog>
  )
}
export function Picker<T extends string>({
  label,
  value,
  options,
  onChange,
  icon,
}: {
  label: string
  value: T
  options: Record<T, string>
  onChange: (k: T) => void
  icon?: ReactNode
}) {
  const [open, set] = useState(false),
    ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (!ref.current?.contains(e.target as Node)) set(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])
  const finish = () => {
    set(false)
    ref.current?.querySelector('button')?.focus()
  }
  return (
    <div
      className="picker"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          finish()
        }
      }}
    >
      <button
        className="pick"
        title={label}
        aria-label={label + (en ? ', ' : '，') + options[value]}
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {icon}
        {['气泡颜色', '气泡标签', 'Bubble color', 'Bubble label'].includes(label) && (
          <span className="pick-label">{en ? label.slice(7) : label.slice(2)}</span>
        )}
        {options[value]}
        <ChevronDown size={15} />
      </button>
      {open && (
        <div className="menu">
          {(Object.keys(options) as T[]).map((k) => (
            <button
              key={k}
              aria-pressed={k === value}
              onClick={() => {
                onChange(k)
                finish()
              }}
            >
              {options[k]}
              {value === k && <Check />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export function Period<T extends Horizon>({ value, set }: { value: T; set: (k: T) => void }) {
  return (
    <SegmentedControl
      className="period"
      label={tr('涨跌周期', 'Change interval')}
      value={value}
      onChange={(v) => set(v as T)}
    >
      {intervals.map((k) => (
        <SegmentedControlItem key={k} value={k} label={k} />
      ))}
    </SegmentedControl>
  )
}
export function Delta({ v }: { v?: number }) {
  return <span className={sign(v)}>{pct(v)}</span>
}
export function Favorite({ a, on, toggle }: { a: Asset; on: boolean; toggle: (id: string) => void }) {
  return (
    <button
      className={'star ' + (on ? 'saved' : '')}
      aria-label={
        (on ? tr('取消自选 ', 'Remove from watchlist · ') : tr('加入自选 ', 'Add to watchlist · ')) + a.id
      }
      aria-pressed={on}
      onClick={() => toggle(a.id)}
    >
      <Star fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}
export const logos: Record<string, string> = Object.fromEntries(
  'AAPL ADBE AMD AMZN AVGO BNB BTC DOGE ETH GOOGL IBM INTC JPM KO MA META MSFT NFLX NVDA ORCL PLTR SOL TSLA V WMT XRP'
    .split(' ')
    .map((k) => [k, assetUrl('marks/' + k + '.svg')]),
)
export function Mark({ a }: { a: Asset }) {
  const key = a.id.split(/[- ]/)[0]
  const file = logos[key]
  const short =
    a.kind === 'metal'
      ? key.startsWith('XAU')
        ? 'Au'
        : 'Ag'
      : a.kind === 'bond'
        ? a.id.slice(2)
        : a.kind === 'forex'
          ? key.slice(0, 3)
          : key.slice(0, 2)
  return file ? (
    <img alt="" className="mark" width="26" height="26" src={file} draggable={false} />
  ) : (
    <span className="monogram" aria-hidden>
      {short}
    </span>
  )
}
export function Spark({ a, period }: { a: Asset; period: Interval }) {
  const { prices } = line(a, period)
  if (prices.length < 2) return <span className="flat">—</span>
  const hi = Math.max(...prices),
    lo = Math.min(...prices)
  return (
    <svg
      aria-hidden="true"
      className={'spark ' + sign(movement(a, period))}
      viewBox="0 0 100 28"
      preserveAspectRatio="none"
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
        points={prices
          .map((v, i) =>
            [(i / (prices.length - 1)) * 100, hi === lo ? 14 : 26 - ((v - lo) / (hi - lo)) * 24].join(','),
          )
          .join(' ')}
      />
    </svg>
  )
}
export function QuoteRow({
  a,
  period,
  open,
  active,
}: {
  a: Asset
  period: Interval
  open: () => void
  active?: boolean
}) {
  return (
    <button className={'quote-row ' + (active ? 'highlight' : '')} onClick={open}>
      <Mark a={a} />
      <span className="identity">
        <b>{a.id}</b>
        <small>
          {kinds[a.kind]} · {a.name}
        </small>
      </span>
      <span className="quote-values">
        {price(a)}
        <Delta v={movement(a, period)} />
      </span>
    </button>
  )
}
