import { describe, expect, it } from 'vitest'
import { advice, channelAdvice, group } from '../src/avengers/advice'
import { computeKanaly, MARKETS, parseAll, type Grid, type KanalRow } from '../src/avengers/model'
import sample from './fixtures/avengers-sample.json'

// All numbers here are made up.

interface In { trh?: string; kanal: string; typ?: string; druh?: KanalRow['druh']; plan: number; rr: number; sp_plan?: number; sp_rr?: number; mp1_plan?: number; mp1_rr?: number; pricina?: string; vis_pct?: number; cr_pct?: number; aov_pct?: number }

/** A channel row with the derived numbers worked out the way computeKanaly does. */
function ch(i: In): KanalRow {
  const sp_plan = i.sp_plan ?? 0, sp_rr = i.sp_rr ?? 0, mp1_plan = i.mp1_plan ?? 0, mp1_rr = i.mp1_rr ?? 0
  return {
    trh: i.trh ?? 'RS CZ', kanal: i.kanal, druh: i.druh ?? 'kanal', typ: i.typ ?? 'paid',
    plan: i.plan, rr: i.rr, rozdil: i.rr - i.plan, plneni: i.plan > 0 ? (i.rr / i.plan) * 100 : null,
    sp_plan, sp_rr, sp_cerp: sp_plan > 0 ? (sp_rr / sp_plan) * 100 : null,
    mp1_plan, mp1_rr, mp1_rozdil: mp1_rr - mp1_plan,
    pno_plan: i.plan > 0 ? (sp_plan / i.plan) * 100 : null, pno_real: i.rr > 0 ? (sp_rr / i.rr) * 100 : null,
    vis_pct: i.vis_pct ?? null, cr_pct: i.cr_pct ?? null, aov_pct: i.aov_pct ?? null, ef_vis: null, ef_cr: null, ef_aov: null,
    pricina: i.pricina ?? '',
  }
}

