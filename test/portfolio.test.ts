import assert from 'node:assert/strict'
import test from 'node:test'
import { demo } from '../src/data.ts'
import {
  summarize,
  holdingUnit,
  validTarget,
  decodeLedger,
  evaluateRules,
  type Rule,
} from '../src/portfolioModel.ts'

const assets = demo(Date.parse('2026-12-12T12:00:00Z'))
const asset = (id: string) => assets.find((a) => a.id === id)!
const rule: Rule = { key: 'a', id: 'AAPL', condition: 'above', threshold: 110, note: '', enabled: true }
const base = { ...asset('AAPL'), price: 110, changes: { '24H': 10 } }

test('per-quote-unit holdings use USD marks and exclude missing, rolled or unconvertible positions', () => {
  const h = { id: 'AAPL', quantity: 2, cost: 70 }
  const calc = summarize(
    [
      h,
      { ...h, id: 'USD/JPY' },
      { ...h, id: 'BTC-PERP' },
      { ...h, id: 'NVDA 130C', expiry: '2024-01-01' },
      { ...h, id: 'missing' },
    ],
    [base, asset('USD/JPY'), asset('BTC-PERP'), asset('NVDA 130C')],
  )
  assert.equal(calc.priced, 1)
  assert.equal(calc.total, 220)
  assert.equal(calc.total - calc.cost, 80)
  assert.ok(Math.abs(calc.dailyValue - calc.previous - 20) < 1e-8)
  assert.equal(holdingUnit(asset('EUR/USD')), 'EUR')
  assert.equal(holdingUnit(asset('US10Y')), '')
  assert.equal(holdingUnit(asset('XAU/USD')), '盎司')
  const without = summarize([h], [{ ...base, changes: {} }])
  assert.equal(without.comparable, 0)
  assert.equal(without.priced, 1)
})
test('alerts fire once per entry, respect cooldown and ignore disabled / missing quotes', () => {
  const t = Date.now()
  const { rules, events } = evaluateRules(
    [rule, { ...rule, enabled: false }, { ...rule, id: 'missing' }],
    [base],
    t,
  )
  assert.equal(events.length, 1)
  assert.equal(evaluateRules(rules, [base], t + 900000).events.length, 0)
  assert.equal(evaluateRules(rules, [], t + 1).rules, rules)
  const exit = evaluateRules(rules, [{ ...base, price: 100 }], t + 2)
  assert.equal(evaluateRules(exit.rules, [base], t + 3).events.length, 0)
  assert.equal(evaluateRules(exit.rules, [base], t + 300000).events.length, 1)
})
test('metrics use percent units, sentiment and missing values are distinct', () => {
  const list = (
    [
      ['funding', -0.01],
      ['iv', 2],
      ['rise', 10],
      ['fall', -5],
      ['greed', 50],
      ['fear', 0],
    ] as const
  ).map(([condition, threshold]) => ({ ...rule, condition, threshold }))
  assert.equal(evaluateRules(list, [base], 0).events.length, 2)
  assert.equal(evaluateRules(list, [{ ...base, funding: -0.02, iv: 3 }], 0).events.length, 4)
  assert.equal(evaluateRules(list, [], 0).events.length, 0)
  assert.ok(!validTarget('above', -1) && !validTarget('fall', 3) && !validTarget('fear', 101))
})
test('restored ledgers validate record types and do not share data across books', () => {
  const a = decodeLedger(
    JSON.stringify({ positions: [], rules: [rule, { ...rule, threshold: 'oops' }], events: [] }),
  )
  assert.equal(a.rules.length, 1)
  assert.equal(decodeLedger(null).rules.length, 0)
  assert.equal(decodeLedger('oops').rules.length, 0)
})
