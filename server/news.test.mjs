import assert from 'node:assert/strict'
import test from 'node:test'

const hk = 'https://news.rthk.hk/rthk/ch/component/k2/'
const fed = 'https://www.federalreserve.gov/newsevents/pressreleases/'
const nasdaq = 'https://www.nasdaq.com/articles/'
const ct = 'https://cointelegraph.com/news/'
const cnbc = 'https://www.cnbc.com/'
const sources = ['香港电台', '美联储', 'Nasdaq', 'Cointelegraph', 'CNBC']
const item = (url, title, date, media = '') =>
  `<item><title>${title}</title><link>${url}</link><pubDate>${date}</pubDate>${media}</item>`
const rss = (content) => new Response(`<rss><channel>${content}</channel></rss>`)

test('merges real feed formats, only returns trusted links and ISO dates, coalesces and caches', async (t) => {
  const { getNews } = await import('./news.mjs?merge')
  const early = 'Fri, 11 Dec 2026 16:00:00 GMT'
  const late = 'Sat, 12 Dec 2026 08:06:33 +0800'
  const f = t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    assert.ok(signal instanceof AbortSignal)
    if (url.includes('rthk.hk'))
      return rss(
        item(hk + '123.htm#old', 'Old', early) +
          item(hk + '123.htm', '<![CDATA[股市  A&B]]>', late) +
          item('https://news.rthk.hk.example.org/rthk/', 'Invalid', late) +
          item('javascript:alert(1)', 'Unsafe', late) +
          item(hk + 'bad.htm', 'Bad date', 'bogus'),
      )
    if (url.includes('nasdaq')) return rss(item(nasdaq + '1', 'Apple stocks', early))
    if (url.includes('cointelegraph')) return rss(item(ct + '1', 'bitcoin rises', early))
    if (url.includes('cnbc')) return rss(item(cnbc + '1', 'NVDA earnings', early))
    return rss(item(`<![CDATA[${fed}x.htm]]>`, 'F&amp;G &#65;', `<![CDATA[${early}]]>`))
  })
  const [first, second] = await Promise.all([getNews(), getNews()])
  assert.deepEqual(first, {
    items: [
      {
        source: '香港电台',
        title: '股市 A&B',
        at: '2026-12-12T00:06:33.000Z',
        url: hk + '123.htm',
      },
      { source: '美联储', title: 'F&G A', at: '2026-12-11T16:00:00.000Z', url: fed + 'x.htm' },
      {
        source: 'Nasdaq',
        title: 'Apple stocks',
        at: '2026-12-11T16:00:00.000Z',
        url: nasdaq + '1',
        symbols: ['AAPL'],
      },
      {
        source: 'Cointelegraph',
        title: 'bitcoin rises',
        at: '2026-12-11T16:00:00.000Z',
        url: ct + '1',
        symbols: ['BTC'],
      },
      {
        source: 'CNBC',
        title: 'NVDA earnings',
        at: '2026-12-11T16:00:00.000Z',
        url: cnbc + '1',
        symbols: ['NVDA'],
      },
    ],
    errors: [],
  })
  assert.deepEqual(second, first)
  assert.deepEqual(await getNews(), first)
  assert.equal(f.mock.callCount(), sources.length)
})

test('returns latest 20 during partial outages', async (t) => {
  const { getNews } = await import('./news.mjs?partial')
  t.mock.method(globalThis, 'fetch', async (url) =>
    !url.includes('federalreserve')
      ? new Response(null, { status: 503 })
      : rss(
          Array.from({ length: 30 }, (_, i) =>
            item(fed + i, String(i), new Date(2026, 0, i + 1).toUTCString()),
          ).join(''),
        ),
  )
  const { items, errors } = await getNews()
  assert.equal(items.length, 20)
  assert.equal(items[0].title, '29')
  assert.equal(items[19].title, '10')
  assert.deepEqual(
    errors,
    sources.filter((s) => s !== '美联储').map((s) => s + ' · HTTP 503'),
  )
})

test('fails closed on oversize, timeout and malformed feeds and retries after backoff', async (t) => {
  const { getNews } = await import('./news.mjs?failed')
  const now = Date.now()
  const clock = t.mock.method(Date, 'now', () => now)
  const f = t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('rthk.hk')) throw new DOMException('Timeout', 'TimeoutError')
    return rss('x'.repeat(512 * 1024))
  })
  const failed = await getNews()
  assert.deepEqual(failed, {
    items: [],
    errors: ['香港电台 · 请求超时', ...sources.slice(1).map((s) => s + ' · 响应过大')],
  })
  await getNews()
  assert.equal(f.mock.callCount(), sources.length)
  clock.mock.mockImplementation(() => now + 31_000)
  f.mock.mockImplementation(async () => rss('<item>'))
  assert.deepEqual(
    (await getNews()).errors,
    sources.map((s) => s + ' · 没有可用标题'),
  )
  assert.equal(f.mock.callCount(), sources.length * 2)
})

