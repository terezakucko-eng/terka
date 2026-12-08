import { describe, expect, it } from 'vitest'
import { AvengersError, computeKanaly, computeTrhy, effects, monthLabel, num, parseAll, parseKrivky, ranges, recentMonths, type Grid } from '../src/avengers/model'
import sample from './fixtures/avengers-sample.json'
import reference from './fixtures/avengers-reference.json'

// The sample is made up (nothing of it is real company data). `avengers-reference.json` holds what the first,
// separately tested version of the dashboard computed from the same grids; the port must give the same numbers.
const grids = ['stav_raw', 'scenare', 'prehled', 'krivky', 'kanaly_raw', 'vstupy_raw', 'historie'].map((id) => (sample as Record<string, { values: Grid }>)[id].values)
const parsed = parseAll(grids, '2026_12')

type Row = Record<string, unknown>
function same(actual: Row[], expected: Row[]) {
  expect(actual).toHaveLength(expected.length)
  expected.forEach((e, i) => {
    // the first version also carried four month-to-date spend fields that no screen used; they are not ported
    for (const key of Object.keys(actual[i])) {
      const want = e[key] ?? null
      const got = actual[i][key] ?? null
      if (typeof want === 'number' && typeof got === 'number') expect(got, `${i}.${key}`).toBeCloseTo(want, 6)
      else expect(got, `${i}.${key}`).toEqual(want)
    }
  })
}

describe('Czech numbers', () => {
  it('reads what a sheet displays', () => {
    expect(num('1 234 567 Kč')).toBe(1234567)
    expect(num('−12,5 %')).toBe(-12.5)
    expect(num('+3,25%')).toBe(3.25)
    expect(num(' 78 000 ')).toBe(78000)
    expect(num('')).toBeNull()
    expect(num('n/a')).toBeNull()
    expect(num(null)).toBeNull()
    expect(num(42)).toBe(42)
  })
})

describe('months and ranges', () => {
  it('names the month sheets and the heading of the curve sheet', () => {
    expect(monthLabel('2026_12')).toBe('prosinec 2026')
    expect(monthLabel('2027_03')).toBe('březen 2027')
    expect(recentMonths(new Date(2027, 0, 15))).toEqual(['2027_01', '2026_12', '2026_11'])
    expect(ranges('2026_12')).toHaveLength(7)
    expect(ranges('2026_12')[0]).toBe("'2026_12 Přehled trhů'!A2:F8")
    expect(ranges('2027_01')[4]).toBe("'2027_01 Kanály výpočet'!A1:Y330")
  })

  it('refuses the curve sheet when the spreadsheet shows another month', () => {
    expect(() => parseKrivky(grids[3], '2027_01')).toThrow(AvengersError)
    expect(() => parseKrivky(grids[3], '2027_01')).toThrow(/leden 2027/)
    expect(() => parseKrivky(grids[3], '2026_12')).not.toThrow()
  })
})

describe('reading the sheets', () => {
  it('finds the state, scenarios, overview and closed months as the first version did', () => {
    same([parsed.stav as unknown as Row], reference.stav as Row[])
    same(parsed.scenare as unknown as Row[], reference.scenare as Row[])
    same(parsed.prehled as unknown as Row[], reference.prehled as Row[])
    same(parsed.historie as unknown as Row[], reference.historie as Row[])
  })
})

describe('where the plan is not met', () => {
  it('splits the revenue gap per market exactly as the first version did', () => {
    same(computeTrhy(parsed.prehled, parsed.krivky) as unknown as Row[], reference.trhy as Row[])
  })

  it('does the same per channel, and sums the markets as "VŠE"', () => {
    same(computeKanaly(parsed.kanalyRaw, parsed.vstupy) as unknown as Row[], reference.kanaly as Row[])
  })

  it('has three effects that add up to the gap', () => {
    for (const t of computeTrhy(parsed.prehled, parsed.krivky)) {
      if (t.ef_vis == null || t.ef_cr == null || t.ef_aov == null) continue
      expect(t.ef_vis + t.ef_cr + t.ef_aov).toBeCloseTo(t.rozdil_mtd ?? NaN, 4)
    }
    const e = effects({ visA: 1000, ordA: 90, revA: 90000, visT: 1100, ordT: 99, revT: 110000 })
    expect(e[0] + e[1] + e[2]).toBeCloseTo(90000 - 110000, 6)
  })

  it('names the effect that costs the most, or says the plan is met', () => {
    const t = computeTrhy(parsed.prehled, parsed.krivky)
    const total = t.find((r) => r.trh === 'TOTAL')!
    expect(['návštěvy', 'konverze', 'hodnota objednávky', 'plán splněn', 'splněn od 1. dne, odhad měsíce ne']).toContain(total.pricina)
    expect(t.map((r) => r.trh)).toEqual(['RS CZ', 'RS SK', 'SE HU', 'SE RO', 'SE BG', 'SE HR', 'SE SI', 'KS CZ', 'KS SK', 'TOTAL'])
  })

  it('says "chybí data" for a market with revenue but no visits, and nothing for a market without any rows', () => {
    const krivky = parsed.krivky.filter((r) => !(r.trh === 'SE SI' && (r.metrika === 'vis' || r.metrika === 'ord')))
    const t = computeTrhy(parsed.prehled, krivky).find((r) => r.trh === 'SE SI')!
    expect(t.ef_vis).toBeNull()
    expect(['chybí data', 'plán splněn', 'splněn od 1. dne, odhad měsíce ne']).toContain(t.pricina)
    const none = computeTrhy([], []).find((r) => r.trh === 'SE SI')!
    expect(none.rozdil_mtd).toBeNull()
    expect(none.pricina).toBe('')
  })
})
