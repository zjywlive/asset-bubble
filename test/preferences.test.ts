import assert from 'node:assert/strict'
import test from 'node:test'
import {
  baseFilter,
  cleanPrefs,
  defaults,
  display,
  isPreset,
  pageLimit,
  parseBackup,
} from '../src/preferences.ts'
import { demo, periods } from '../src/data.ts'
import { referenceQuotes, replay } from '../src/quotes.ts'

const view = {
  ...display(defaults),
  ...baseFilter,
  name: '芯片',
  tab: 'both',
  period: '1Y',
  shape: '99',
  labels: 'turnover',
}
const backup = {
  format: 'asset-bubble/v2',
  preferences: { ...defaults, reference: 'CNY', theme: 'light', hiddenTools: ['news'] },
  stars: ['AAPL'],
  views: [view],
}
const basket = demo(Date.UTC(2026, 11, 1))
test('preferences keep known values and isolate corrupt local settings', () => {
  assert.deepEqual(
    cleanPrefs({
      elasticity: 110,
      limit: -4,
      theme: 'auto',
      sound: 1,
      hiddenTools: ['notatool'],
      palette: 'cn',
    }),
    { ...defaults, theme: 'auto', palette: 'cn' },
  )
  assert.equal(isPreset(view), true)
  assert.equal(isPreset({ ...view, scope: '__proto__' }), false)
  assert.equal(isPreset({ ...view, tab: 'bad' }), false)
  assert.equal(isPreset({ ...view, mixed: [] }), false)
})
test('v2 backup round trips without portfolio data, rejects malformed or oversized inputs', () => {
  const { format, ...wanted } = backup
  assert.deepEqual(parseBackup(JSON.stringify({ ...backup, ledger: ['ignore'] })), wanted)
  for (const patch of [
    { format: 'v3' },
    { views: [{ ...view, mixed: ['all'] }] },
    { preferences: { shape: 5 } },
    { stars: [17] },
    { views: Array(41).fill(view) },
  ])
    assert.throws(() => parseBackup(JSON.stringify({ ...backup, ...patch })))
  assert.throws(() => parseBackup('{'))
  assert.throws(() => parseBackup('x'.repeat(200001)))
})
test('page capacity respects small screens and zoom', () => {
  assert.equal(pageLimit(0, 0, 1), 1)
  assert.equal(pageLimit(600000, 20, 1), 20)
  assert.ok(pageLimit(600000, 0, 1.35) < pageLimit(600000, 0, 1))
  assert.ok(pageLimit(90000, 150, 1) <= 25)
})
test('replay uses past ticks only, omits absent histories and honours the period endpoint', () => {
  const a = basket[0]
  const p = '1Y'
  const [start] = replay([a], p, 0)
  const [middle] = replay([a], p, 0.5)
  const [end] = replay([a], p, 1)
  assert.equal(start.changes[p], 0)
  assert.ok(Date.parse(middle.at) <= Date.parse(a.at) - periods[p] / 2)
  assert.equal(end.price, a.price)
  assert.ok(Math.abs(end.changes[p]! - a.changes[p]!) < 1e-7)
  assert.deepEqual(
    replay(
      [
        { ...a, changes: {} },
        { ...a, times: [], history: [] },
      ],
      p,
      1,
    ),
    [],
  )
})
test('secondary currency leaves native prices unchanged, including bonds, perps and FX', () => {
  const rows = referenceQuotes(basket, 'CNY')
  const apple = rows.find((a) => a.id === 'AAPL')!
  assert.match(apple.reference!, /CNY$/)
  assert.equal(apple.price, basket.find((a) => a.id === 'AAPL')!.price)
  assert.equal(
    rows.some((a) => ['perp', 'forex', 'bond'].includes(a.kind) && a.reference),
    false,
  )
  assert.equal(
    referenceQuotes(basket, 'GBP')
      .find((a) => a.id === 'AAPL')!
      .reference!.endsWith('GBP'),
    true,
  )
  assert.equal(referenceQuotes([basket[0]], 'CAD')[0].reference, undefined)
})
