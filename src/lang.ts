import { demoBuild } from './runtime.ts'

export type Language = 'en' | 'zh'

function selectedLanguage(): Language {
  if (typeof window === 'undefined') return 'zh'
  const requested = new URLSearchParams(location.search).get('lang')
  if (requested === 'en' || requested === 'zh') return requested
  if (!demoBuild) {
    try {
      const saved = localStorage.getItem('ab:language')
      if (saved === 'en' || saved === 'zh') return saved
    } catch {
      /* Storage is optional. */
    }
  }
  return demoBuild ? 'en' : 'zh'
}
export const language = selectedLanguage()
export const en = language === 'en'
export const locale = en ? 'en-US' : 'zh-CN'
export const tr = (zh: string, english: string) => (en ? english : zh)
export function switchLanguage() {
  const next = en ? 'zh' : 'en'
  if (!demoBuild)
    try {
      localStorage.setItem('ab:language', next)
    } catch {}
  const url = new URL(location.href)
  url.searchParams.set('lang', next)
  location.assign(url.href)
}
// Filter presets created before the language selector store their sector in Chinese.
const sectors: Record<string, string> = {
  半导体: 'Semiconductors',
  科技: 'Technology',
  消费: 'Consumer',
  金融: 'Financials',
  医药: 'Health care',
  工业能源: 'Industrials & energy',
  指数基金: 'ETFs',
  公链: 'Layer 1',
  模因币: 'Meme coins',
  隐私币: 'Privacy coins',
  基础设施: 'Infrastructure',
  真实资产: 'Real-world assets',
  去中心化金融: 'DeFi',
  二层网络: 'Layer 2',
  存储: 'Storage',
  'AI 算力': 'AI compute',
  外汇: 'FX',
  贵金属: 'Metals',
  原油: 'Crude oil',
  美债: 'Treasuries',
  永续合约: 'Perpetuals',
  看涨期权: 'Calls',
  看跌期权: 'Puts',
}
const sectorKeys = new Map(Object.entries(sectors).map(([zh, english]) => [english, zh]))
export function sectorLabel(value: string, english = en) {
  return english ? (Object.hasOwn(sectors, value) ? sectors[value] : value) : (sectorKeys.get(value) ?? value)
}

// The HTTP API stays backwards compatible with Chinese clients. Translate
// source names and known server diagnostics, leaving news articles untouched.
const sourceTerms: Record<string, string> = {
  '自定义行情源暂不可用，已切回公开行情': 'Custom feed unavailable. Using public quotes.',
  自定义行情源报告了部分异常: 'The custom feed reported missing or incomplete data.',
  自定义行情源暂不可用: 'Custom feed unavailable',
  标的或周期无效: 'Invalid symbol or interval',
  金银现货暂缺完整开高低收数据: 'Complete OHLC data is unavailable for spot gold and silver.',
  '该标的不支持 K 线': 'Candles are unavailable for this asset.',
  '暂无该标的的 K 线': 'No candles for this asset.',
  '暂无近期 K 线': 'No recent candles.',
  '所选周期没有完整的 K 线': 'No complete candles for this interval.',
  'K 线暂时不可用，请稍后重试': 'Candles could not be loaded. Try again later.',
  本地模拟: 'Simulated',
  '自定义 · ': 'Custom · ',
  '回放 · ': 'Replay · ',
  'Nasdaq 市值': 'Nasdaq market cap',
  'Coinbase 汇率': 'Coinbase FX',
  'Binance 资金费率': 'Binance funding',
  'Binance 未平仓量': 'Binance open interest',
  'Binance K 线': 'Binance candles',
  项没有可用报价: 'quotes unavailable',
  香港电台: 'RTHK',
  美联储: 'Federal Reserve',
  响应过大: 'Response too large',
  没有可用标题: 'No headlines available',
  请求超时: 'Request timed out',
  超时: 'timed out',
  暂缺或数据过期: 'missing or stale',
  暂不可用: 'unavailable',
  数据异常: 'invalid quote',
  稳定币: 'stablecoins',
}
export function localizeServer(text: string): string {
  if (!en || !/[\u3400-\u9fff]/.test(text)) return text
  for (const [source, translation] of Object.entries(sourceTerms)) text = text.replaceAll(source, translation)
  return text
}
