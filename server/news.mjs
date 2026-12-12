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
]

const maxBytes = 512 * 1024
const entities = { amp: '&', apos: "'", lt: '<', gt: '>', quot: '"' }

// Only the three plain text fields used by these RSS 2.0 feeds. Never expand DTDs.
function field(item, tag) {
  const raw = item.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'))?.[1].trim() ?? ''
  if (raw.startsWith('<![CDATA[') && raw.endsWith(']]>')) return raw.slice(9, -3).trim()
  return raw.replace(/&(amp|apos|lt|gt|quot|#\d{1,7}|#x[\da-fA-F]{1,6});/g, (_, key) => {
    if (entities[key]) return entities[key]
    const code = Number(key.slice(1).replace(/^x/, '0x'))
    return code <= 0x10ffff ? String.fromCodePoint(code) : '�'
  })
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
    items.push({ title, url: url.href, at: new Date(time).toISOString(), source: feed.source })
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
  const items = [...byUrl.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20)
  // Respect RTHK's ten-minute TTL. Back off briefly even when both feeds fail.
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
