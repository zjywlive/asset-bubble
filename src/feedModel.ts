import catalog from './catalog.json' with { type: 'json' }
import { en, tr, locale, localizeServer } from './lang.ts'
import type { Feed } from './preferences.ts'

type Story = { title: string; source: string; url?: string }
export type Headline = Story & { at: string; image?: string; symbols?: string[] }
export type MarketEvent = Story & {
  id: string
  date: string
  kind: 'earnings' | 'dividend' | 'meeting' | 'split'
  titleEn?: string
  market?: 'TWSE'
  symbol?: string
  note?: string
  noteEn?: string
  location?: string
}
export type Entry = Headline | MarketEvent
export type FeedData = { items: Entry[]; errors: string[] }
export const eventKinds = {
  earnings: tr('财报', 'Earnings'),
  dividend: tr('除息', 'Dividends'),
  meeting: tr('股东大会', 'Meetings'),
  split: tr('拆并股', 'Splits'),
}
export const titleFor = (item: Entry) => (en && 'date' in item && item.titleEn) || item.title
export const noteFor = (item: MarketEvent) => (en && item.noteEn) || item.note
export function tickers(item: Entry) {
  if ('date' in item) return item.symbol ? [item.symbol] : []
  return item.symbols ?? []
}
const stockSymbols = new Set(catalog.filter((a) => a.kind === 'stock').map((a) => a.id))
const calendarErrors: Record<string, string> = {
  earnings: eventKinds.earnings,
  dividends: eventKinds.dividend,
  splits: eventKinds.split,
  meetings: eventKinds.meeting,
}
export function errorLabel(error: string) {
  const [provider, reason] = error.split(' · ')
  return Object.hasOwn(calendarErrors, reason)
    ? provider + ' · ' + calendarErrors[reason]
    : localizeServer(error)
}

// Keep the active filter visible when one of the upstream sources drops out.
export function feedOptions(mode: Feed, items: Entry[], active: string) {
  if (mode === 'calendar') {
    const kinds = new Set<string>(items.map((i) => ('date' in i ? i.kind : '')))
    return Object.entries(eventKinds).filter(([k]) => active === k || kinds.has(k))
  }
  const sources = new Set(items.map((i) => i.source))
  if (active && active !== 'linked') sources.add(active)
  return [...sources].sort().map((s) => [s, localizeServer(s)])
}
export function matchesFeed(item: Entry, query: string, watchlist: string[] | null, kind: string) {
  const ids = tickers(item)
  if ('date' in item) {
    if (kind && kind !== item.kind) return false
    // Calendar coverage extends beyond the instruments this app can quote.
    if (watchlist && (item.market === 'TWSE' || !stockSymbols.has(item.symbol ?? ''))) return false
  } else if (kind === 'linked' ? !ids.length : kind && kind !== item.source) return false
  if (watchlist && !ids.some((id) => watchlist.includes(id))) return false
  const terms = [item.title, item.source, ...ids]
  if ('date' in item) terms.push(item.titleEn ?? '', eventKinds[item.kind], item.date)
  return terms.join(' ').toLowerCase().includes(query.trim().toLowerCase())
}

const dateLabel = new Intl.DateTimeFormat(locale, {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  weekday: 'short',
})
// Exchange dates are calendar days. Never shift them into the viewer's time zone.
export const dayLabel = (date: string) => dateLabel.format(Date.parse(date))
const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
export function age(at: string, now: number) {
  const minutes = Math.floor((now - Date.parse(at)) / 60000)
  if (minutes < -1) return new Date(at).toLocaleString(locale)
  if (minutes < 1) return tr('刚刚', 'Just now')
  if (minutes < 60) return relative.format(-minutes, 'minute')
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), 'hour')
  return relative.format(-Math.floor(minutes / 1440), 'day')
}

function escapeText(s: string) {
  return s.replace(/[\\,;]/g, '\\$&').replace(/\r\n?|\n/g, '\\n')
}
export function calendarFile(event: MarketEvent, now: Date) {
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const day = event.date.replaceAll('-', '')
  const detail = [noteFor(event), event.source].filter(Boolean).join('\n')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Asset Bubble//Market calendar//EN',
    'BEGIN:VEVENT',
    'UID:' + escapeText(event.id) + '@asset-bubble.local',
    'DTSTAMP:' + stamp,
    'DTSTART;VALUE=DATE:' + day,
    'DURATION:P1D',
    'TRANSP:TRANSPARENT',
    'SUMMARY:' + escapeText([event.symbol, titleFor(event)].filter(Boolean).join(' · ')),
    'DESCRIPTION:' + escapeText(detail),
    ...(event.location ? ['LOCATION:' + escapeText(event.location)] : []),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
  // RFC 5545 folds at 75 octets without splitting a UTF-8 character.
  const encoder = new TextEncoder()
  return lines
    .map((line) => {
      let out = '',
        size = 0
      for (const char of line) {
        const bytes = encoder.encode(char).length
        if (size + bytes > 75) {
          out += '\r\n '
          size = 1
        }
        out += char
        size += bytes
      }
      return out
    })
    .join('\r\n')
}

