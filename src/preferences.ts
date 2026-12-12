import { tr } from './lang.ts'
import { readLocal } from './runtime.ts'
import { intervals, markets, type Interval } from './data.ts'
import { layouts, sizes, type Layout, type Size } from './physics.ts'
import type { BubbleColor } from './bubbleMetrics.ts'
export const units = {
  USD: tr('美元 USD', 'US dollar (USD)'),
  CNY: tr('人民币 CNY', 'Yuan (CNY)'),
  JPY: tr('日元 JPY', 'Yen (JPY)'),
  GBP: tr('英镑 GBP', 'Pound (GBP)'),
  EUR: tr('欧元 EUR', 'Euro (EUR)'),
  CAD: tr('加元 CAD', 'Canadian dollar (CAD)'),
}
export const shapes = {
  circle: tr('圆形', 'Circle'),
  '999': tr('999 边', '999 sides'),
  '99': tr('99 边', '99 sides'),
  '9': tr('九边形', 'Nonagon'),
  '8': tr('八边形', 'Octagon'),
  '7': tr('七边形', 'Heptagon'),
  '6': tr('六边形', 'Hexagon'),
  '5': tr('五边形', 'Pentagon'),
  square: tr('四边形', 'Square'),
  triangle: tr('三角形', 'Triangle'),
}
export const edges = ['circle', '999', '99', '9', '8', '7', '6', '5', 'square', 'triangle'] as const
export const colors = {
  change: tr('涨跌幅', 'Change'),
  funding: tr('资金费率', 'Funding'),
  turnover: tr('换手 / IV', 'Turnover / IV'),
  neutral: tr('中性', 'Neutral'),
}
export const labels = {
  change: tr('涨跌幅', 'Change'),
  price: tr('当前价格', 'Price'),
  cap: tr('总市值', 'Market cap'),
  volume: tr('成交额', 'Volume'),
  turnover: tr('换手 / IV', 'Turnover / IV'),
  funding: tr('资金费率', 'Funding'),
  rank: tr('规模排名', 'Size rank'),
}
export const feeds = ['news', 'calendar'] as const
export type Feed = (typeof feeds)[number]
export const analysisTools = ['compare', 'battle', 'sentiment', 'scenario', 'brief'] as const
export const tools = [...feeds, ...analysisTools] as const
export type Tool = (typeof tools)[number]
export type Tab = 'bubble' | 'heat' | 'rank' | 'both'
export const scopes = { ...markets, holdings: tr('持仓', 'Holdings') }
export const directions = {
  all: tr('全部涨跌', 'All moves'),
  up: tr('只看上涨', 'Gainers'),
  down: tr('只看下跌', 'Losers'),
}
export type Display = {
  period: Interval
  layout: Layout
  size: Size
  color: BubbleColor
  labels: keyof typeof labels
  shape: keyof typeof shapes
}
export type Prefs = Display & {
  reference: keyof typeof units
  theme: 'dark' | 'light' | 'auto'
  palette: 'global' | 'cn' | 'accessible'
  motion: 'system' | 'on' | 'off'
  limit: number
  ticker: boolean
  offline: boolean
  stream: boolean
  refresh: number
  magnet: boolean
  sound: boolean
  soundTheme: 'glass' | 'retro' | 'zen'
  elasticity: number
  radar: boolean
  showSectors: boolean
  summary: boolean
  collapsed: boolean
  hiddenTools: Tool[]
  hidden: string[]
}
export type Filter = { scope: string; sector: string; direction: keyof typeof directions; mixed: string[] }
export type Preset = Display & Filter & { name: string; tab: Tab }
export const mixedKinds = ['stock', 'crypto', 'forex', 'commodity', 'bond', 'option', 'perp']
export const baseFilter: Filter = { scope: 'all', sector: '', direction: 'all', mixed: mixedKinds }
export const defaults: Prefs = {
  period: '24H',
  layout: 'free',
  size: 'weight',
  color: 'change',
  labels: 'change',
  shape: 'circle',
  reference: 'USD',
  theme: 'dark',
  palette: 'global',
  motion: 'system',
  limit: 0,
  offline: false,
  stream: true,
  refresh: 60,
  magnet: false,
  sound: false,
  soundTheme: 'glass',
  elasticity: 65,
  radar: true,
  ticker: false,
  showSectors: true,
  summary: true,
  collapsed: false,
  hiddenTools: [],
  hidden: [],
}
const arrayOf = (v: unknown, allowed?: readonly string[]) =>
  Array.isArray(v) &&
  v.length <= 500 &&
  new Set(v).size === v.length &&
  v.every((x) => typeof x === 'string' && !!x.trim() && x.length <= 64 && (!allowed || allowed.includes(x)))
