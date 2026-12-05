import { describe, expect, it } from 'vitest'
import {
  autoFields, autoFits, autoNote, type AutoResults, autoResultsFor, campaignKey, campaignPublications, canSeeFinance, change, cleanFinance, costTotals, emptyFinance, evaluationChecklist,
  type Finance, financeWithAuto, formatChange, formatMoney, formatPercent, isEmptyFinance, isFinanceAdmin, kpis, lastYearOf, normalizeAccess, normalizeAutoResults, normalizeFinance, parseAmount,
  pendingEvaluations, withAuto,
} from '../src/lib/finance'
import { type Akce, DEFAULT_LISTS, emptyLinks, SIGNIFICANT_DAY } from '../src/lib/model'

const akce = (over: Partial<Akce> = {}): Akce => ({
  id: 'a1', name: 'Black Friday 2026', type: 'Hlavní kampaň', dateFrom: '2026-11-20', dateTo: '2026-11-30',
  domains: [], stores: [], benefit: '', info: '', links: emptyLinks(), ...over,
})

const finance = (over: Partial<Finance> = {}): Finance => ({ ...emptyFinance(), ...over })

describe('costs', () => {
  it('reads amounts the way people type and paste them', () => {
    expect(parseAmount('250 000 Kč')).toBe(250000)
    expect(parseAmount('250 000')).toBe(250000)
    expect(parseAmount('1 234,50')).toBe(1235)
    expect(parseAmount('80000')).toBe(80000)
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('zdarma')).toBeNull()
  })

  it('sums by label', () => {
    const totals = costTotals([{ amount: 120000, tag: 'Brand', kind: 'direct', note: '' }, { amount: 80000, tag: 'Performance', kind: 'direct', note: '' }, { amount: 5000, tag: 'Brand', kind: 'direct', note: '' }])
    expect(totals).toEqual({ Brand: 125000, Performance: 80000, direct: 205000, indirect: 0, total: 205000 })
  })

  it('sums direct and indirect costs apart, whatever their label', () => {
    const totals = costTotals([
      { amount: 400000, tag: 'Brand', kind: 'direct', note: 'TV' },
      { amount: 45000, tag: 'Brand', kind: 'indirect', note: 'výroba spotu' },
      { amount: 80000, tag: 'Performance', kind: 'direct', note: 'PPC' },
      { amount: 5000, tag: 'Performance', kind: 'indirect', note: 'bannery' },
    ])
    expect(totals).toEqual({ Brand: 445000, Performance: 85000, direct: 480000, indirect: 50000, total: 530000 })
    expect(kpis(finance({ costs: [{ amount: 60, tag: 'Brand', kind: 'indirect', note: '' }, { amount: 40, tag: 'Performance', kind: 'direct', note: '' }], results: { revenue: 1000, orders: null, sessions: null, views: null } })).pno).toBe(0.1)
  })

  it('counts costs saved before the kinds existed as direct and keeps the invoice a cost came from', () => {
    const f = normalizeFinance({ costs: [{ amount: 100, tag: 'Brand', note: 'TV' }, { amount: 50, tag: 'Brand', kind: 'indirect', note: 'spot', invoice: 'FP-1/2026~11' }, { amount: 7, tag: 'Brand', kind: 'jiný', invoice: 5 }] })
    expect(f.costs).toEqual([
      { amount: 100, tag: 'Brand', kind: 'direct', note: 'TV' },
      { amount: 50, tag: 'Brand', kind: 'indirect', note: 'spot', invoice: 'FP-1/2026~11' },
      { amount: 7, tag: 'Brand', kind: 'direct', note: '' },
    ])
    expect(cleanFinance(f).costs[1].invoice).toBe('FP-1/2026~11')
    expect(Object.keys(cleanFinance(f).costs[0])).not.toContain('invoice')   // Firestore refuses undefined values
  })

  it('drops rows without an amount and tidies what is saved', () => {
    const saved = cleanFinance(finance({ costs: [{ amount: 0, tag: 'Brand', kind: 'direct', note: 'prázdný' }, { amount: 1500.4, tag: 'Performance', kind: 'direct', note: ' SMS ' }], summary: ' ok ' }))
    expect(saved.costs).toEqual([{ amount: 1500, tag: 'Performance', kind: 'direct', note: 'SMS' }])
    expect(saved.summary).toBe('ok')
    expect(isEmptyFinance(finance({ costs: [{ amount: 0, tag: 'Brand', kind: 'direct', note: '' }] }))).toBe(true)
  })

  it('survives documents saved by another version', () => {
    expect(normalizeFinance(undefined)).toEqual(emptyFinance())
    const f = normalizeFinance({ costs: [{ amount: 100, tag: 'Jiný', note: 5 }, null, { amount: -3 }], results: { revenue: '5' }, evaluated: 'ano' })
    expect(f.costs).toEqual([{ amount: 100, tag: 'Performance', kind: 'direct', note: '' }])
    expect(f.results.revenue).toBeNull()
    expect(f.evaluated).toBe(false)
    expect(f.skipped).toBe(false)
  })

  it('remembers a campaign nobody is going to evaluate', () => {
    expect(normalizeFinance({ skipped: true }).skipped).toBe(true)
    expect(normalizeFinance({ skipped: 'ano' }).skipped).toBe(false)
    expect(normalizeFinance({ skipped: true, evaluated: true })).toMatchObject({ evaluated: true, skipped: false })
    expect(cleanFinance({ ...emptyFinance(), skipped: true }).skipped).toBe(true)
    expect(isEmptyFinance({ ...emptyFinance(), skipped: true })).toBe(false)
  })
})

