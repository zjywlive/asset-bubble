import assert from 'node:assert/strict'
import test from 'node:test'

const hk = 'https://news.rthk.hk/rthk/ch/component/k2/'
const fed = 'https://www.federalreserve.gov/newsevents/pressreleases/'
const item = (url, title, date) =>
  `<item><title>${title}</title><link>${url}</link><pubDate>${date}</pubDate></item>`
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
    return rss(item(`<![CDATA[${fed}x.htm]]>`, 'F&amp;G &#65;', `<![CDATA[${early}]]>`))
  })
  const [first, second] = await Promise.all([getNews(), getNews()])
  assert.deepEqual(first, {
    items: [
      { source: '香港电台', title: '股市 A&B', at: '2026-12-12T00:06:33.000Z', url: hk + '123.htm' },
      { source: '美联储', title: 'F&G A', at: '2026-12-11T16:00:00.000Z', url: fed + 'x.htm' },
    ],
    errors: [],
  })
  assert.deepEqual(second, first)
  assert.deepEqual(await getNews(), first)
  assert.equal(f.mock.callCount(), 2)
})

test('returns latest 20 during partial outages', async (t) => {
  const { getNews } = await import('./news.mjs?partial')
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.includes('rthk.hk')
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
  assert.deepEqual(errors, ['香港电台 · HTTP 503'])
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
  assert.deepEqual(failed, { items: [], errors: ['香港电台 · 请求超时', '美联储 · 响应过大'] })
  await getNews()
  assert.equal(f.mock.callCount(), 2)
  clock.mock.mockImplementation(() => now + 31_000)
  f.mock.mockImplementation(async () => rss('<item>'))
  assert.deepEqual((await getNews()).errors, ['香港电台 · 没有可用标题', '美联储 · 没有可用标题'])
  assert.equal(f.mock.callCount(), 4)
})
