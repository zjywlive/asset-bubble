import assert from 'node:assert/strict'
import test from 'node:test'
import { demo } from '../src/data.ts'
import {
  amount,
  contour,
  fundingRate,
  labelFor,
  sideCount,
  tone,
  turnover,
  venue,
} from '../src/bubbleMetrics.ts'
import { arrange, score, simulate } from '../src/physics.ts'
const assets = demo(Date.parse('2026-12-12T12:00Z'))
const base = {
  ...assets[0],
  kind: 'stock',
  exchange: 'NASDAQ',
  shares: 1e8,
  sessionVolume: 2e6,
  volume: undefined,
  turnoverUSD: 9e8,
  oi: undefined,
  funding: undefined,
}

test('label, venue, turnover, and estimated notional are distinct', () => {
  assert.equal(venue(base), 'NASDAQ')
  assert.equal(labelFor(base, '24H', 'rank', 21), '#21')
  assert.equal(labelFor(base, '24H', 'rank'), '—')
  assert.equal(labelFor(base, '24H', 'funding'), '—')
  assert.equal(amount(base), '≈$9.00亿')
  assert.equal(turnover(base), 2)
  assert.equal(turnover({ ...base, kind: 'option', iv: 88 }), 88)
  assert.equal(turnover({ ...base, kind: 'option', iv: undefined }), undefined)
  assert.equal(tone(base, '24H', 'turnover').direction, 'turn')
  assert.equal(tone(base, '24H', 'neutral').direction, 'flat')
  assert.equal(fundingRate(-0.0012), '-0.0012%')
  assert.equal(tone({ ...base, funding: -0.002 }, '24H', 'funding').direction, 'loss')
  assert.equal(tone(base, '24H', 'funding').direction, 'flat')
  assert.ok(score({ ...base, oi: 3e9 }, '7D', 'oi') > score(base, '7D', 'oi'))
})
test('numeric and legacy contours support every corner count without exceeding the collision circle', () => {
  assert.equal(sideCount('circle'), 0)
  assert.equal(sideCount('triangle'), 3)
  assert.equal(sideCount('square'), 4)
  for (const n of [3, 4, 5, 6, 7, 8, 9, 99, 999]) {
    assert.equal(sideCount(String(n)), n)
    const points = contour(n)
      .slice(8, -1)
      .split(',')
      .map((p) => p.split(' ').map(parseFloat))
    assert.equal(points.filter(([x, y]) => Math.hypot(x - 50, y - 50) > 49.97).length, n)
    assert.ok(points.every(([x, y]) => Math.hypot(x - 50, y - 50) <= 50))
  }
})
test('magnetic attraction changes trajectory and elasticity controls edge rebound', () => {
  const {
    nodes: [a],
  } = arrange([base], 900, 500, 'free', '24H', 'weight')
  const b = { ...a }
  simulate([a], 0, 1, undefined, false, { x: b.x + 100, y: b.y })
  simulate([b], 0, 1)
  assert.ok(a.x > b.x)
  for (const n of [a, b]) {
    n.x = n.r + n.bounds.x
    n.vx = -12
  }
  simulate([a], 1, 1, undefined, false, undefined, 0)
  simulate([b], 1, 1, undefined, false, undefined, 100)
  assert.equal(Math.abs(a.vx), 0)
  assert.ok(b.vx > 0)
})