describe('kpis', () => {
  const f = finance({
    costs: [{ amount: 60000, tag: 'Brand', kind: 'direct', note: '' }, { amount: 90000, tag: 'Performance', kind: 'direct', note: '' }],
    results: { revenue: 1500000, orders: 1500, sessions: 45000, views: 300000 },
  })

  it('judges performance money by visits and brand money by views', () => {
    const k = kpis(f)
    expect(k.pno).toBeCloseTo(0.1)
    expect(k.costPerSession).toBeCloseTo(2)
    expect(k.costPerView).toBeCloseTo(0.2)
    expect(k.aov).toBeCloseTo(1000)
    expect(k.conversion).toBeCloseTo(1500 / 45000)
  })

  it('leaves out what cannot be computed', () => {
    const k = kpis(finance({ costs: [{ amount: 1000, tag: 'Brand', kind: 'direct', note: '' }], results: { revenue: null, orders: 10, sessions: 0, views: null } }))
    expect(k).toMatchObject({ pno: null, costPerSession: null, costPerView: null, aov: null, conversion: null })
    expect(kpis(finance({ results: { revenue: 1000, orders: null, sessions: 100, views: null } })).pno).toBeNull()
  })

  it('formats for Czech readers', () => {
    expect(formatMoney(1250000)).toBe('1 250 000 Kč')
    expect(formatMoney(2.456)).toBe('2,46 Kč')
    expect(formatMoney(null)).toBe('–')
    expect(formatPercent(0.1234)).toBe('12,3 %')
    expect(formatChange(change(120, 100))).toBe('+20 %')
    expect(formatChange(change(80, 100))).toBe('-20 %')
    expect(change(100, 0)).toBeNull()
    // A channel with more returns than sales last year: a percentage against a negative base says nothing.
    expect(change(5000, -900)).toBeNull()
  })
})

