import { en, locale, tr } from './lang.ts'
import { type Asset, sentiment } from './data.ts'

export type Holding = { id: string; quantity: number; cost: number; expiry?: string }
const conditionLabels = {
  above: ['价格突破 ≥', 'Price ≥'],
  below: ['价格跌破 ≤', 'Price ≤'],
  rise: ['24H 涨幅 ≥', '24h gain ≥'],
  fall: ['24H 跌幅 ≤', '24h change ≤'],
  funding: ['单期资金费率 ≤', 'Funding rate ≤'],
  iv: ['期权 IV ≥', 'Option IV ≥'],
  fear: ['本地情绪指数 ≤', 'Sentiment score ≤'],
  greed: ['本地情绪指数 ≥', 'Sentiment score ≥'],
} as const
export type Condition = keyof typeof conditionLabels
export const conditions = Object.fromEntries(
  Object.entries(conditionLabels).map(([k, [zh, english]]) => [k, tr(zh, english)]),
) as Record<Condition, string>

// Stored alerts are plain text. Only translate the generated part, preserving the user's note.
export function eventText(text: string) {
  const index = text.indexOf(' · ')
  const body = index < 0 ? text : text.slice(0, index)
  const note = index < 0 ? '' : text.slice(index)
  for (const [zh, english] of Object.values(conditionLabels)) {
    const source = en ? zh : english
    if (!body.includes(source)) continue
    const message = en
      ? body
          .replace(zh, english)
          .replace('，当前 ', ', now ')
          .replaceAll(' 分', ' pts')
          .replaceAll(' 点', ' points')
      : body
          .replace(english, zh)
          .replace(', now ', '，当前 ')
          .replaceAll(' pts', ' 分')
          .replaceAll(' points', ' 点')
    return message + note
  }
  return text
}

export type Rule = {
  key: string
  id: string
  expiry?: string
  condition: Condition
  threshold: number
  note: string
  enabled: boolean
  inside?: boolean
  lastHit?: number
}
export type EventRecord = { at: number; text: string }
export type Ledger = { positions: Holding[]; rules: Rule[]; events: EventRecord[]; sound: boolean }
export function emptyLedger(): Ledger {
  return { positions: [], rules: [], events: [], sound: false }
}
export const validAmount = (v: number) => Number.isFinite(v) && v > 0 && v <= 1e15
export const isMood = (c: Condition) => c === 'fear' || c === 'greed'
export const isPrice = (c: Condition) => c === 'above' || c === 'below'
export function validTarget(c: Condition, v: number) {
  if (!Number.isFinite(v)) return false
  if (isPrice(c)) return validAmount(v)
  if (isMood(c)) return v >= 0 && v <= 100
  if (c === 'fall') return v >= -100 && v <= 0
  return c === 'funding' || v >= 0
}

export function decodeLedger(json: string | null): Ledger {
  try {
    const raw = JSON.parse(json ?? 'null')
    if (!raw) return emptyLedger()
    const identity = (v: Holding | Rule) =>
      v && typeof v.id === 'string' && (!v.expiry || typeof v.expiry === 'string')
    return {
      positions: raw.positions.filter(
        (h: Holding) => identity(h) && validAmount(h.quantity) && validAmount(h.cost),
      ),
      rules: raw.rules.filter(
        (r: Rule) =>
          identity(r) &&
          typeof r.key === 'string' &&
          typeof r.enabled === 'boolean' &&
          typeof r.note === 'string' &&
          Object.hasOwn(conditions, r.condition) &&
          validTarget(r.condition, r.threshold),
      ),
      events: raw.events
        .filter(
          (e: EventRecord) => e && Number.isFinite(new Date(e.at).getTime()) && typeof e.text === 'string',
        )
        .slice(0, 80),
      sound: raw.sound === true,
    }
  } catch {
    return emptyLedger()
  }
}

