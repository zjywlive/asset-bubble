import catalog from '../src/catalog.json' with { type: 'json' }

// The public CSV example in https://www.alphavantage.co/documentation/#earnings-calendar
const earningsUrl = 'https://www.alphavantage.co/query?function=EARNINGS_CALENDAR&horizon=3month&apikey=demo'
const nasdaq = 'https://api.nasdaq.com/api/calendar/'
const twse = 'https://openapi.twse.com.tw/v1/opendata/t187ap41_L'
const stocks = new Map(catalog.filter((asset) => asset.kind === 'stock').map((asset) => [asset.id, asset]))
const easternDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' })
const taipeiDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' })
const day = 86_400_000
const isoDay = (time) => new Date(time).toISOString().slice(0, 10)

function usDate(value) {
  const parts = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value)
  if (!parts) return
  const [, month, date, year] = parts
  const iso = year + '-' + month.padStart(2, '0') + '-' + date.padStart(2, '0')
  if (Number.isFinite(Date.parse(iso)) && isoDay(iso) === iso) return iso
}

async function read(url, signal) {
  const response = await fetch(url, {
    signal,
    redirect: 'error',
    headers: { 'user-agent': 'AssetBubble/1.0' },
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw Error()
  }
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    size += chunk.byteLength
    if (size > 1024 * 1024) throw Error()
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function earnings(text, dates) {
  const [header, ...lines] = text.trim().split(/\r?\n/)
  if (header !== 'symbol,name,reportDate,fiscalDateEnding,estimate,currency,timeOfTheDay') throw Error()
  const items = []
  let current = false
  for (const line of lines) {
    // Only the company name may contain embedded commas or doubled quotes.
    const fields = /^([^,]+),("(?:[^"]|"")*"|[^,]*),([^,]+),[^,]*,([^,]*),([^,]*),([^,]*)$/.exec(line)
    if (!fields) continue
    if (fields[3] >= dates.values().next().value && /^\d{4}-\d\d-\d\d$/.test(fields[3])) current = true
    if (!dates.has(fields[3]) || !fields[2].trim()) continue
    const [, symbol, name, date, estimate, currency, session] = fields
    const company = name.replace(/^"|"$/g, '').replaceAll('""', '"')
    const time =
      session === 'pre-market'
        ? ['盘前', 'Before open']
        : session === 'post-market'
          ? ['盘后', 'After close']
          : []
    const eps =
      /^-?\d+(\.\d+)?$/.test(estimate) && /^[A-Z]{3}$/.test(currency) ? estimate + ' ' + currency : ''
    items.push({
      symbol,
      date,
      kind: 'earnings',
      source: 'Alpha Vantage',
      url: earningsUrl,
      title: (stocks.get(symbol)?.name || company) + ' 预计公布财报',
      titleEn: (stocks.get(symbol)?.nameEn || company) + ' · Expected earnings',
      note: [time[0], eps && '预期每股收益 ' + eps].filter(Boolean).join(' · '),
      noteEn: [time[1], eps && 'EPS estimate ' + eps].filter(Boolean).join(' · '),
    })
  }
  if (!current) throw Error()
  return items
}

function corporateActions(text, dates, exDate) {
  const { data, status } = JSON.parse(text)
  if (status?.rCode !== 200) throw Error()
  const rows = exDate ? data.calendar.rows : data.rows
  if (rows === null) return []
  if (!Array.isArray(rows)) throw Error()
  const items = []
  for (const row of rows) {
    const date = usDate(exDate ? row?.dividend_Ex_Date : row?.executionDate)
    if (!dates.has(date) || (exDate && date !== exDate)) continue
    const symbol = row.symbol
    const company = exDate ? row.companyName : row.name
    if (typeof company !== 'string' || !company.trim()) continue
    const name = stocks.get(symbol)?.name || company
    const nameEn = stocks.get(symbol)?.nameEn || company
    if (exDate) {
      const paid = usDate(row.payment_Date)
      const amount =
        Number.isFinite(row.dividend_Rate) && row.dividend_Rate > 0 ? '$' + row.dividend_Rate : ''
      items.push({
        symbol,
        date,
        kind: 'dividend',
        source: 'Nasdaq',
        url: 'https://www.nasdaq.com/market-activity/dividends?date=' + date,
        title: name + ' 除息',
        titleEn: nameEn + ' · Ex-dividend date',
        note: [amount && '每股 ' + amount, paid && '派发日 ' + paid].filter(Boolean).join(' · '),
        noteEn: [amount && amount + ' per share', paid && 'Payable ' + paid].filter(Boolean).join(' · '),
      })
    } else {
      const ratio = /^\d+(\.\d+)?\s*:\s*\d+(\.\d+)?$/.test(row.ratio) ? row.ratio : ''
      items.push({
        symbol,
        date,
        kind: 'split',
        source: 'Nasdaq',
        url: 'https://www.nasdaq.com/market-activity/stock-splits',
        title: name + ' 拆并股生效',
        titleEn: nameEn + ' · Stock split effective',
        note: ratio && '比例 ' + ratio,
        noteEn: ratio && 'Ratio ' + ratio,
      })
    }
  }
  return items
}

function meetings(text, today) {
  const rows = JSON.parse(text)
  if (!Array.isArray(rows)) throw Error()
  const until = isoDay(Date.parse(today) + 14 * day)
  const items = []
  for (const row of rows) {
    const symbol = row?.['公司代號']
    const company = row?.['公司名稱']
    const type = row?.['股東常(臨時)會']
    const parts = /^(\d{3})(\d{2})(\d{2})$/.exec(row?.['開會日期'])
    if (!parts || typeof symbol !== 'string' || !/^\d{4}$/.test(symbol)) continue
    if (typeof company !== 'string' || !company.trim() || !['常會', '臨時會'].includes(type)) continue
    // TWSE dates use the Republic of China calendar. Keep Taipei calendar days, including weekends.
    const date = [1911 + Number(parts[1]), parts[2], parts[3]].join('-')
    if (date < today || date >= until || !Number.isFinite(Date.parse(date)) || isoDay(date) !== date) continue
    const annual = type === '常會'
    const location = typeof row['開會地點'] === 'string' ? row['開會地點'].trim() : ''
    items.push({
      symbol,
      date,
      kind: 'meeting',
      market: 'TWSE',
      source: 'TWSE',
      url: 'https://data.gov.tw/en/datasets/33460',
      title: company.trim() + (annual ? ' 年度股东大会' : ' 临时股东大会'),
      titleEn:
        company.trim() + (annual ? ' · Annual shareholder meeting' : ' · Extraordinary shareholder meeting'),
      note: '台北时间',
      noteEn: 'Taipei time',
      ...(location && location !== '-' ? { location } : {}),
    })
  }
  return items
}

let pending
let cached
let cachedDay
let cachedTaipeiDay
let expiresAt = 0

async function refresh(today, taipeiToday) {
  const start = Date.parse(today)
  const dates = new Set()
  for (let i = 0; i < 14; i++) {
    const time = start + i * day
    if (![0, 6].includes(new Date(time).getUTCDay())) dates.add(isoDay(time))
  }
  const jobs = [
    [earningsUrl, 'Alpha Vantage · earnings', (text) => earnings(text, dates)],
    [nasdaq + 'splits', 'Nasdaq · splits', (text) => corporateActions(text, dates)],
    [twse, 'TWSE · meetings', (text) => meetings(text, taipeiToday)],
    ...Array.from(dates, (date) => [
      nasdaq + 'dividends?date=' + date,
      'Nasdaq · dividends',
      (text) => corporateActions(text, dates, date),
    ]),
  ]
  const signal = AbortSignal.timeout(7500)
  const errors = new Set()
  const events = new Map()
  async function worker() {
    while (jobs.length) {
      const [url, label, parse] = jobs.shift()
      try {
        signal.throwIfAborted()
        const text = await read(url, signal)
        for (const item of parse(text)) {
          if (
            url !== twse &&
            (typeof item.symbol !== 'string' || !/^[A-Z][A-Z0-9.-]{0,11}$/.test(item.symbol))
          )
            continue
          const id = [item.date, item.kind, item.symbol].join('-')
          events.set(id, { id, ...item })
        }
      } catch {
        errors.add(label)
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  const sorted = [...events.values()].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(stocks.has(b.symbol)) - Number(stocks.has(a.symbol)) ||
      a.id.localeCompare(b.id),
  )
  // Limit each daily category separately so a busy ex-date cannot hide later events.
  const counts = new Map()
  const items = sorted.filter((item) => {
    const key = item.date + item.kind
    const count = (counts.get(key) || 0) + 1
    counts.set(key, count)
    return count <= 8 || stocks.has(item.symbol)
  })
  expiresAt = Date.now() + (errors.size ? 120_000 : 1_800_000)
  cachedDay = today
  cachedTaipeiDay = taipeiToday
  cached = { asOf: new Date(Date.now()).toISOString(), items, errors: [...errors].sort() }
  return cached
}

export async function getCalendar() {
  const now = Date.now()
  const today = easternDate.format(now)
  const taipeiToday = taipeiDate.format(now)
  if (now < expiresAt && cachedDay === today && cachedTaipeiDay === taipeiToday) return cached
  pending ??= refresh(today, taipeiToday).finally(() => {
    pending = undefined
  })
  return pending
}
