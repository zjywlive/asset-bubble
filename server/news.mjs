import catalog from '../src/catalog.json' with { type: 'json' }

// Public feed directories: https://news.rthk.hk/rthk/ch/rss.feed
// and https://www.federalreserve.gov/feeds/feeds.htm
const feeds = [
  {
    source: '香港电台',
    url: 'https://rthk.hk/rthk/news/rss/c_expressnews_cfinance.xml',
    articlePrefix: 'https://news.rthk.hk/rthk/',
  },
  {
    source: '美联储',
    url: 'https://www.federalreserve.gov/feeds/press_all.xml',
    articlePrefix: 'https://www.federalreserve.gov/newsevents/pressreleases/',
  },
  {
    source: 'Nasdaq',
    url: 'https://www.nasdaq.com/feed/rssoutbound?category=Stocks',
    articlePrefix: 'https://www.nasdaq.com/articles/',
  },
  {
    source: 'Cointelegraph',
    url: 'https://cointelegraph.com/rss',
    articlePrefix: 'https://cointelegraph.com/news/',
    imagePrefix: 'https://s3-images.ctmedia.io/media/article-covers/',
  },
  {
    // https://www.cnbc.com/rss-feeds/
    source: 'CNBC',
    url: 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664',
    articlePrefix: 'https://www.cnbc.com/',
  },
]

const maxBytes = 512 * 1024
const entities = { amp: '&', apos: "'", lt: '<', gt: '>', quot: '"' }

function decode(raw) {
  return raw.replace(/&(amp|apos|lt|gt|quot|#\d{1,7}|#x[\da-fA-F]{1,6});/g, (_, key) => {
    if (entities[key]) return entities[key]
    const code = Number(key.slice(1).replace(/^x/, '0x'))
    return code <= 0x10ffff ? String.fromCodePoint(code) : '�'
  })
}

// Read plain fields only. Never expand DTDs or render embedded article HTML.
function field(item, tag) {
  const raw = item.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'))?.[1].trim() ?? ''
  if (raw.startsWith('<![CDATA[') && raw.endsWith(']]>')) return raw.slice(9, -3).trim()
  return decode(raw)
}