export function samples(mode: Feed, now: number): FeedData {
  const source = tr('模拟快讯', 'Sample news')
  if (mode === 'news') {
    const rows: [number, string[], string][] = [
      [
        6,
        ['NVDA', 'AMD'],
        tr('芯片股领涨，数据中心需求成焦点', 'Chipmakers lead as investors weigh data center demand'),
      ],
      [
        24,
        ['BTC', 'ETH'],
        tr('比特币收窄波幅，以太坊成交回升', 'Bitcoin trades in a narrow range as Ether volume picks up'),
      ],
      [
        47,
        ['AAPL'],
        tr('苹果开发者大会将聚焦端侧 AI', 'On-device AI takes center stage at Apple’s developer event'),
      ],
      [
        82,
        ['JPM'],
        tr('银行板块反弹，市场关注贷款业务展望', 'Banks rebound ahead of a fresh outlook on loan growth'),
      ],
      [
        135,
        ['TSLA'],
        tr('电动车产能扩张，市场关注交付节奏', 'Tesla deliveries in focus as EV production grows'),
      ],
      [
        220,
        ['MSFT', 'AMZN'],
        tr(
          '云服务商扩大算力投资，资本开支受关注',
          'Cloud providers expand computing capacity as spending rises',
        ),
      ],
      [368, ['SOL'], tr('链上活动回升，交易量连续三日增长', 'Solana activity picks up for a third session')],
      [510, ['NFLX'], tr('流媒体平台公布新一季内容计划', 'Netflix previews a new slate of original series')],
    ]
    return {
      errors: [],
      items: rows.map(([minutes, symbols, title]) => ({
        title,
        symbols,
        source,
        at: new Date(now - minutes * 60000).toISOString(),
      })),
    }
  }
  const date = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now))
  const days: string[] = []
  while (days.length < 5) {
    date.setUTCDate(date.getUTCDate() + 1)
    if (![0, 6].includes(date.getUTCDay())) days.push(date.toISOString().slice(0, 10))
  }
  const rows: [number, string, MarketEvent['kind'], string, string, string?][] = [
    [
      0,
      'NVDA',
      'earnings',
      tr('英伟达季度业绩发布', 'NVIDIA quarterly results'),
      tr('盘后 · 业绩说明会', 'After close · Earnings call'),
    ],
    [
      0,
      'AAPL',
      'dividend',
      tr('苹果现金股息除息日', 'Apple cash dividend ex-date'),
      tr('每股 0.25 美元', '$0.25 per share'),
    ],
    [
      0,
      'META',
      'meeting',
      tr('Meta 年度股东大会', 'Meta annual shareholder meeting'),
      tr('美东时间 10:00', '10:00 am ET'),
      tr('线上会议', 'Virtual meeting'),
    ],
    [
      1,
      'MSFT',
      'earnings',
      tr('微软公布季度财报', 'Microsoft quarterly earnings'),
      tr('收盘后发布', 'After close'),
    ],
    [
      1,
      'JPM',
      'dividend',
      tr('摩根大通普通股除息日', 'JPMorgan Chase ex-dividend date'),
      tr('每股 1.25 美元', '$1.25 per share'),
    ],
    [
      2,
      'AMD',
      'meeting',
      tr('AMD 股东投票与年度会议', 'AMD annual meeting and shareholder vote'),
      tr('美东时间 11:00', '11:00 am ET'),
      tr('线上会议', 'Virtual meeting'),
    ],
    [
      3,
      'NFLX',
      'split',
      tr('奈飞股票拆分生效', 'Netflix stock split takes effect'),
      tr('每股拆为两股', '2-for-1 split'),
    ],
    [
      4,
      'AMZN',
      'earnings',
      tr('亚马逊公布季度业绩', 'Amazon quarterly results'),
      tr('收盘后发布', 'After close'),
    ],
  ]
  return {
    errors: [],
    items: rows.map(([i, symbol, kind, title, note, location]) => ({
      id: 'sample-' + symbol,
      date: days[i],
      kind,
      symbol,
      title,
      note,
      location,
      source: tr('模拟日程', 'Sample event'),
    })),
  }
}
