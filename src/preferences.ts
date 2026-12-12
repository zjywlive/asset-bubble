import { readLocal } from './runtime.ts'
import { intervals, markets, type Interval } from './data.ts'
import { layouts, sizes, type Layout, type Size } from './physics.ts'
import type { BubbleColor } from './bubbleMetrics.ts'
export const units = {
  USD: '美元 USD',
  CNY: '人民币 CNY',
  JPY: '日元 JPY',
  GBP: '英镑 GBP',
  EUR: '欧元 EUR',
  CAD: '加元 CAD',
}
export const shapes = {
  circle: '圆形',
  '999': '999 边',
  '99': '99 边',
  '9': '九边形',
  '8': '八边形',
  '7': '七边形',
  '6': '六边形',
  '5': '五边形',
  square: '四边形',
  triangle: '三角形',
}
export const edges = ['circle', '999', '99', '9', '8', '7', '6', '5', 'square', 'triangle'] as const
export const colors = { change: '涨跌幅', funding: '资金费率', turnover: '换手 / IV', neutral: '中性' }
export const labels = {
  change: '涨跌幅',
  price: '当前价格',
  cap: '总市值',
  volume: '成交额',
  turnover: '换手 / IV',
  funding: '资金费率',
  rank: '规模排名',
}
export const tools = ['compare', 'battle', 'sentiment', 'scenario', 'brief', 'news'] as const
export type Tool = (typeof tools)[number]
export type Tab = 'bubble' | 'heat' | 'rank' | 'both'
export const scopes = { ...markets, holdings: '持仓' }
export const directions = { all: '全部涨跌', up: '只看上涨', down: '只看下跌' }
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
    if (strict) throw Error('偏好格式错误')
    return defaults
  }
  const out = { ...defaults }
  for (const key of Object.keys(defaults) as (keyof Prefs)[]) {
    if (!Object.hasOwn(obj, key)) continue
    const v = (obj as Record<string, unknown>)[key]
    if (validPref(key, v)) Object.assign(out, { [key]: v })
    else if (strict) throw Error('设置值无效 · ' + key)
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
  if (text.length > 200000) throw Error('文件过大')
  const doc = JSON.parse(text)
  if (
    doc?.format !== 'asset-bubble/v2' ||
    !arrayOf(doc.stars) ||
    !Array.isArray(doc.views) ||
    doc.views.length > 40 ||
    !doc.views.every(isPreset)
  )
    throw Error('请选择 Asset Bubble 的设置备份')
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
