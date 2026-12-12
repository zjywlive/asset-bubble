import assert from 'node:assert/strict'
import test from 'node:test'
import {
  age,
  calendarFile,
  dayLabel,
  errorLabel,
  feedOptions,
  matchesFeed,
  samples,
  tickers,
} from '../src/feedModel.ts'
import { cleanPrefs } from '../src/preferences.ts'

const now = Date.parse('2026-12-12T18:00:00Z')
const example = samples('calendar', now).items[0]

test('demo feeds have no live articles or images and preserve exchange dates over the weekend', () => {
  const calendar = samples('calendar', now).items
  const news = samples('news', now).items
  assert.equal(example.date, '2026-12-14')
  assert.match(dayLabel(example.date), /12月14日/)
  assert.equal(new Set(calendar.map((i) => i.kind)).size, 4)
  assert.ok([...calendar, ...news].every((item) => !item.url && !item.image && tickers(item).length))
  assert.ok(news.every((i, index) => !index || i.at < news[index - 1].at))
  assert.ok(calendar.every((i, index) => !index || i.date >= calendar[index - 1].date))
  assert.deepEqual(cleanPrefs({ hiddenTools: ['calendar', 'news'] }).hiddenTools, ['calendar', 'news'])
})

test('watchlist, source, ticker, title, event and date filters compose', () => {
  const story = {
    title: 'Market open',
    at: new Date(now).toISOString(),
    source: 'Nasdaq',
    symbols: ['AAPL', 'NVDA'],
  }
  assert.ok(matchesFeed(story, ' nvda ', ['AAPL'], 'linked'))
  assert.ok(matchesFeed(story, 'Open', null, 'Nasdaq'))
  assert.ok(!matchesFeed(story, '', null, 'CNBC'))
  assert.ok(!matchesFeed(story, '', [], ''))
  assert.ok(!matchesFeed({ ...story, symbols: [] }, '', null, 'linked'))
  assert.ok(matchesFeed(example, '英伟达', ['NVDA'], 'earnings'))
  assert.ok(matchesFeed(example, '2026-12-14', null, ''))
  assert.ok(!matchesFeed(example, '', null, 'dividend'))
  assert.ok(!matchesFeed({ ...example, market: 'TWSE' }, '', ['NVDA'], ''))
})

test('news ages cross minute, hour and day boundaries without rounding up', () => {
  const ago = (n) => age(new Date(now - n * 60000).toISOString(), now)
  assert.equal(ago(0), '刚刚')
  assert.match(ago(59), /59.*分/)
  assert.match(ago(60), /1.*小时/)
  assert.equal(ago(1440), '昨天')
})

test('calendar export is an all-day event with stable UID, CRLF and folded, escaped UTF-8 text', () => {
  const event = {
    ...example,
    title: '公司'.repeat(20) + ', A;B',
    location: 'A\r\nATTENDEE:bad',
    note: 'C:\\venue',
  }
  const text = calendarFile(event, new Date(now))
  const lines = text.split('\r\n')
  assert.ok(lines.every((l) => Buffer.byteLength(l) <= 75))
  assert.ok(lines.includes('DTSTART;VALUE=DATE:20261214'))
  assert.ok(lines.includes('DURATION:P1D'))
  assert.ok(lines.includes('DTSTAMP:20261212T180000Z'))
  assert.ok(lines.includes('UID:sample-NVDA@asset-bubble.local'))
  assert.ok(lines.includes('LOCATION:A\\nATTENDEE:bad'))
  assert.ok(text.replaceAll('\r\n ', '').includes('公司'.repeat(20) + '\\, A\\;B'))
  assert.ok(!text.includes('\r\nATTENDEE:'))
  assert.ok(text.endsWith('END:VCALENDAR\r\n'))
})

test('filters stay selectable when a source is missing and unquoted holdings can still match', () => {
  assert.deepEqual(feedOptions('news', [], 'Nasdaq'), [['Nasdaq', 'Nasdaq']])
  assert.deepEqual(feedOptions('news', [], 'linked'), [])
  assert.deepEqual(feedOptions('calendar', [], 'meeting'), [['meeting', '股东大会']])
  assert.ok(matchesFeed(example, '', ['NVDA'], ''))
  assert.ok(!matchesFeed({ ...example, symbol: 'BTC' }, '', ['BTC'], ''))
  assert.ok(!matchesFeed(example, '', null, 'linked'))
  assert.equal(errorLabel('TWSE · meetings'), 'TWSE · 股东大会')
})