describe('evaluation', () => {
  it('asks for campaigns that ended lately and have no evaluation, the latest first', () => {
    const all = [
      akce({ id: 'bf', dateTo: '2026-11-30' }),
      akce({ id: 'running', dateTo: '2026-12-24' }),
      akce({ id: 'old', dateTo: '2026-08-31' }),
      akce({ id: 'done', dateTo: '2026-11-15' }),
      akce({ id: 'day', type: SIGNIFICANT_DAY, dateTo: '2026-11-17' }),
      akce({ id: 'singles', dateTo: '2026-11-11' }),
      akce({ id: 'small', dateTo: '2026-11-20' }),
    ]
    const money = new Map([['done', finance({ evaluated: true })], ['bf', finance({ costs: [{ amount: 1, tag: 'Brand', kind: 'direct', note: '' }] })], ['small', finance({ skipped: true })]])
    expect(pendingEvaluations(all, money, '2026-12-03').map((a) => a.id)).toEqual(['bf', 'singles'])
    expect(pendingEvaluations(all, money, '2026-11-30')).not.toContainEqual(expect.objectContaining({ id: 'bf' }))
  })

  it('lists the data to supply by the channels the campaign used', () => {
    const titles = (pubs: { channels: string[]; stores: string[] }[], a = akce()) => evaluationChecklist(a, pubs).map((g) => g.title)
    expect(titles([])).toEqual(['E-shop', 'Náklady'])
    expect(titles([{ channels: ['Newsletter', 'SMS'], stores: [] }, { channels: ['IG - reels'], stores: [] }, { channels: ['IG - Influenceři'], stores: [] }]))
      .toEqual(['E-shop', 'Náklady', 'Newsletter', 'SMS', 'Influenceři', 'Instagram a sociální sítě'])
    expect(titles([{ channels: ['HP Banner', 'Heureka Display', 'Magazín - články', 'TV'], stores: [] }]))
      .toEqual(['E-shop', 'Náklady', 'Banner na úvodní stránce', 'Magazín', 'Placená reklama', 'TV, rádio, billboardy a podcasty'])
    expect(titles([{ channels: ['Prodejny'], stores: [] }])).toContain('Prodejny')
    expect(titles([], akce({ stores: ['Havířov'] }))).toContain('Prodejny')
    expect(titles([], akce({ type: 'Kupon do objednávek' }))).toContain('Kupon')
    expect(titles([], akce({ type: 'Vendor' }))).toContain('Dodavatel')
  })

  it('counts the publications behind every channel group', () => {
    const groups = evaluationChecklist(akce(), [{ channels: ['Newsletter'], stores: [] }, { channels: ['Newsletter', 'SMS'], stores: [] }])
    expect(groups.map((g) => [g.title, g.count])).toEqual([['E-shop', undefined], ['Náklady', undefined], ['Newsletter', 2], ['SMS', 1]])
  })

  it('takes linked publications, and without them the ones that ran during the campaign on its domains', () => {
    const pub = (id: string, over: object = {}) => ({ id, akceId: null as string | null, dateFrom: '2026-11-25', dateTo: '2026-11-25', domains: ['Růžový Slon CZ'], ...over })
    const bf = akce({ domains: ['Růžový Slon CZ', 'Růžový Slon SK'] })
    const during = pub('during')
    const before = pub('before', { dateFrom: '2026-11-10', dateTo: '2026-11-19' })
    const elsewhere = pub('elsewhere', { domains: ['Kondomshop CZ'] })
    const everywhere = pub('everywhere', { domains: [] })
    const taken = pub('taken', { akceId: 'other' })
    const guess = campaignPublications(bf, [during, before, elsewhere, everywhere, taken])
    expect(guess.guessed).toBe(true)
    expect(guess.pubs.map((p) => p.id)).toEqual(['during', 'everywhere'])
    const linked = campaignPublications(bf, [during, pub('mine', { akceId: 'a1', dateFrom: '2026-10-01', dateTo: '2026-10-01' })])
    expect(linked).toEqual({ pubs: [expect.objectContaining({ id: 'mine' })], guessed: false })
    expect(campaignPublications(bf, [before])).toEqual({ pubs: [], guessed: false })
  })

  it('finds the same campaign a year earlier', () => {
    expect(campaignKey('BLACK FRIDAY 2025')).toBe(campaignKey('Black Friday 2026'))
    const now = akce()
    const before = akce({ id: 'a0', name: 'BLACK FRIDAY 2025', dateFrom: '2025-11-21', dateTo: '2025-11-30' })
    const other = akce({ id: 'x', name: 'Vánoce 2025', dateTo: '2025-12-23' })
    expect(lastYearOf(now, [now, other, before])?.id).toBe('a0')
    expect(lastYearOf(before, [now, other, before])).toBeUndefined()
  })
})