describe('recommendations for one channel', () => {
  it('sorts channels into groups by name and kind', () => {
    expect(group({ kanal: 'Heureka', typ: 'paid' })).toBe('compare')
    expect(group({ kanal: 'SMS', typ: 'nonpaid' })).toBe('crm')
    expect(group({ kanal: 'Google ads brand', typ: 'brand' })).toBe('brand')
    expect(group({ kanal: 'Google organic brand', typ: 'brand' })).toBe('brand')
    expect(group({ kanal: 'Seznam organic nonbrand', typ: 'nonpaid' })).toBe('organic')
    expect(group({ kanal: 'Affil', typ: 'paid' })).toBe('affil')
    expect(group({ kanal: 'Google ads sea', typ: 'paid' })).toBe('paid')
    expect(group({ kanal: 'Referral', typ: 'nonpaid' })).toBe('other')
  })

  it('flags a channel with (almost) no revenue first, and for CRM asks about the mailings', () => {
    const a = channelAdvice(ch({ kanal: 'SMS', typ: 'nonpaid', plan: 200_000, rr: 100, sp_plan: 10_000, sp_rr: 0 }))!
    expect([a.kind, a.title, a.impact]).toEqual(['none', 'Kanál skoro bez tržby', 199_900])
    expect(a.fact).toContain('Spend je zatím nulový.')
    expect(a.todo).toContain('rozesílky')
    expect(channelAdvice(ch({ kanal: 'Facebook', plan: 50_000, rr: 0 }))!.title).toBe('Kanál bez tržby')
  })

  it('asks for more budget where spend is held back at a good PNO, counting at most the missing revenue', () => {
    // PNO target 10 %, real 7,5 %; 40 000 Kč left would bring 533 333 Kč, more than the 200 000 Kč missing.
    const a = channelAdvice(ch({ kanal: 'Google ads sea', plan: 1_000_000, rr: 800_000, sp_plan: 100_000, sp_rr: 60_000 }))!
    expect([a.kind, a.title, a.good, a.impact]).toEqual(['add', 'Přidat rozpočet', false, 200_000])
    expect(a.todo).toContain('stačil chybějící tržbu dorovnat')
    // Above target: the chance is capped at a quarter of the runrate.
    const b = channelAdvice(ch({ kanal: 'Zbozi', plan: 1_000_000, rr: 1_050_000, sp_plan: 100_000, sp_rr: 50_000 }))!
    expect([b.kind, b.title, b.impact]).toEqual(['add', 'Prostor přidat rozpočet', 262_500])
  })

  it('never asks for more budget for brand or affiliate', () => {
    const brand = channelAdvice(ch({ kanal: 'Google ads brand', typ: 'brand', plan: 1_000_000, rr: 800_000, sp_plan: 100_000, sp_rr: 30_000, pricina: 'hodnota objednávky', aov_pct: 80 }))!
    expect([brand.kind, brand.title]).toEqual(['aov', 'Nakupují za míň'])
    const affil = channelAdvice(ch({ kanal: 'Affil', plan: 1_000_000, rr: 500_000, sp_plan: 180_000, sp_rr: 90_000 }))!
    expect(affil.kind).toBe('gap')
    expect(affil.todo).toContain('Příčinu nejde rozložit')
  })

  it('with the profit goal, calls out expensive revenue by the marketing profit lost, with the main cause', () => {
    const expensive = { kanal: 'Google ads sea', plan: 1_000_000, rr: 700_000, sp_plan: 200_000, sp_rr: 200_000, mp1_plan: 400_000, mp1_rr: 200_000, pricina: 'konverze', cr_pct: 80 }
    const a = channelAdvice(ch(expensive), 'mp1')!
    expect([a.kind, a.title, a.impact]).toEqual(['pno', 'Drahá tržba', 200_000])
    expect(a.fact).toContain('Hlavní příčina: konverze je na 80')
    const b = channelAdvice(ch({ ...expensive, sp_rr: 250_000, mp1_rr: 150_000, pricina: '' }), 'mp1')!
    expect(b.title).toBe('Přečerpaný rozpočet a drahá tržba')
    expect(b.todo).toContain('Ubrat rozpočet')
  })

  it('with the revenue goal, does not tell an expensive channel short of revenue to cut, and adds budget at a somewhat higher PNO', () => {
    const a = channelAdvice(ch({ kanal: 'Google ads sea', plan: 1_000_000, rr: 700_000, sp_plan: 200_000, sp_rr: 200_000, mp1_plan: 400_000, mp1_rr: 200_000, pricina: 'konverze', cr_pct: 80 }))!
    expect([a.kind, a.impact]).toEqual(['cr', 300_000])
    expect(a.fact).toContain('rozpočet nekrátit')
    // PNO target 20 %, real 24 % (1,2×), spend at 84 %: more budget for revenue; with the profit goal no.
    const held = ch({ kanal: 'Google ads sea', plan: 1_000_000, rr: 700_000, sp_plan: 200_000, sp_rr: 168_000, mp1_plan: 400_000, mp1_rr: 300_000 })
    const b = channelAdvice(held)!
    expect([b.kind, b.title, b.impact]).toEqual(['add', 'Přidat rozpočet', 300_000])
    expect(b.fact).toContain('mírně nad targetem')
    expect(channelAdvice(held, 'mp1')!.kind).toBe('pno')
    // On target and expensive: a note on PNO, but after everything that misses revenue.
    const list = advice([
      ch({ kanal: 'Heureka', plan: 1_000_000, rr: 1_000_000, sp_plan: 100_000, sp_rr: 150_000, mp1_plan: 400_000, mp1_rr: 100_000 }),
      ch({ kanal: 'Direct', typ: 'direct', plan: 200_000, rr: 100_000 }),
    ])
    expect(list.map((x) => [x.kanal, x.kind])).toEqual([['Direct', 'gap'], ['Heureka', 'pno']])
  })

  it('says what to check by the cause and the kind of channel', () => {
    const gap = { plan: 1_000_000, rr: 700_000 }
    expect(channelAdvice(ch({ kanal: 'Heureka', ...gap, pricina: 'návštěvy', vis_pct: 70 }))!.todo).toContain('feed')
    expect(channelAdvice(ch({ kanal: 'Google organic nonbrand', typ: 'nonpaid', ...gap, pricina: 'návštěvy', vis_pct: 70 }))!.todo).toContain('Search Console')
    expect(channelAdvice(ch({ kanal: 'Newsletter', typ: 'nonpaid', ...gap, pricina: 'konverze', cr_pct: 70 }))!.todo).toContain('rozesílce')
    expect(channelAdvice(ch({ kanal: 'Heureka', ...gap, pricina: 'konverze', cr_pct: 70 }))!.todo).toContain('ceny')
    // Spend drawn in full but fewer visits: the price of a click, not the budget.
    expect(channelAdvice(ch({ kanal: 'Google ads pmax', ...gap, sp_plan: 100_000, sp_rr: 100_000, pricina: 'návštěvy', vis_pct: 70 }))!.todo).toContain('podíl zobrazení')
  })

  it('points out a channel that earns well above target at a low PNO, and keeps quiet about one on target', () => {
    const a = channelAdvice(ch({ kanal: 'Google ads pla', plan: 100_000, rr: 150_000, sp_plan: 30_000, sp_rr: 30_000 }))!
    expect([a.kind, a.good, a.impact]).toEqual(['win', true, 50_000])
    expect(channelAdvice(ch({ kanal: 'Direct', typ: 'direct', plan: 100_000, rr: 98_000 }))).toBeNull()
  })
})

