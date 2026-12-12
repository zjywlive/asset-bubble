import assert from 'node:assert/strict'
import test from 'node:test'
import { optionStats, perpStats } from '../src/radarMetrics.ts'

test('option mix uses available contracts traded, IV is an independent simple mean', () => {
  const stats = optionStats([
    { id: 'A 3C', sessionVolume: 30, iv: 15 },
    { id: 'A 3P', sessionVolume: 10 },
    { id: 'B 2C', iv: 25 },
  ])
  assert.equal(stats.callShare, 0.75)
  assert.equal(stats.ratio, 1 / 3)
  assert.equal(stats.iv, 20)
  assert.equal(stats.volumeCount, 2)
  assert.equal(stats.ivCount, 2)
})
test('an unavailable put leg is different from zero volume', () => {
  const call = { id: 'A 2C', sessionVolume: 5 }
  const partial = optionStats([call, { id: 'A 2P' }])
  assert.equal(partial.callShare, undefined)
  assert.equal(partial.ratio, undefined)
  assert.equal(partial.iv, undefined)
  assert.equal(optionStats([call, { id: 'A 2P', sessionVolume: 0 }]).ratio, 0)
  assert.equal(
    optionStats([
      { id: 'A 2P', sessionVolume: 3 },
      { id: 'A 2C', sessionVolume: 0 },
    ]).ratio,
    undefined,
  )
})
test('perpetual totals and weighted rates have separate denominators and retain zeros', () => {
  const s = perpStats([
    { oi: 100, funding: -0.02 },
    { oi: 200, funding: 0.01 },
    { oi: 100, funding: 0 },
    { oi: 200 },
    { funding: 0.4 },
  ])
  assert.deepEqual(s, { oi: 600, oiCount: 4, weighted: 0, weightedCount: 3 })
  assert.equal(
    perpStats([{ oi: 200, funding: 0.03 }, { oi: 100, funding: -0.03 }, { oi: 100 }]).weighted,
    0.01,
  )
  assert.equal(perpStats([{ oi: 0, funding: 0.05 }]).weighted, undefined)
  assert.equal(perpStats([{ funding: 0.02 }]).oi, undefined)
})
