import { tr } from './lang.ts'
import { movement, type Asset, type Interval } from './data.ts'

import { turnover } from './bubbleMetrics.ts'

export const layouts = {
  free: tr('自由流体', 'Free float'),
  group: tr('赛道聚类', 'Sectors'),
  split: tr('多空分层', 'Up & down'),
  orbit: tr('市值星轨', 'Orbit'),
}
export type Layout = keyof typeof layouts
export const sizes = {
  weight: tr('规模权重', 'Market size'),
  change: tr('涨跌幅度', 'Abs. change'),
  volume: tr('成交额', 'Volume'),
  oi: tr('持仓量 OI', 'Open interest'),
  turnover: tr('换手 / IV', 'Turnover / IV'),
  equal: tr('等大', 'Equal size'),
}
export type Size = keyof typeof sizes
type Rect = { x: number; y: number; w: number; h: number }
export type Node = {
  id: string
  x: number
  y: number
  vx: number
  vy: number
  r: number
  goal: number
  tx: number
  ty: number
  phase: number
  bounds: Rect
}
export type Label = { x: number; y: number; title: string; width: number }
export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n))
export function score(a: Asset, period: Interval, size: Size) {
  const c = movement(a, period) ?? 0
  if (size === 'equal') return 1
  if (size === 'change') return 0.55 + Math.sqrt(Math.min(Math.abs(c), 35))
  if (size === 'volume' || size === 'oi' || size === 'turnover') {
    const value = size === 'oi' ? a.oi : size === 'turnover' ? turnover(a) : (a.volume ?? a.turnoverUSD)
    const base = size === 'turnover' ? 1 : 1e9
    return value ? clamp((value / base) ** 0.23, 0.32, 3) : 0.25
  }
  const base = Math.min(4800, (a.cap ?? a.size * 1e9) / 1e9)
  return (0.34 + (base / 450) ** 0.37) * clamp(1 + c * 0.025, 0.68, 1.32)
}
function zones(groups: Asset[][], rect: Rect): Rect[] {
  if (groups.length < 2) return [rect]
  const n = groups.flat().length
  let k = 1,
    t = groups[0].length
  while (k < groups.length - 1 && t + groups[k].length * 0.5 < n * 0.5) t += groups[k++].length
  const a = { ...rect },
    b = { ...rect },
    ratio = t / n
  if (rect.w > rect.h) {
    a.w *= ratio
    b.x += a.w
    b.w -= a.w
  } else {
    a.h *= ratio
    b.y += a.h
    b.h -= a.h
  }
  return [...zones(groups.slice(0, k), a), ...zones(groups.slice(k), b)]
}
export function arrange(
  rows: Asset[],
  width: number,
  height: number,
  layout: Layout,
  period: Interval,
  size: Size,
  previous: Node[] = [],
  zoom = 1,
) {
  const frame = { x: 2, y: 2, w: Math.max(5, width - 4), h: Math.max(5, height - 4) }
  const map = new Map<string, Asset[]>()
  for (const a of rows) {
    const d = movement(a, period)
    const key =
      layout === 'group'
        ? a.sector
        : layout === 'split'
          ? d == null
            ? tr('缺数据', 'No data')
            : d < 0
              ? tr('下跌', 'Losers')
              : d > 0
                ? tr('上涨', 'Gainers')
                : tr('持平', 'Flat')
          : ''
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(a)
  }
  const merged: Asset[] = []
  if (layout === 'group' && map.size > 4) {
    for (const [key, group] of [...map]
      .sort((a, b) => b[1].length - a[1].length)
      .slice(width < 640 ? 3 : 7)) {
      map.delete(key)
      merged.push(...group)
    }
    map.set(tr('其他赛道', 'Other sectors'), merged)
  }
  const groups = Array.from(map.values()),
    rects = zones(groups, frame)
  const labels: Label[] = [],
    nodes: Node[] = []
  const old = new Map(previous.map((n) => [n.id, n]))
  const byCap = (a: Asset) => a.cap ?? a.size * 1e9
  let g = 0
  for (const [label, group] of map) {
    const box = rects[g++]
    if (label && box.h >= 52) {
      labels.push({ x: box.x + box.w / 2, y: box.y + 10, title: label, width: Math.max(0, box.w - 5) })
      box.y += 28
      box.h -= 30
    }
    if (layout === 'orbit') group.sort((a, b) => byCap(b) - byCap(a))
    const raw = group.map((a) => score(a, period, size))
    const gap = width < 600 ? 2.5 : 4.6
    const density = layout === 'free' ? 0.59 : layout === 'orbit' ? 0.44 : 0.45
    // The caller also paginates by zoom. Bound the area so small canvases still resolve contacts.
    const fill = Math.min(layout === 'free' ? 0.61 : 0.47, density * clamp(zoom, 0.7, 1.45) ** 0.5)
    const scale = Math.sqrt((box.w * box.h * fill) / (Math.PI * raw.reduce((s, v) => s + v * v, 0)))
    group.forEach((a, i) => {
      const phase = i * 2.399963 + g * 0.71
      const t = Math.sqrt((i + 0.3) / group.length)
      const ordered = layout === 'orbit'
      const u = ordered ? t : i === 0 ? 0.09 : Math.sqrt((((i * 37) % 97) + 0.5) / 97)
      const offset = ordered ? 0.45 : 0.48
      const tx = box.x + box.w * (0.5 + Math.cos(phase) * u * offset)
      const ty = box.y + box.h * (0.5 + Math.sin(phase) * u * offset)
      const limit = Math.min(145 * zoom, Math.min(box.w, box.h) * 0.42)
      const goal = clamp(
        raw[i] * scale - gap / 2,
        Math.min(17, limit, Math.sqrt((box.w * box.h) / group.length) * 0.27),
        limit,
      )
      const last = old.get(a.id)
      nodes.push({
        id: a.id,
        x: last?.x ?? tx,
        y: last?.y ?? ty,
        vx: 0,
        vy: 0,
        r: last?.r ?? goal,
        goal,
        tx,
        ty,
        phase,
        bounds: box,
      })
    })
  }
  return { nodes, labels }
}
export type Magnet = { x: number; y: number }
export function simulate(
  nodes: Node[],
  time: number,
  step: number,
  held?: string,
  settle = false,
  magnet?: Magnet,
  elasticity = 65,
) {
  const bounce = clamp(elasticity / 100, 0, 1)
  for (const a of nodes) {
    a.r += (a.goal - a.r) * (settle ? 1 : Math.min(1, 0.145 * step))
    if (a.id === held) continue
    const strength = settle ? 0.026 : 0.00036
    const force = settle ? 0 : 0.047
    const inertia = (settle ? 0.82 : 0.69 + 0.2 * bounce) ** step
    a.vx = (a.vx + ((a.tx - a.x) * strength + Math.sin(time * 0.69 + a.phase) * force) * step) * inertia
    a.vy =
      (a.vy + ((a.ty - a.y) * strength + Math.cos(time * 0.78 + a.phase * 1.27) * force) * step) *
      0.82 ** step
    if (magnet && !settle) {
      const dx = magnet.x - a.x,
        dy = magnet.y - a.y
      const d = Math.max(1, Math.hypot(dx, dy))
      const pull = (Math.max(0, 1 - d / 228) * 0.55 * step) / d
      a.vx += (dx - dy * 0.42) * pull
      a.vy += (dy + dx * 0.42) * pull
    }
    a.x += a.vx * step
    a.y += a.vy * step
  }
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i]
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j]
        if (b.bounds !== a.bounds) continue
        const dist = a.r + b.r + Math.min(5, Math.min(a.r, b.r) * 0.145)
        const dx = b.x - a.x || 0.0001,
          dy = b.y - a.y
        if (Math.abs(dx) >= dist || Math.abs(dy) >= dist) continue
        const d = Math.sqrt(dx * dx + dy * dy)
        if (d >= dist) continue
        const push = (dist - d) / d
        const ratio = a.id === held ? 0 : b.id === held ? 1 : b.r / (a.r + b.r)
        if (!settle && pass === 0 && step && !held) {
          const speed = ((a.vx - b.vx) * dx + (a.vy - b.vy) * dy) / (d * d)
          if (speed > 0) {
            const impulse = (1 + bounce) * speed
            a.vx -= dx * impulse * ratio
            a.vy -= dy * impulse * ratio
            b.vx += dx * impulse * (1 - ratio)
            b.vy += dy * impulse * (1 - ratio)
          }
        }
        a.x -= dx * push * ratio
        a.y -= dy * push * ratio
        b.x += dx * push * (1 - ratio)
        b.y += dy * push * (1 - ratio)
      }
    }
    for (const a of nodes) {
      const { x, y, w, h } = a.bounds
      if (a.id !== held && !settle) {
        if ((a.x < x + a.r && a.vx < 0) || (a.x > x + w - a.r && a.vx > 0)) a.vx *= -bounce
        if ((a.y < y + a.r && a.vy < 0) || (a.y > y + h - a.r && a.vy > 0)) a.vy *= -bounce
      }
      a.x = clamp(a.x, x + a.r, x + w - a.r)
      a.y = clamp(a.y, y + a.r, y + h - a.r)
    }
  }
}