describe('the list of recommendations', () => {
  it('keeps the markets only, leaves out amounts too small for the market and puts the most money first', () => {
    const list = advice([
      ch({ kanal: 'TOTAL', druh: 'celkem', plan: 10_000_000, rr: 9_000_000 }),
      ch({ kanal: 'Direct', typ: 'direct', plan: 1_000_000, rr: 900_000 }), // 100 000 Kč: shown (minimum 50 000)
      ch({ kanal: 'Referral', typ: 'nonpaid', plan: 1_000_000, rr: 970_000 }), // above 95 %: nothing to say
      ch({ kanal: 'Other', typ: 'nonpaid', plan: 300_000, rr: 270_000 }), // 30 000 Kč: too small for RS CZ
      ch({ trh: 'SE SI', kanal: 'TOTAL', druh: 'celkem', plan: 100_000, rr: 90_000 }),
      ch({ trh: 'SE SI', kanal: 'Direct', typ: 'direct', plan: 20_000, rr: 14_000 }), // 6 000 Kč: shown (minimum 5 000)
      ch({ trh: 'VŠE', kanal: 'Facebook', plan: 5_000_000, rr: 0 }), // the sum of all markets is not a market
    ])
    expect(list.map((a) => [a.trh, a.kanal, a.impact])).toEqual([['RS CZ', 'Direct', 100_000], ['SE SI', 'Direct', 6_000]])
  })

  it('gives at most one recommendation per channel and market on the sample sheet', () => {
    const grids = ['stav_raw', 'scenare', 'prehled', 'krivky', 'kanaly_raw', 'vstupy_raw', 'historie'].map((id) => (sample as Record<string, { values: Grid }>)[id].values)
    const p = parseAll(grids, '2026_12')
    const list = advice(computeKanaly(p.kanalyRaw, p.vstupy))
    expect(list.length).toBeGreaterThan(5)
    expect(list.every((a) => (MARKETS as readonly string[]).includes(a.trh))).toBe(true)
    expect(new Set(list.map((a) => `${a.trh}|${a.kanal}`)).size).toBe(list.length)
    const order = list.map((a) => [a.tier, -a.impact])
    expect(order).toEqual([...order].sort((x, y) => x[0] - y[0] || x[1] - y[1]))
    const profit = advice(computeKanaly(p.kanalyRaw, p.vstupy), 'mp1').map((a) => a.impact)
    expect(profit).toEqual([...profit].sort((x, y) => y - x))
  })
})
