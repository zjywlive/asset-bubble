import assert from 'node:assert/strict'
import test from 'node:test'
import catalog from '../src/catalog.json' with { type: 'json' }

// Run in an isolated Node test process so browser language selection occurs
// before static labels are built. No browser, network, or market account needed.
globalThis.window = globalThis
globalThis.location = { search: '?lang=en' }
const { demo, markets, price, money, matches } = await import('../src/data.ts')
const { en, sectorLabel, localizeServer } = await import('../src/lang.ts')
const rows = demo(Date.UTC(2026, 11, 12))
test('English covers the full symbol catalog and every saved sector can be reopened in either locale', () => {
  assert.equal(en, true)
  assert.equal(rows.length, catalog.length)
  assert.equal(new Set(rows.map((a) => a.id)).size, catalog.length)
  for (const asset of catalog) {
    const row = rows.find((a) => a.id === asset.id)
    assert.equal(row?.name, asset.nameEn)
    assert.equal(sectorLabel(row.sector, false), asset.sector)
    assert.doesNotMatch([row.sector, row.source, row.name, price(row)].join(' '), /\p{Script=Han}/u)
  }
  assert.equal(markets.stock, 'US stocks')
  assert.equal(money(1.2e9), '$1.20B')
})
test('search matches both languages, and known source errors are localized', () => {
  const nvidia = rows.find((a) => a.id === 'NVDA')
  assert.equal(matches(nvidia, '英伟达'), true)
  assert.equal(matches(nvidia, 'NVIDIA'), true)
  assert.match(localizeServer('自定义行情源暂不可用，已切回公开行情'), /public quotes/)
  assert.equal(localizeServer('Yahoo Finance / Nasdaq 市值'), 'Yahoo Finance / Nasdaq market cap')
  assert.equal(localizeServer('US stocks'), 'US stocks')
})
