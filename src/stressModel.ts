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

// Both languages can be entered regardless of the interface language.
const keywords = [
  /流动性|货币政策|资金面|\b(liquidity|monetary policy|money supply)\b/i,
  /地缘|冲突|战争|局势|\b(geopolitical|geopolitics|conflicts?|wars?|tensions?)\b/i,
  /算力|人工智能|AI(?=[\u4e00-\u9fff])|\b(ai|artificial intelligence|compute demand)\b/i,
  /利率|加息|降息|\b(rates?|fed funds rate|fed hikes?|fed cuts?)\b/i,
  /基金|ETF|\b(funds?|ETFs?|inflows?|outflows?)\b/i,
  /美元|DXY|\b(usd|dollars?|greenback)\b/i,
]
const rising =
  /走强|强势|增强|宽松|放松|充裕|增加|增长|扩张|提高|升温|上升|加剧|升级|爆发|激增|加息|上调|流入|回暖|上涨|反弹|升值|激化|飙升|旺盛|\b(up|high(?:er)?|ris(?:e[sn]?|ing)|rose|ralli(?:es|ed)|rally|strong(?:er)?|strengthen(?:s|ed|ing)?|gain(?:s|ed|ing)?|increas(?:e[sd]?|ing)|grow(?:s|ing|th)?|grew|expand(?:s|ed|ing)?|spike[sd]?|surg(?:e[sd]?|ing)|boom(?:s|ing)?|jump(?:s|ed|ing)?|escalat(?:e[sd]?|ing|ion)|intensif(?:y|ies|ied|ying)|hik(?:e[sd]?|ing)|rais(?:e[sd]?|ing))\b/i
const falling =
  /走弱|转弱|弱势|收紧|紧缩|枯竭|下降|下跌|减少|降温|缓和|缓解|降级|回落|降息|下调|流出|疲软|下滑|减弱|贬值|萎缩|减退|\b(down|low(?:er)?|fall(?:s|en|ing)?|fell|weak(?:er)?|weaken(?:s|ed|ing)?|drop(?:s|ped|ping)?|declin(?:e[sd]?|ing)|decreas(?:e[sd]?|ing)|cool(?:s|ed|ing)?|cut(?:s|ting)?|reduc(?:e[sd]?|ing)|slump(?:s|ed|ing)?|crash(?:es|ed|ing)?|plung(?:e[sd]?|ing)|shrink(?:s|ing)?|contract(?:s|ed|ing)?)\b/i
const easing = /\b(eas(?:e[sd]?|ing)|loos(?:e|er|en(?:s|ed|ing)?))\b/i
const tightening = /\b(tight(?:er|en(?:s|ed|ing)?)?)\b/i

export function parseScenario(text: string) {
  const values = [...presets.基准]
  const understood = new Set<number>()
  const ignored: string[] = []
  for (const part of text
    .replace(/\bu\.s\./gi, 'US')
    .replace(/\bfed funds rates?\b/gi, 'interest rates')
    .replace(/\bde[- ]?escalat(?:e[sd]?|ing|ion)\b/gi, 'eases')
    .split(/[，、,。；;\n.!?]|同时|并且|以及|\b(?:and|while|but)\b/i)
    .map((x) => x.trim())
    .filter(Boolean)) {
    const hits = keywords.flatMap((re, i) => (re.test(part) ? [i] : []))
    if (hits.length !== 1 || /不|未|无|否|\b(no|not|never|without|unchanged)\b|n['’]t\b/i.test(part)) {
      ignored.push(part)
      continue
    }
    const factor = hits[0]
    // Easing means more liquidity but lower interest rates or geopolitical tensions.
    const up =
      rising.test(part) || (factor === 0 && easing.test(part)) || (factor === 3 && tightening.test(part))
    const down =
      falling.test(part) ||
      (factor === 0 && tightening.test(part)) ||
      ([1, 3].includes(factor) && easing.test(part))
    let direction = Number(up) - Number(down)
    if (factor === 4 && !up && !down) {
      direction = Number(/\binflows?\b/i.test(part)) - Number(/\boutflows?\b/i.test(part))
    } else if (factor === 4 && /\boutflows?\b/i.test(part)) {
      direction *= -1
    }
    if (!direction) {
      ignored.push(part)
      continue
    }
    const strength =
      /大幅|剧烈|严重|急剧|暴|飙|\b(sharp(?:ly)?|severe(?:ly)?|drastic(?:ally)?|large|significant(?:ly)?|dramatic(?:ally)?)\b/i.test(
        part,
      )
        ? 90
        : /小幅|轻微|略|\b(slight(?:ly)?|modest(?:ly)?|mild(?:ly)?|small)\b/i.test(part)
          ? 25
          : 60
    values[factor] = direction * strength
    understood.add(factor)
  }
  return { values, understood: [...understood], ignored }
}
