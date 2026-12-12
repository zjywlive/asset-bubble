import assert from 'node:assert/strict'
import test from 'node:test'
import {
  breadth,
  catalogSize,
  demo,
  enrich,
  factors,
  inMarket,
  intervals,
  line,
  markets,
  matches,
  money,
  movement,
  pct,
  periods,
  presets,
  price,
  relative,
  sentiment,
  sign,
  stress,
  type Asset,
} from '../src/data.ts'
import { arrange, layouts, score, simulate, sizes, type Layout, type Size } from '../src/physics.ts'

const now = Date.parse('2026-12-12T12:00:00Z')
const assets = demo(now)
const lookup = (id: string) => {
  const match = assets.find((a) => a.id === id)
  assert.ok(match, id)
  return match
}
const withChanges = (changes: Asset['changes']) => ({ ...lookup('AAPL'), changes })

test('all simulated chart windows stay aligned with the displayed quote and return', () => {
  assert.equal(new Set(assets.map((a) => a.id)).size, catalogSize)
  for (const a of assets) {
    assert.equal(a.source, '本地模拟')
    for (const p of intervals) {
      const s = line(a, p)
      assert.equal(s.times.length, s.prices.length)
      assert.equal(s.times[0], now - periods[p])
      assert.equal(s.times.at(-1), now)
      assert.ok(s.times.every((t, i) => !i || t > s.times[i - 1]))
      assert.ok(s.prices.every((n) => n > 0 && Number.isFinite(n)))
      assert.equal(s.prices.at(-1), a.price)
      const returns = relative(s).prices
      assert.equal(returns[0], 0)
      assert.ok(Math.abs(returns.at(-1)! - a.changes[p]!) < 1e-8, a.id + ' ' + p)
    }
  }
})

test('absent quote fields stay absent and unknown tickers cannot inherit simulated data', () => {
  const bare = {
    id: 'AAPL',
    price: 101,
    at: new Date(now).toISOString(),
    history: [],
    times: [],
    source: 'fixture',
    changes: {},
  }
  const rows = enrich([bare, { ...bare, id: 'unknown' }])
  assert.equal(rows.length, 1)
  const [a] = rows
  assert.equal(a.source, 'fixture')
  assert.equal(a.cap, undefined)
  assert.equal(a.volume, undefined)
  for (const p of intervals) {
    assert.equal(movement(a, p), undefined)
    assert.deepEqual(line(a, p), { times: [], prices: [] })
  }
  assert.equal(pct(undefined), '—')
  assert.equal(money(undefined), '—')
  assert.equal(pct(0), '0.00%')
  assert.equal(sign(0), 'flat')
  assert.equal(pct(1.2), '+1.20%')
  const option = assets.find((a) => a.kind === 'option')!
  const expiry = '2027-02-19'
  assert.equal(enrich([{ ...bare, id: option.id, expiry }])[0].expiry, expiry)
})

test('preserves quote units across stocks, perpetual contracts, FX and bond yields', () => {
  assert.equal(price(lookup('AAPL'), 1234.5), '$1,234.50')
  assert.equal(price(lookup('BTC-PERP'), 50000), '50,000.00 USDT')
  assert.equal(price(lookup('EUR/USD'), 1.2345), '1.2345')
  assert.equal(price(lookup('US10Y'), 4.5), '4.50%')
  assert.equal(price(lookup('SHIB'), 0.0000123), '$0.00001230')
})

test('market categories partition the complete universe and favorites do not match by prefix', () => {
  const ordinary = Object.keys(markets).filter((k) => k !== 'all' && k !== 'star')
  for (const a of assets) {
    assert.ok(inMarket(a, 'all', []))
    assert.equal(ordinary.filter((k) => inMarket(a, k, [])).length, 1, a.id)
  }
  const stars = ['BTC', 'AAPL']
  assert.deepEqual(
    assets
      .filter((a) => inMarket(a, 'star', stars))
      .map((a) => a.id)
      .sort(),
    ['AAPL', 'BTC'],
  )
  assert.ok(matches(lookup('NVDA'), ' 英伟达 '))
  assert.ok(matches(lookup('NVDA'), 'nvidia'))
  assert.ok(matches(lookup('NVDA'), '半导体'))
  assert.ok(matches(lookup('NVDA 130C'), 'nvda130c'))
})

