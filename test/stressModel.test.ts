import assert from 'node:assert/strict'
import test from 'node:test'
import { demo } from '../src/data.ts'
import {
  horizonScale,
  project,
  portfolioImpact,
  sample,
  scenarios,
  summarize,
  randomFactors,
  type StressPeriod,
} from '../src/stressModel.ts'
const assets = demo(Date.parse('2026-12-12T00:00:00Z'))
const rows = assets.map((a) => project(a, scenarios['AI 热潮'], '30D'))
const find = (id: string) => rows.find((r) => r.a.id === id)!
test('all scenarios respect input limits and never return a negative projected price', () => {
  for (const values of [...Object.values(scenarios), randomFactors()]) {
    assert.equal(values.length, 6)
    assert.ok(values.every((n) => Number.isInteger(n) && n >= -100 && n <= 100))
    for (const period of Object.keys(horizonScale) as StressPeriod[]) {
      for (const a of assets) assert.ok(project(a, values, period).projected > 0)
    }
  }
  const a = find('NVDA').a
  assert.equal(project(a, scenarios.基准, '1Y').projected, a.price)
  assert.ok(project(a, scenarios['AI 热潮'], '24H').change < find('NVDA').change)
  assert.ok(project(a, scenarios['AI 热潮'], '1Y').change > find('NVDA').change)
})
test('overview balances categories, filters and ranks the selected scope', () => {
  const overview = sample(rows, 'all', [])
  assert.equal(overview.length, 24)
  assert.equal(new Set(overview.map((r) => r.a.kind)).size, new Set(assets.map((a) => a.kind)).size)
  assert.deepEqual(sample(rows, 'star', []), [])
  assert.equal(sample(rows, 'star', ['NVDA'])[0].a.id, 'NVDA')
  const stats = summarize(rows)
  assert.ok(stats.stress > 0 && stats.surge > 0)
  assert.ok(stats.laggards[0].change < stats.leaders[0].change)
  assert.equal(summarize([]).avg, undefined)
})
test('holdings use current USD value and quantity; out of scope and stale rows are skipped', () => {
  const ids = ['NVDA', 'BTC', 'XAU/USD', 'EUR/USD', 'BTC-PERP', 'USD/JPY', 'US10Y', 'unavailable']
  const out = portfolioImpact(
    rows,
    ids.map((id) => ({ id, quantity: 2, cost: 1 })),
  )
  const usd = ids.slice(0, 4).map(find)
  assert.equal(out.positions.length, 4)
  assert.equal(out.omitted, 4)
  assert.equal(
    out.now,
    usd.reduce((s, r) => s + r.a.price * 2, 0),
  )
  assert.equal(
    out.after,
    usd.reduce((s, r) => s + r.projected * 2, 0),
  )
  assert.equal(portfolioImpact(rows, []).change, undefined)
})

test('scenario pressure and breadth stay neutral at baseline and reject rolled contracts', () => {
  const flat = summarize(assets.map((a) => project(a, scenarios.基准, '1Y')))
  assert.equal(flat.mood, 50)
  assert.equal(flat.dispersion, 0)
  const old = { id: 'NVDA 130C', quantity: 10, cost: 2, expiry: '2018-01-01' }
  assert.equal(portfolioImpact(rows, [old]).positions.length, 0)
})
