import { type Asset, inMarket, presets, stress } from './data.ts'
import { type Holding, holdingUnit, sameContract } from './portfolioModel.ts'

export const scenarios = {
  ...presets,
  冲突升级: [-35, 95, -35, 25, -35, 45],
  突发疫情: [-40, 35, -45, -60, -80, 30],
  网络中断: [-50, 50, -95, 0, -90, 45],
  滞胀高息: [-65, 55, -30, 95, -55, 65],
  黄金繁荣: [60, 60, 0, -80, 35, -80],
}
export const horizonScale = { '24H': 0.45, '30D': 1, '1Y': 2.2 }
export type StressPeriod = keyof typeof horizonScale
export type { Holding }
export const threshold = 30

export function randomFactors() {
  return Array.from({ length: 6 }, () => Math.floor(Math.random() * 201) - 100)
}

export function project(a: Asset, values: number[], period: StressPeriod) {
  const change = Number(Math.max(-99.99, stress(a, values) * horizonScale[period]).toFixed(2))
  return { a, change, projected: a.price * (1 + change / 100) }
}

export type Result = ReturnType<typeof project>

// A round-robin sample keeps every available asset class in the overview.
export function sample(rows: Result[], scope: string, stars: string[]) {
  const groups = new Map<string, Result[]>()
  for (const row of rows.filter(({ a }) => inMarket(a, scope, stars)).sort((a, b) => b.a.size - a.a.size)) {
    if (!groups.has(row.a.kind)) groups.set(row.a.kind, [])
    groups.get(row.a.kind)!.push(row)
  }
  const selected: Result[] = []
  for (let i = 0; selected.length < 24; i++) {
    const before = selected.length
    for (const group of groups.values()) {
      if (group[i]) selected.push(group[i])
      if (selected.length === 24) break
    }
    if (before === selected.length) break
  }
  return selected
}

export function portfolioImpact(rows: Result[], holdings: Holding[]) {
  const map = new Map(rows.map((r) => [r.a.id, r]))
  const positions = holdings.flatMap((holding) => {
    const { id, quantity } = holding
    const row = map.get(id)
    if (!row || !Number.isFinite(quantity) || quantity <= 0) return []
    const { a, projected, change } = row
    if (!sameContract(holding, a) || !holdingUnit(a)) return []
    return [{ id, change, now: a.price * quantity, after: projected * quantity }]
  })
  const now = positions.reduce((sum, p) => sum + p.now, 0)
  const after = positions.reduce((sum, p) => sum + p.after, 0)
  return {
    now,
    after,
    change: now ? (after / now - 1) * 100 : undefined,
    positions,
    omitted: holdings.length - positions.length,
  }
}

export function summarize(rows: Result[]) {
  const sorted = [...rows].sort((a, b) => b.change - a.change)
  const gain = sorted.filter((r) => r.change > 0)
  const loss = sorted.filter((r) => r.change < 0).reverse()
  return {
    avg: rows.length ? rows.reduce((s, row) => s + row.change, 0) / rows.length : undefined,
    dispersion: rows.length
      ? Math.sqrt(rows.reduce((s, r) => s + r.change ** 2, 0) / rows.length)
      : undefined,
    mood: rows.length ? Math.round(50 + (50 * (gain.length - loss.length)) / rows.length) : undefined,
    up: gain.length,
    down: loss.length,
    stress: rows.filter((r) => r.change <= -threshold).length,
    surge: rows.filter((r) => r.change >= threshold).length,
    leaders: gain.slice(0, 3),
    laggards: loss.slice(0, 3),
  }
}