export function holdingUnit(a: Asset) {
  if (a.currency && a.currency !== 'USD') return ''
  switch (a.kind) {
    case 'stock':
      return tr('股', 'shares')
    case 'option':
      return a.expiry ? tr('份', 'units') : ''
    case 'crypto':
      return a.id
    case 'metal':
      return a.id.endsWith('/USD') ? tr('盎司', 'oz') : ''
    case 'forex':
      return a.id.endsWith('/USD') ? a.id.split('/')[0] : ''
    default:
      return ''
  }
}
export function sameContract(record: Pick<Rule, 'id' | 'expiry'>, a: Asset) {
  return a.id === record.id && record.expiry === a.expiry
}
export function summarize(positions: Holding[], assets: Asset[]) {
  const rows = positions
    .map((h) => {
      const a = assets.find((a) => sameContract(h, a) && holdingUnit(a))
      const value = a ? h.quantity * a.price : undefined
      const daily = a?.changes['24H']
      const previous = value != null && daily != null && daily > -100 ? value / (1 + daily / 100) : undefined
      return { h, a, value, cost: h.cost * h.quantity, previous }
    })
    .sort((x, y) => (y.value ?? -1) - (x.value ?? -1))
  let total = 0,
    cost = 0,
    previous = 0,
    dailyValue = 0,
    priced = 0,
    comparable = 0
  for (const row of rows) {
    if (row.value == null) continue
    total += row.value
    cost += row.cost
    priced++
    if (row.previous != null) {
      previous += row.previous
      dailyValue += row.value
      comparable++
    }
  }
  return { rows, total, cost, priced, comparable, previous, dailyValue }
}
export function readRule(rule: Pick<Rule, 'condition' | 'id' | 'expiry'>, assets: Asset[], mood?: number) {
  if (isMood(rule.condition)) return mood
  const a = assets.find((a) => sameContract(rule, a))
  if (!a) return
  if (isPrice(rule.condition)) return a.price
  if (rule.condition === 'funding') return a.funding
  if (rule.condition === 'iv') return a.iv
  return a.changes['24H']
}
export function displayValue(c: Condition, value: number | undefined, a?: Asset) {
  if (value == null) return '—'
  if (isMood(c)) return value + tr(' 分', ' pts')
  if (isPrice(c)) {
    const number = value.toLocaleString(locale, { maximumSignificantDigits: 12 })
    if (!a) return number
    const currency = a.currency ?? a.id.split('/')[1] ?? 'USD'
    if (a.kind === 'bond') return number + '%'
    if (a.id === 'DXY') return number + tr(' 点', ' points')
    return currency === 'USD' ? '$' + number : number + ' ' + currency
  }
  return value.toLocaleString(locale, { maximumFractionDigits: c === 'funding' ? 6 : 4 }) + '%'
}
export function evaluateRules(rules: Rule[], assets: Asset[], now: number) {
  const mood = rules.some((r) => r.enabled && isMood(r.condition)) ? sentiment(assets)?.value : undefined
  const events: EventRecord[] = []
  let changed = false
  const next = rules.map((r) => {
    if (!r.enabled) return r
    const value = readRule(r, assets, mood)
    if (value == null || !Number.isFinite(value)) return r
    const above = ['above', 'rise', 'iv', 'greed'].includes(r.condition)
    const inside = above ? value >= r.threshold : value <= r.threshold
    if (!!r.inside === inside) return r
    changed = true
    if (!inside || (r.lastHit != null && now - r.lastHit < 300000)) return { ...r, inside }
    const a = assets.find((a) => sameContract(r, a))
    const prefix = isMood(r.condition) ? '' : r.id + ' '
    const text =
      prefix +
      conditions[r.condition] +
      ' ' +
      displayValue(r.condition, r.threshold, a) +
      tr('，当前 ', ', now ') +
      displayValue(r.condition, value, a) +
      (r.note ? ' · ' + r.note : '')
    events.push({ at: now, text })
    return { ...r, inside, lastHit: now }
  })
  return { rules: changed ? next : rules, events }
}