describe('numbers from the daily data', () => {
  const CZ = 'Růžový Slon CZ'
  const SK = 'Růžový Slon SK'
  const record = (over: Partial<AutoResults> = {}): AutoResults => ({
    from: '2026-11-20', to: '2026-11-30', through: '2026-11-30', markets: [CZ, SK], missing: [],
    revenue: 2_000_000, orders: 2_000, sessions: 50_000, plan: 1_600_000, lastYear: 1_800_000, ...over,
  })
  const campaign = akce({ domains: [CZ, SK] })

  it('reads the stored records and leaves out the malformed ones', () => {
    const stored = {
      a1: record(),
      onlyRevenue: { from: '2025-11-17', to: '2025-11-30', through: '2025-11-30', markets: [CZ], revenue: 900_000.4, orders: null },
      noDates: { markets: [CZ], revenue: 1 },
      noMarkets: { ...record(), markets: [] },
      noRevenue: { ...record(), revenue: null },
      text: 'x',
    }
    const all = normalizeAutoResults(stored)
    expect([...all.keys()]).toEqual(['a1', 'onlyRevenue'])
    expect(all.get('a1')).toEqual(record())
    expect(all.get('onlyRevenue')).toEqual({ from: '2025-11-17', to: '2025-11-30', through: '2025-11-30', markets: [CZ], missing: [], revenue: 900_000, orders: null, sessions: null, plan: null, lastYear: null })
    for (const raw of [null, undefined, 'x', 5, [], [record()]]) expect(normalizeAutoResults(raw).size).toBe(0)
  })

  it('belong to a campaign only while it has the dates and domains they were counted for', () => {
    expect(autoFits(record(), campaign)).toBe(true)
    expect(autoFits(record(), { ...campaign, domains: [SK, CZ] })).toBe(true)
    expect(autoFits(record(), { ...campaign, dateTo: '2026-12-01' })).toBe(false)
    expect(autoFits(record(), { ...campaign, dateFrom: '2026-11-19' })).toBe(false)
    expect(autoFits(record(), { ...campaign, domains: [CZ] })).toBe(false)
    expect(autoFits(record(), { ...campaign, domains: [CZ, SK, 'Růžový Slon HU'] })).toBe(false)
    expect(autoFits(record(), { ...campaign, type: SIGNIFICANT_DAY })).toBe(false)
    // a domain without daily data stays part of what was counted
    expect(autoFits(record({ markets: [CZ], missing: ['Flagranti CZ'] }), { ...campaign, domains: [CZ, 'Flagranti CZ'] })).toBe(true)
    // no domains in the plan = every market
    expect(autoFits(record(), { ...campaign, domains: [] })).toBe(true)
    expect(autoFits(record({ markets: [CZ], missing: [SK] }), { ...campaign, domains: [] })).toBe(false)
  })

  it('are picked for the campaigns they fit', () => {
    const all = new Map([['a1', record()], ['a2', record()], ['gone', record()]])
    const fits = autoResultsFor([campaign, akce({ id: 'a2', dateTo: '2026-12-05', domains: [CZ, SK] }), akce({ id: 'a3' })], all)
    expect([...fits.keys()]).toEqual(['a1'])
  })

  it('apply until somebody types a result, and then not at all', () => {
    const views = finance({ results: { revenue: null, orders: null, sessions: null, views: 80_000 } })
    expect(autoFields(views, record())).toEqual(['revenue', 'orders', 'sessions'])
    expect(withAuto(views, record()).results).toEqual({ revenue: 2_000_000, orders: 2_000, sessions: 50_000, views: 80_000 })
    expect(autoFields(finance(), record({ orders: null, sessions: null }))).toEqual(['revenue'])
    expect(withAuto(finance(), record({ orders: null })).results).toEqual({ revenue: 2_000_000, orders: null, sessions: 50_000, views: null })
    expect(autoFields(views, undefined)).toEqual([])
    expect(withAuto(views, undefined)).toBe(views)
    // a typed revenue may mean something else than the whole e-shop: it is never divided by the e-shop's orders
    for (const results of [{ revenue: 300_000 }, { orders: 40 }, { sessions: 900 }, { revenue: 0 }]) {
      const typed = finance({ results: { revenue: null, orders: null, sessions: null, views: null, ...results } })
      expect(autoFields(typed, record())).toEqual([])
      expect(withAuto(typed, record())).toBe(typed)
    }
    expect(kpis(withAuto(finance({ results: { revenue: 300_000, orders: null, sessions: null, views: null } }), record())).aov).toBeNull()
  })

  it('never reach what gets saved', () => {
    const typed = finance({ costs: [{ amount: 100_000, tag: 'Brand', kind: 'direct', note: '' }] })
    expect(cleanFinance(typed).results).toEqual({ revenue: null, orders: null, sessions: null, views: null })
    expect(kpis(withAuto(typed, record())).pno).toBeCloseTo(0.05)
    expect(kpis(typed).pno).toBeNull()
  })

  it('give lists and the export a result for campaigns nobody evaluated', () => {
    const stored = new Map([['a1', finance({ costs: [{ amount: 100_000, tag: 'Brand', kind: 'direct', note: '' }] })], ['a9', finance({ summary: 'ok' })]])
    const shown = financeWithAuto(stored, new Map([['a1', record()], ['a2', record({ revenue: 5 })]]))
    expect([...shown.keys()].sort()).toEqual(['a1', 'a2', 'a9'])
    expect(shown.get('a1')?.results.revenue).toBe(2_000_000)
    expect(shown.get('a1')?.costs).toHaveLength(1)
    expect(shown.get('a2')?.results.revenue).toBe(5)
    expect(shown.get('a9')).toBe(stored.get('a9'))
    expect(financeWithAuto(stored, new Map())).toBe(stored)
    expect(stored.get('a1')?.results.revenue).toBeNull()
  })

  it('say where they come from', () => {
    const rule = 'Jakmile tržby, objednávky nebo návštěvy vyplníš ručně, počítá se jen s ručně vyplněnými čísly.'
    expect(autoNote(finance(), record(), DEFAULT_LISTS.domains))
      .toBe(`Tržby, objednávky a návštěvy doplnila appka z denních dat: celý e-shop (Růžový Slon CZ SK) za 20. 11. – 30. 11. 2026. ${rule}`)
    expect(autoNote(finance(), record({ through: '2026-11-24', markets: [CZ], missing: ['Flagranti CZ'], orders: null, sessions: null }), DEFAULT_LISTS.domains))
      .toBe(`Tržby doplnila appka z denních dat: celý e-shop (Růžový Slon CZ) za 20. 11. – 24. 11. 2026, kampaň ještě běží. Bez Flagranti CZ, denní data pro ně nejsou. ${rule}`)
  })

  it('stay at hand for comparison once somebody typed their own', () => {
    const typed = finance({ results: { revenue: 300_000, orders: null, sessions: null, views: null } })
    expect(autoNote(typed, record(), DEFAULT_LISTS.domains).replace(/\u00a0/g, ' '))
      .toBe('Počítá se s ručně vyplněnými čísly. Denní data pro srovnání, celý e-shop (Růžový Slon CZ SK) za 20. 11. – 30. 11. 2026: tržby 2 000 000 Kč, objednávky 2 000, návštěvy 50 000.')
    expect(autoNote(typed, record({ orders: null, sessions: null }), DEFAULT_LISTS.domains).replace(/\u00a0/g, ' ')).toContain(': tržby 2 000 000 Kč.')
  })
})

describe('access', () => {
  it('goes by e-mail in any letter case', () => {
    const access = normalizeAccess({ admins: [' Tereza@RuzovySlon.cz '], viewers: ['ppc@ruzovyslon.cz', 'ppc@ruzovyslon.cz', 7] })
    expect(access).toEqual({ admins: ['tereza@ruzovyslon.cz'], viewers: ['ppc@ruzovyslon.cz'] })
    expect(isFinanceAdmin(access, 'TEREZA@ruzovyslon.cz')).toBe(true)
    expect(canSeeFinance(access, 'ppc@ruzovyslon.cz')).toBe(true)
    expect(isFinanceAdmin(access, 'ppc@ruzovyslon.cz')).toBe(false)
    expect(canSeeFinance(access, 'prodejna@ruzovyslon.cz')).toBe(false)
    expect(canSeeFinance(normalizeAccess(undefined), 'tereza@ruzovyslon.cz')).toBe(false)
  })
})