const enums: Partial<Record<keyof Prefs, readonly unknown[]>> = {
  period: intervals,
  layout: Object.keys(layouts),
  size: Object.keys(sizes),
  color: Object.keys(colors),
  labels: Object.keys(labels),
  shape: edges,
  reference: Object.keys(units),
  theme: ['dark', 'light', 'auto'],
  palette: ['global', 'cn', 'accessible'],
  motion: ['system', 'on', 'off'],
  limit: [0, 20, 40, 60, 90, 100, 150],
  refresh: [0, 60, 180, 300, 900],
  soundTheme: ['glass', 'retro', 'zen'],
}
export function validPref(k: keyof Prefs, v: unknown) {
  if (k === 'elasticity') return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 100
  if (k === 'hiddenTools' || k === 'hidden') return arrayOf(v, k === 'hiddenTools' ? tools : undefined)
  return enums[k]?.includes(v) ?? typeof v === 'boolean'
}
export function cleanPrefs(obj: unknown, strict = false): Prefs {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    if (strict) throw Error(tr('偏好格式错误', 'Invalid preferences'))
    return defaults
  }
  const out = { ...defaults }
  for (const key of Object.keys(defaults) as (keyof Prefs)[]) {
    if (!Object.hasOwn(obj, key)) continue
    const v = (obj as Record<string, unknown>)[key]
    if (validPref(key, v)) Object.assign(out, { [key]: v })
    else if (strict) throw Error(tr('设置值无效 · ', 'Invalid setting · ') + key)
  }
  return out
}
export function display({ period, layout, size, color, labels, shape }: Prefs): Display {
  return { period, layout, size, color, labels, shape }
}
export function isPreset(v: unknown): v is Preset {
  if (!v || typeof v !== 'object') return false
  const p = v as Preset
  return (
    typeof p.name === 'string' &&
    p.name.trim().length > 0 &&
    p.name.length <= 32 &&
    typeof p.sector === 'string' &&
    p.sector.length < 60 &&
    typeof p.scope === 'string' &&
    Object.hasOwn(scopes, p.scope) &&
    typeof p.direction === 'string' &&
    Object.hasOwn(directions, p.direction) &&
    ['bubble', 'heat', 'rank', 'both'].includes(p.tab) &&
    arrayOf(p.mixed, mixedKinds) &&
    p.mixed.length > 0 &&
    (Object.keys(display(defaults)) as (keyof Display)[]).every((k) => validPref(k, p[k]))
  )
}
export function parseBackup(text: string) {
  if (text.length > 200000) throw Error(tr('文件过大', 'File too large'))
  const doc = JSON.parse(text)
  if (
    doc?.format !== 'asset-bubble/v2' ||
    !arrayOf(doc.stars) ||
    !Array.isArray(doc.views) ||
    doc.views.length > 40 ||
    !doc.views.every(isPreset)
  )
    throw Error(tr('请选择 Asset Bubble 的设置备份', 'Choose an Asset Bubble backup'))
  return {
    preferences: cleanPrefs(doc.preferences, true),
    stars: doc.stars as string[],
    views: doc.views as Preset[],
  }
}
export function loadPrefs() {
  let saved
  try {
    saved = JSON.parse(readLocal('ab:prefs:v2') ?? 'null')
  } catch {}
  if (saved) return cleanPrefs(saved)
  const legacy: Record<string, unknown> = {}
  for (const k of Object.keys(defaults)) {
    try {
      const raw = readLocal('ab:' + k)
      if (raw != null) legacy[k] = JSON.parse(raw)
    } catch {}
  }
  return cleanPrefs(legacy)
}
export function pageLimit(area: number, limit: number, zoom: number) {
  const count = Math.max(4, Math.min(100, Math.round(area / 9250)))
  return Math.max(1, Math.min(Math.floor(area / 3550) || 1, Math.round((limit || count) / zoom ** 2), 150))
}
