import { describe, expect, it } from 'vitest'
import { computeKanaly, parseAll, type Grid, type KanalRow } from '../src/avengers/model'
import { fShort } from '../src/avengers/format'
import { kanalSection, kanalSections, overviewName } from '../src/avengers/sections'
import sample from './fixtures/avengers-sample.json'

// The sample is made up (nothing of it is real company data).
const grids = ['stav_raw', 'scenare', 'prehled', 'krivky', 'kanaly_raw', 'vstupy_raw', 'historie'].map((id) => (sample as Record<string, { values: Grid }>)[id].values)
const parsed = parseAll(grids, '2026_12')
const kanaly = computeKanaly(parsed.kanalyRaw, parsed.vstupy)

describe('channels in the sections of the daily overview', () => {
  it('knows the Avengers names of the overview channels', () => {
    expect(overviewName('Ostatní performance (bez sessions)')).toBe('Ostatní performance')
    expect(overviewName('Google organic brand')).toBe('Brand organic')
    expect(overviewName('Seznam organic nonbrand')).toBe('Seznam organic')
    expect(overviewName('Heureka')).toBe('Heureka')
  })

  it('puts a channel the overview does not name by its kind in the sheet', () => {
    expect(kanalSection({ kanal: 'Nový kanál', typ: 'paid' })).toBe('Placené nonbrand')
    expect(kanalSection({ kanal: 'Nový kanál', typ: 'brand' })).toBe('Brand + Direct')
    expect(kanalSection({ kanal: 'Nový kanál', typ: 'nonpaid' })).toBe('Neplacené nonbrand')
    expect(kanalSection({ kanal: 'SMS', typ: 'nonpaid' })).toBe('CRM (newsletter + SMS)')
    expect(kanalSection({ kanal: 'Direct', typ: 'direct' })).toBe('Brand + Direct')
  })

  it('groups the channels of all markets in the overview order and adds each section up', () => {
    const { sections, total } = kanalSections(kanaly, 'VŠE')
    expect(sections.map((s) => [s.name, s.rows.length])).toEqual([['Placené nonbrand', 10], ['Brand + Direct', 5], ['Neplacené nonbrand', 5], ['CRM (newsletter + SMS)', 2]])
    // Google Ads together, then the comparison sites, Sklik, Facebook…
    expect(sections[0].rows.slice(0, 5).map((r) => r.kanal)).toEqual(['Google ads sea', 'Google ads pmax', 'Google ads pla', 'Heureka', 'Zbozi'])
    // nothing planned, spent or earned: not shown
    expect(sections.flatMap((s) => s.rows.map((r) => r.kanal))).not.toContain('Srovname')
    for (const s of sections) {
      expect(s.sum.plan).toBeCloseTo(s.rows.reduce((a, r) => a + r.plan, 0), 6)
      expect(s.sum.rozdil).toBeCloseTo(s.sum.rr - s.sum.plan, 6)
      expect(s.sum.druh).toBe('skupina')
    }
    expect(total?.druh).toBe('celkem')
  })

  it('names the channel that misses plan the most instead of a cause', () => {
    const crm = kanalSections(kanaly, 'VŠE').sections.find((s) => s.name.startsWith('CRM'))!
    expect(crm.sum.pricina).toBe('nejvíc chybí SMS')
    const row = (kanal: string, plan: number, rr: number): KanalRow => ({ ...crm.rows[0], trh: 'X', kanal, typ: 'nonpaid', plan, rr, rozdil: rr - plan })
    const met = kanalSections([row('Referral', 100, 120), row('Other', 100, 90)], 'X').sections[0]
    expect(met.sum.pricina).toBe('plán splněn')
    expect(kanalSections([row('Referral', 100, 120), row('Other', 100, 60)], 'X').sections[0].sum.pricina).toBe('nejvíc chybí Other')
  })

  it('keeps to one market', () => {
    const cz = kanalSections(kanaly, 'CZ')
    expect(cz.sections.every((s) => s.rows.every((r) => r.trh === 'CZ'))).toBe(true)
    expect(kanalSections(kanaly, 'XX')).toEqual({ sections: [], total: null })
  })
})

describe('short money for the phone', () => {
  it('writes millions with one decimal and thousands whole', () => {
    expect(fShort(19829818)).toBe('19,8\u00a0mil.')
    expect(fShort(737038)).toBe('737\u00a0tis.')
    expect(fShort(999600)).toBe('1,0\u00a0mil.')
    expect(fShort(-1353247)).toBe('−1,4\u00a0mil.')
    expect(fShort(0)).toBe('0')
    expect(fShort(null)).toBe('–')
  })
})
