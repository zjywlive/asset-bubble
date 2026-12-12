import { kinds, movement, money, pct, price, type Asset, type Interval } from './data.ts'

export type BubbleColor = 'change' | 'funding' | 'turnover' | 'neutral'
export function turnover(a: Asset) {
  if (a.kind === 'option') return a.iv
  if (a.sessionVolume != null && a.shares) return (a.sessionVolume / a.shares) * 100
  if (a.volume != null && a.cap) return (a.volume / a.cap) * 100
  return undefined
}

export function fundingRate(v?: number) {
  return v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(4) + '%'
}

export function amount(a: Asset) {
  return (a.volume == null && a.turnoverUSD != null ? '≈' : '') + money(a.volume ?? a.turnoverUSD)
}
export function labelFor(a: Asset, period: Interval, label: string, rank?: number) {
  if (label === 'rank') return rank == null ? '—' : '#' + rank
  if (label === 'cap') return money(a.cap)
  if (label === 'price') return price(a).replace(' USDT', '')
  if (label === 'volume') return amount(a)
  if (label === 'turnover') {
    const t = turnover(a)
    return t == null ? '—' : t.toFixed(2) + '%'
  }
  if (label === 'funding') return fundingRate(a.funding)
  return pct(movement(a, period))
}
const scale: Record<string, number> = { stock: 5, option: 32, crypto: 8, forex: 1.2, perp: 8 }
export function tone(a: Asset, period: Interval, color: BubbleColor) {
  const v =
    color === 'funding'
      ? a.funding
      : color === 'turnover'
        ? turnover(a)
        : color === 'change'
          ? movement(a, period)
          : undefined
  const ceiling =
    color === 'funding'
      ? 0.04
      : color === 'turnover'
        ? a.kind === 'option'
          ? 100
          : 10
        : (scale[a.kind] ?? 3)
  const power = v == null ? 0 : Math.min(1, Math.abs(v) / ceiling)
  const direction = v == null || !v ? 'flat' : color === 'turnover' ? 'turn' : v > 0 ? 'gain' : 'loss'
  return { direction, power }
}
export function venue(a: Asset) {
  if (a.kind === 'option')
    return [a.expiry?.slice(5).replace('-', '/'), a.id.endsWith('P') ? 'PUT' : 'CALL']
      .filter(Boolean)
      .join(' ')
  if (a.kind === 'perp') return 'PERP'
  if (a.kind === 'bond') return 'US RATES'
  if (a.kind === 'energy') return 'ENERGY'
  if (a.kind === 'forex') return a.id === 'DXY' ? 'DXY' : 'FX'
  if (a.kind === 'metal') return a.id.startsWith('XAU') ? 'GOLD' : 'SILVER'
  return a.exchange || kinds[a.kind]
}
export function sideCount(key: string) {
  if (key === 'triangle') return 3
  if (key === 'square') return 4
  const n = Number(key)
  return (Number.isInteger(n) && n >= 3 && n <= 9) || n === 99 || n === 999 ? n : 0
}
// Subdivide each straight edge to give simple polygons a shared morphable vertex count.
// The 99- and 999-sided settings keep their exact number of vertices.
export function contour(sides: number) {
  const count = sides >= 99 ? sides : 72
  const n = sides || count
  const points = Array.from({ length: n }, (_, i) => {
    const angle = (2 * Math.PI * i) / n + (sides === 4 ? Math.PI / 4 : 0)
    return [50 + 49.98 * Math.sin(angle), 50 - 49.98 * Math.cos(angle)]
  })
  const result: string[] = []
  for (let i = 0; i < n; i++) {
    const first = Math.round((i * count) / n),
      end = Math.round(((i + 1) * count) / n)
    const [x, y] = points[i],
      [nextX, nextY] = points[(i + 1) % n]
    for (let j = first; j < end; j++) {
      const t = (j - first) / (end - first)
      result.push((x + (nextX - x) * t).toFixed(4) + '% ' + (y + (nextY - y) * t).toFixed(4) + '%')
    }
  }
  return 'polygon(' + result.join(',') + ')'
}
