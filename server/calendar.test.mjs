import assert from 'node:assert/strict'
import test from 'node:test'

const now = Date.parse('2026-12-12T18:00:00Z')
const header = 'symbol,name,reportDate,fiscalDateEnding,estimate,currency,timeOfTheDay'
const row = 'ORCL,ORACLE CORPORATION,2026-12-14,2026-11-30,1.56,USD,post-market'
const dividend = {
  symbol: 'META',
  companyName: 'Meta Platforms',
  dividend_Rate: 0.525,
  dividend_Ex_Date: '12/14/2026',
  payment_Date: '1/1/2027',
}
const nasdaq = (data) => Response.json({ status: { rCode: 200 }, data })
const twse = 'https://openapi.twse.com.tw/v1/opendata/t187ap41_L'

test('merges expected earnings, ex-dividends and splits, caps daily groups and caches requests', async (t) => {
  const { getCalendar } = await import('./calendar.mjs?merge')
  t.mock.method(Date, 'now', () => now)
  let active = 0
  let peak = 0
  const request = t.mock.method(globalThis, 'fetch', async (url, { signal, redirect }) => {
    assert.ok(signal instanceof AbortSignal)
    assert.equal(redirect, 'error')
    peak = Math.max(peak, ++active)
    await Promise.resolve()
    active--
    if (url === twse) return Response.json([])
    if (url.includes('alphavantage'))
      return new Response(
        [
          header,
          row,
          row,
          'ABC,"ABC, Inc.",2026-12-14,2026-11-30,,USD,',
          'XYZ,Other,2026-12-28,2026-11-30,,USD,',
          'BAD!,Invalid,2026-12-14,2026-11-30,,USD,',
        ].join('\r\n'),
      )
    if (url.endsWith('/splits'))
      return nasdaq({
        rows: [
          { symbol: 'CENN', executionDate: '12/15/2026', ratio: '1:25', name: 'Cenntro' },
          { symbol: 'OLD', executionDate: '12/11/2026', name: 'Expired' },
        ],
      })
    const rows = Array.from({ length: 10 }, (_, i) => ({ ...dividend, symbol: 'AA' + i }))
    return nasdaq({ calendar: { rows: [...rows, dividend] } })
  })
  const [a, b] = await Promise.all([getCalendar(), getCalendar()])
  assert.equal(a, b)
  assert.equal(await getCalendar(), a)
  assert.equal(request.mock.callCount(), 13)
  assert.equal(peak, 4)
  assert.deepEqual(a.errors, [])
  assert.equal(a.items.length, 11)
  assert.equal(a.items[0].symbol, 'META')
  assert.equal(a.items[0].noteEn, '$0.525 per share · Payable 2027-01-01')
  assert.equal(a.items[1].symbol, 'ORCL')
  assert.match(a.items[1].title, /预计/)
  assert.match(a.items[1].noteEn, /After close · EPS estimate 1.56 USD/)
  assert.equal(a.items.find((item) => item.symbol === 'ABC').titleEn, 'ABC, Inc. · Expected earnings')
  assert.equal(a.items.at(-1).noteEn, 'Ratio 1:25')
})

test('uses US Eastern dates and expires its cache at midnight even before TTL', async (t) => {
  const { getCalendar } = await import('./calendar.mjs?eastern')
  let time = Date.parse('2026-12-15T04:59:59Z')
  t.mock.method(Date, 'now', () => time)
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === twse) return Response.json([])
    if (url.includes('alphavantage'))
      return new Response([header, row, row.replace('12-14', '12-22')].join('\n'))
    return nasdaq({ rows: null, calendar: { rows: null } })
  })
  assert.equal((await getCalendar()).items[0].date, '2026-12-14')
  time += 1000
  assert.equal((await getCalendar()).items[0].date, '2026-12-22')
})

test('uses Taipei dates for TWSE notices, rejects invalid dates and only exposes meeting fields', async (t) => {
  const { getCalendar } = await import('./calendar.mjs?taipei')
  let time = Date.parse('2026-12-12T15:59:59Z')
  t.mock.method(Date, 'now', () => time)
  const meeting = {
    公司代號: '1558',
    公司名稱: '伸興',
    '股東常(臨時)會': '臨時會',
    開會日期: '1151224',
    開會地點: '台中市',
    聯絡電話: 'private',
  }
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === twse)
      return Response.json([
        meeting,
        meeting,
        null,
        { ...meeting, 公司代號: 'META' },
        { ...meeting, 公司名稱: '' },
        { ...meeting, 開會日期: '0000000' },
        { ...meeting, 開會日期: '1151227' },
        { ...meeting, 開會日期: '1151212', 公司代號: '1234', 開會地點: null, '股東常(臨時)會': '常會' },
        { ...meeting, 開會日期: '1151226', 公司代號: '9999' },
      ])
    if (url.includes('alphavantage')) return new Response(header + '\n' + row)
    return nasdaq({ rows: null, calendar: { rows: null } })
  })
  const before = await getCalendar()
  assert.deepEqual(before.errors, [])
  assert.deepEqual(
    before.items.map((entry) => entry.symbol),
    ['1234', 'ORCL', '1558'],
  )
  assert.match(before.items[0].titleEn, /Annual shareholder/)
  assert.equal(before.items[0].location, undefined)
  const event = before.items.at(-1)
  assert.equal(event.date, '2026-12-24')
  assert.equal(event.kind, 'meeting')
  assert.equal(event.market, 'TWSE')
  assert.equal(event.source, 'TWSE')
  assert.equal(event.location, '台中市')
  assert.equal(event.url, 'https://data.gov.tw/en/datasets/33460')
  assert.match(event.title, /伸興 临时股东大会/)
  assert.match(event.titleEn, /Extraordinary shareholder/)
  assert.doesNotMatch(JSON.stringify(before), /private/)
  time += 1000
  assert.deepEqual(
    (await getCalendar()).items.map((entry) => entry.symbol),
    ['ORCL', '1558', '9999'],
  )
})

test('keeps partial results and reports bounded, source-specific errors without upstream details', async (t) => {
  const { getCalendar } = await import('./calendar.mjs?partial')
  t.mock.method(Date, 'now', () => now)
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.includes('alphavantage')) return new Response('x'.repeat(1024 * 1024 + 1))
    if (url.endsWith('/splits')) throw new DOMException('private details', 'TimeoutError')
    if (url.endsWith('12-14')) return nasdaq({ calendar: { rows: [dividend] } })
    return new Response('private details', { status: 503 })
  })
  const { items, errors } = await getCalendar()
  assert.equal(items.length, 1)
  assert.equal(items[0].symbol, 'META')
  assert.deepEqual(errors, [
    'Alpha Vantage · earnings',
    'Nasdaq · dividends',
    'Nasdaq · splits',
    'TWSE · meetings',
  ])
})

test('never synthesizes missing events when the feed is stale or unavailable', async (t) => {
  const { getCalendar } = await import('./calendar.mjs?offline')
  t.mock.method(Date, 'now', () => now)
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.includes('alphavantage')
      ? new Response(header + '\n' + row.replace('12-14', '11-11'))
      : Response.json({ status: { rCode: 500 } }),
  )
  const result = await getCalendar()
  assert.deepEqual(result.items, [])
  assert.equal(result.errors.length, 4)
})