function thumbnail(content, feed) {
  if (!feed.imagePrefix) return
  const media = content.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '').match(/<media:content\s[^>]*>/i)?.[0]
  if (!media || !/\smedium=["']image["']/i.test(media)) return
  const raw = media.match(/\surl=["']([^"']+)["']/i)?.[1]
  if (!raw) return
  const image = URL.parse(decode(raw))
  if (image?.href.startsWith(feed.imagePrefix)) return image.href
}

// Match company/token names in headlines, never derivatives or arbitrary descriptions.
const aliases = {
  NVDA: ['輝達', '英偉達'],
  TSM: ['TSMC', '台積電'],
  AAPL: ['蘋果'],
  MSFT: ['微軟'],
  GOOGL: ['Google'],
  META: ['Meta'],
  AMZN: ['亞馬遜'],
  JPM: ['JPMorgan'],
  MSTR: ['MicroStrategy'],
  PLTR: ['Palantir'],
  MU: ['Micron'],
  DIS: ['Disney'],
  BTC: ['比特幣'],
  ETH: ['Ether', '以太幣'],
  BCH: ['比特幣現金'],
  ETC: ['以太坊經典'],
}
const ambiguous = new Set([
  'ARM',
  'NOW',
  'COST',
  'CAT',
  'COIN',
  'LINK',
  'NEAR',
  'SKY',
  'DOT',
  'ETC',
  'OP',
  'HYPE',
  'ATOM',
  'DASH',
  'RENDER',
  'GRAM',
  'APT',
  'SPY',
  'ENS',
])
const names = new Map()
const tickers = new Map()
for (const { id, kind, name, nameEn } of catalog) {
  if (kind !== 'stock' && kind !== 'crypto') continue
  tickers.set(id, kind)
  const chinese = name.includes('ETF') ? name : name.match(/^[\p{Script=Han}]{2,}/u)?.[0]
  for (const alias of [nameEn, chinese, ...(aliases[id] ?? [])]) {
    if (!alias || ['Strategy', 'Visa', 'Stellar', 'Avalanche', 'Render', 'Dash', 'Cosmos'].includes(alias))
      continue
    names.set(alias.toLowerCase(), id)
  }
}
const patterns = [...names.keys()]
  .sort((a, b) => b.length - a.length)
  .map((name) => {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return /^[a-z]/.test(name) ? '\\b' + escaped + '(?!\\w)' : escaped
  })
const namePattern = new RegExp(patterns.join('|'), 'gi')

function symbolsFor(title, listed) {
  const symbols = new Set()
  for (const [name] of title.replaceAll("'", '’').matchAll(namePattern)) {
    symbols.add(names.get(name.toLowerCase()))
  }
  for (const [, prefix, id] of title.matchAll(/(\$|\b(?:NYSE|NASDAQ):\s*)?\b([A-Z]+(?:\.B)?)\b/g)) {
    if (tickers.has(id) && (prefix || (id.length >= 3 && !ambiguous.has(id)))) symbols.add(id)
  }
  // Nasdaq attaches equity symbols even when its headline only mentions the sector.
  for (const raw of listed.split(',')) {
    const id = raw.trim()
    if (tickers.get(id) === 'stock') symbols.add(id)
  }
  // Market roundups can tag dozens of companies. Prioritize explicit headline matches.
  return [...symbols].slice(0, 4)
}

async function headlines(feed) {
  const response = await fetch(feed.url, { signal: AbortSignal.timeout(8000) })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error(`HTTP ${response.status}`)
  }
  let length = 0
  const chunks = []
  for await (const chunk of response.body) {
    length += chunk.byteLength
    if (length > maxBytes) throw new Error('响应过大')
    chunks.push(chunk)
  }
  const xml = Buffer.concat(chunks).toString('utf8')
  const items = []
  for (const item of xml.split('<item>').slice(1)) {
    const end = item.indexOf('</item>')
    if (end < 0) continue
    const content = item.slice(0, end)
    const title = field(content, 'title').replace(/\s+/g, ' ').trim()
    const url = URL.parse(field(content, 'link'))
    const time = Date.parse(field(content, 'pubDate'))
    if (!title || !url?.href.startsWith(feed.articlePrefix) || !Number.isFinite(time)) continue
    url.hash = ''
    const row = { title, url: url.href, at: new Date(time).toISOString(), source: feed.source }
    const listed = feed.source === 'Nasdaq' ? field(content, 'nasdaq:tickers') : ''
    const symbols = symbolsFor(title, listed)
    if (symbols.length) row.symbols = symbols
    const image = thumbnail(content, feed)
    if (image) row.image = image
    items.push(row)
  }
  if (!items.length) throw new Error('没有可用标题')
  return items
}

let pending
let cached
let expiresAt = 0

async function refresh() {
  const results = await Promise.allSettled(feeds.map(headlines))
  const errors = []
  const byUrl = new Map()
  results.forEach((result, i) => {
    if (result.status === 'rejected') {
      const message = result.reason?.name === 'TimeoutError' ? '请求超时' : result.reason.message
      errors.push(`${feeds[i].source} · ${message}`)
      return
    }
    for (const row of result.value) {
      const previous = byUrl.get(row.url)
      if (!previous || row.at > previous.at) byUrl.set(row.url, row)
    }
  })
  // Guarantee each source a share, then refill unused slots with the newest headlines.
  const sorted = [...byUrl.values()].sort((a, b) => b.at.localeCompare(a.at))
  const selected = new Set()
  const limit = 20
  const quota = Math.floor(limit / feeds.length)
  for (const { source } of feeds) {
    const recent = sorted.filter((row) => row.source === source).slice(0, limit)
    // Prefer relevant assets within each source's ten latest headlines.
    const candidates = recent.slice(0, 10).sort((a, b) => Number(!!b.symbols) - Number(!!a.symbols))
    for (const row of candidates.slice(0, quota)) selected.add(row)
  }
  for (const item of sorted) {
    if (selected.size >= limit) break
    selected.add(item)
  }
  const items = sorted.filter((row) => selected.has(row))
  // Respect RTHK's ten-minute TTL. Back off briefly even when all feeds fail.
  expiresAt = Date.now() + (items.length ? 600_000 : 30_000)
  cached = { items, errors }
  return cached
}

export async function getNews() {
  if (Date.now() < expiresAt) return cached
  pending ??= refresh().finally(() => {
    pending = undefined
  })
  return pending
}