test('accepts image media only from the matching publisher and links known assets conservatively', async (t) => {
  const { getNews } = await import('./news.mjs?media')
  const date = 'Fri, 11 Dec 2026 16:00:00 GMT'
  const image = (src) => `<media:content medium="image" url="${src}" />`
  const cover = 'https://s3-images.ctmedia.io/media/article-covers/bitcoin.jpg'
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('cointelegraph')) {
      return rss(
        item(ct + 'a', 'Bitcoin Cash and Ethereum Classic', date, image(cover + '?w=40&amp;h=30')) +
          item(
            ct + 'e',
            'Coinbase',
            date,
            image('https://s3-images.ctmedia.io.fake.org/media/article-covers/1'),
          ) +
          item(ct + 'f', 'TSMC', date, image('http://s3-images.ctmedia.io/media/article-covers/1')) +
          item(
            ct + 'g',
            'Google',
            date,
            image('https://s3-images.ctmedia.io@fake.org/media/article-covers/1'),
          ) +
          item(
            ct + 'h',
            'Apple',
            date,
            `<description><![CDATA[<img src="${cover}"/>${image(cover)}]]></description>`,
          ) +
          item(ct + 'i', 'Disney', date, `<media:content medium="video" url="${cover}"/>`),
      )
    }
    if (url.includes('rthk')) return rss(item(hk + 'b', '英偉達及微软上漲', date, image(cover)))
    if (!url.includes('nasdaq')) return new Response(null, { status: 503 })
    return rss(
      item(nasdaq + 'c', 'Nvidia (NVDA) and $V', date) +
        item(nasdaq + 'd', 'V MA CAT NOW LINK Strategy visa Bitcoinish', date, image(cover)),
    )
  })
  const { items } = await getNews()
  const byUrl = new Map(items.map((row) => [row.url, row]))
  assert.equal(byUrl.get(ct + 'a').image, cover + '?w=40&h=30')
  assert.deepEqual(byUrl.get(ct + 'a').symbols, ['BCH', 'ETC'])
  assert.deepEqual(byUrl.get(hk + 'b').symbols, ['NVDA', 'MSFT'])
  assert.deepEqual(byUrl.get(nasdaq + 'c').symbols, ['NVDA', 'V'])
  assert.equal(byUrl.get(nasdaq + 'd').symbols, undefined)
  assert.equal(items.filter((row) => row.image).length, 1)
})

test('reserves space for slower sources and recent asset news while keeping date order', async (t) => {
  const { getNews } = await import('./news.mjs?balance')
  t.mock.method(globalThis, 'fetch', async (url) => {
    const prefix = url.includes('rthk') ? hk : url.includes('cnbc') ? cnbc : null
    if (!prefix) return new Response(null, { status: 503 })
    return rss(
      Array.from({ length: 30 }, (_, i) =>
        item(
          prefix + i,
          i === 21 ? 'Tesla' : String(i),
          new Date(2026, prefix === hk ? 1 : 0, i + 1).toUTCString(),
        ),
      ).join(''),
    )
  })
  const { items } = await getNews()
  assert.equal(items.length, 20)
  assert.equal(items.filter((row) => row.source === 'CNBC').length, 4)
  assert.equal(items.at(-1).url, cnbc + '21')
  assert.ok(items.every((row, i) => !i || row.at <= items[i - 1].at))
})

test('uses Nasdaq issuer tags with stock-only matching and limits broad market roundups', async (t) => {
  const { getNews } = await import('./news.mjs?issuers')
  const date = 'Fri, 11 Dec 2026 16:00:00 GMT'
  const tags = '<nasdaq:tickers>MA, MA, BTC, FAKE, V, ADBE, MSFT, NVDA</nasdaq:tickers>'
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('nasdaq')) return rss(item(nasdaq + 'stocks', 'Apple leads gains', date, tags))
    if (url.includes('cnbc')) return rss(item(cnbc + 'a', 'Markets', date, tags))
    return new Response(null, { status: 503 })
  })
  const { items } = await getNews()
  assert.deepEqual(items.find((i) => i.source === 'Nasdaq').symbols, ['AAPL', 'MA', 'V', 'ADBE'])
  assert.equal(items.find((i) => i.source === 'CNBC').symbols, undefined)
})
