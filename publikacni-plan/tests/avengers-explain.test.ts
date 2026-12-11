import { describe, expect, it } from 'vitest'
import { causes, mainReason, summary, type Seg } from '../src/avengers/explain'
import { computeTrhy, parseAll, type Grid, type TrhRow } from '../src/avengers/model'
import sample from './fixtures/avengers-sample.json'

const grids = ['stav_raw', 'scenare', 'prehled', 'krivky', 'kanaly_raw', 'vstupy_raw', 'historie'].map((id) => (sample as Record<string, { values: Grid }>)[id].values)
const parsed = parseAll(grids, '2026_12')
const trhy = computeTrhy(parsed.prehled, parsed.krivky)
const total = trhy.find((t) => t.trh === 'TOTAL')!

// numbers are written with a non-breaking space so they never split across lines; the tests compare plain spaces
const plain = (s: string) => s.replace(/\u00a0/g, ' ')
const flat = (p: Seg[]) => plain(p.map((s) => (typeof s === 'string' ? s : s.b)).join(''))
const row = (over: Partial<TrhRow>): TrhRow => ({ ...total, ...over })

describe('plain-language reading of the gap', () => {
  it('gives the three parts in a fixed order that add up to the gap', () => {
    const cs = causes(total)!
    expect(cs.map((c) => c.key)).toEqual(['vis', 'cr', 'aov'])
    expect(cs.reduce((s, c) => s + c.effect, 0)).toBeCloseTo(total.rozdil_mtd ?? NaN, 4)
    for (const c of cs) expect(c.fact.length).toBeGreaterThan(10)
  })

  it('has no parts when the data cannot be split', () => {
    expect(causes(undefined)).toBeNull()
    expect(causes(row({ ef_vis: null }))).toBeNull()
  })

  it('says whether each part takes from the plan or adds to it', () => {
    const cs = causes(row({ ef_vis: 88000, ef_cr: -0.2, ef_aov: -585000 }))!
    expect(cs.map((c) => c.verdict)).toEqual(['přidává', 'nic', 'bere'])
  })

  it('describes plan and actual in words', () => {
    const t = row({ vis: 23782, vis_t: 24074, cr: 9.43, cr_t: 9.14, aov: 788, aov_t: 1088, ef_vis: -1, ef_cr: 1, ef_aov: -1 })
    const [v, c, a] = causes(t)!.map((x) => plain(x.fact))
    expect(v).toContain('23 782')
    expect(v).toContain('24 074')
    expect(v).toContain('o 292 méně')
    expect(c).toContain('více')
    expect(a).toContain('788')
    expect(a).toContain('1 088')
    expect(a).toContain('za méně')
  })

  it('names the main reason in plain words per market', () => {
    expect(mainReason(row({ pricina: 'hodnota objednávky' }))).toEqual({ text: 'Nízká hodnota objednávky', kind: 'bad' })
    expect(mainReason(row({ pricina: 'návštěvy' })).text).toBe('Málo lidí na webu')
    expect(mainReason(row({ pricina: 'plán splněn' })).kind).toBe('ok')
    expect(mainReason(row({ pricina: 'chybí data' })).kind).toBe('none')
    expect(mainReason(row({ pricina: '' })).text).toBe('–')
  })
})

describe('the summary that opens the section', () => {
  it('says how much is missing, what causes it and which market is worst', () => {
    const text = summary(
      row({ rozdil_mtd: -545565, plneni_mtd: 74.2, ef_vis: 88000, ef_cr: -48000, ef_aov: -585565 }),
      [row({ trh: 'RS CZ', rozdil_mtd: -436936 }), row({ trh: 'SE SI', rozdil_mtd: 6444 }), row({ trh: 'TOTAL' })],
    ).map(flat)
    expect(text).toHaveLength(3)
    expect(text[0]).toContain('545 565')
    expect(text[0]).toContain('74 %')
    expect(text[1]).toContain('nízká hodnota objednávky')
    expect(text[1]).toContain('Menší díl má málo lidí, kteří nakoupí')
    expect(text[1]).toContain('Naopak plán zlepšuje návštěvnost (+88')
    expect(text[2]).toContain('RS CZ')
    expect(text[2]).toContain('80 %')
  })

  it('is one sentence when the plan is met, and empty without data', () => {
    expect(summary(row({ rozdil_mtd: 1200 }), []).map(flat)[0]).toContain('Plán se plní')
    expect(summary(undefined, [])).toEqual([])
    expect(summary(row({ rozdil_mtd: null }), [])).toEqual([])
  })

  it('works on the sample data', () => {
    const text = summary(total, trhy)
    expect(text.length).toBeGreaterThan(0)
    expect(text.map(flat).join(' ')).not.toMatch(/undefined|NaN/)
  })
})