test('breadth accounts for unchanged quotes but omits missing quotes from mean and ratio', () => {
  const rows = [1.001, -0.4, 0.002, undefined].map((v) => withChanges({ '24H': v }))
  const result = breadth(rows, '24H')
  assert.deepEqual(result, { up: 1, down: 1, flat: 1, missing: 1, ratio: 1 / 3, avg: 0.6 / 3 })
  assert.equal(breadth(rows, '1H').avg, undefined)
  assert.equal(sentiment(rows.map(() => withChanges({}))), null)
})

test('sentiment normalizes extreme movements and combines the three factors', () => {
  for (const [value, expected] of [
    [-90, 0],
    [200, 100],
  ]) {
    assert.equal(sentiment([withChanges({ '24H': value, '7D': value })])?.value, expected)
  }
  const pair = [withChanges({ '24H': 2, '7D': 5 }), withChanges({ '24H': 0, '7D': 5 })]
  assert.deepEqual(sentiment(pair), { scores: [50, 57, 65], value: 55, label: '中性' })
})

test('scenario factors are finite, neutral at baseline and reverse the direction for puts', () => {
  for (const values of Object.values(presets)) {
    assert.equal(values.length, factors.length)
    for (const a of assets) {
      const result = stress(a, values)
      assert.ok(Number.isFinite(result) && result > -100)
      if (values === presets['基准']) assert.ok(result === 0)
    }
  }
  const demand = [0, 0, 100, 0, 0, 0]
  assert.ok(stress(lookup('NVDA'), demand) > stress(lookup('JPM'), demand))
  assert.ok(stress(lookup('NVDA 130C'), demand) > 0)
  assert.ok(stress(lookup('NVDA 130P'), demand) < 0)
})

test('growing price increases the default radius and negative moves retain magnitude in change mode', () => {
  const up = withChanges({ '24H': 4 })
  const down = withChanges({ '24H': -4 })
  assert.ok(score(up, '24H', 'weight') > score(down, '24H', 'weight'))
  assert.equal(score(up, '24H', 'change'), score(down, '24H', 'change'))
  assert.equal(score(up, '24H', 'equal'), score(lookup('BTC'), '24H', 'equal'))
})

for (const [width, height, count] of [
  [1400, 700, 72],
  [370, 580, 20],
]) {
  for (const layout of Object.keys(layouts) as Layout[]) {
    test(`${layout} keeps ${count} bubbles in bounds at ${width}×${height} across all size modes`, () => {
      const rows = assets.toSorted((a, b) => b.size - a.size).slice(0, count)
      for (const mode of Object.keys(sizes) as Size[]) {
        const { nodes } = arrange(rows, width, height, layout, '24H', mode)
        assert.deepEqual(new Set(nodes.map((n) => n.id)), new Set(rows.map((a) => a.id)))
        // Pre-position first, then relax contacts without adding attraction or drift.
        for (let i = 0; i < 30; i++) simulate(nodes, 0, 1, undefined, true)
        for (let i = 0; i < 30; i++) simulate(nodes, 0, 0)
        for (const frame of [0, 60]) {
          for (let i = 0; i < frame; i++) simulate(nodes, i / 60, 1)
          for (const [index, a] of nodes.entries()) {
            const { x, y, w, h } = a.bounds
            assert.ok(a.r > 0 && Number.isFinite(a.r))
            assert.ok(a.x - a.r >= x - 1e-6 && a.x + a.r <= x + w + 1e-6)
            assert.ok(a.y - a.r >= y - 1e-6 && a.y + a.r <= y + h + 1e-6)
            for (let j = index + 1; j < nodes.length; j++) {
              const b = nodes[j]
              const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r
              assert.ok(gap >= -0.5, `${mode}, frame ${frame}: ${a.id}/${b.id} gap ${gap}`)
            }
          }
        }
      }
    })
  }
}

test('a dragged bubble displaces a colliding neighbor while preserving its own position', () => {
  const { nodes } = arrange(assets.slice(0, 2), 1000, 800, 'free', '24H', 'equal')
  const [a, b] = nodes
  a.x = b.x = 500
  a.y = b.y = 400
  simulate(nodes, 1, 1, a.id)
  assert.deepEqual([a.x, a.y], [500, 400])
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r)
})

test('annual comparison uses a year of aligned prices with the same quote endpoints', () => {
  for (const asset of assets) {
    const series = line(asset, '1Y')
    assert.equal(series.times[0], now - 365 * 86400000)
    assert.equal(series.times.at(-1), now)
    assert.ok(series.times.every((t, i) => i === 0 || t > series.times[i - 1]))
    assert.ok(Math.abs(relative(series).prices.at(-1)! - asset.changes['1Y']!) < 1e-8)
  }
})
