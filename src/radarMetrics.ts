import type { Asset } from './data.ts'

function nonnegative(n?: number): n is number {
  return n != null && Number.isFinite(n) && n >= 0
}

export function optionStats(rows: Pick<Asset, 'id' | 'sessionVolume' | 'iv'>[]) {
  let calls = 0,
    puts = 0,
    callCount = 0,
    putCount = 0,
    iv = 0,
    ivCount = 0
  for (const row of rows) {
    if (nonnegative(row.iv)) {
      iv += row.iv
      ivCount++
    }
    if (!nonnegative(row.sessionVolume)) continue
    if (row.id.endsWith('C')) {
      calls += row.sessionVolume
      callCount++
    } else if (row.id.endsWith('P')) {
      puts += row.sessionVolume
      putCount++
    }
  }
  // A missing leg must not be interpreted as a reported zero.
  const both = callCount > 0 && putCount > 0
  return {
    calls: callCount ? calls : undefined,
    puts: putCount ? puts : undefined,
    volumeCount: callCount + putCount,
    callShare: both && calls + puts > 0 ? calls / (calls + puts) : undefined,
    ratio: both && calls > 0 ? puts / calls : undefined,
    iv: ivCount ? iv / ivCount : undefined,
    ivCount,
  }
}

export function perpStats(rows: Pick<Asset, 'funding' | 'oi'>[]) {
  let total = 0,
    weight = 0,
    sum = 0,
    oiCount = 0,
    weightedCount = 0
  for (const { funding, oi } of rows) {
    if (!nonnegative(oi)) continue
    oiCount++
    total += oi
    if (!oi || funding == null || !Number.isFinite(funding)) continue
    weightedCount++
    weight += oi
    sum += funding * oi
  }
  return {
    oi: oiCount ? total : undefined,
    oiCount,
    weighted: weight ? sum / weight : undefined,
    weightedCount,
  }
}
