import { describe, expect, it } from 'vitest'
import {
  campaignKey, campaignPublications, canSeeFinance, change, cleanFinance, costTotals, emptyFinance, evaluationChecklist, type Finance, formatChange, formatMoney, formatPercent,
  isEmptyFinance, isFinanceAdmin, kpis, lastYearOf, normalizeAccess, normalizeFinance, parseAmount, pendingEvaluations,
} from '../src/lib/finance'
import { type Akce, emptyLinks, SIGNIFICANT_DAY } from '../src/lib/model'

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
    const totals = costTotals([{ amount: 120000, tag: 'Brand', note: '' }, { amount: 80000, tag: 'Performance', note: '' }, { amount: 5000, tag: 'Brand', note: '' }])
    expect(totals).toEqual({ Brand: 125000, Performance: 80000, total: 205000 })
  })

  it('drops rows without an amount and tidies what is saved', () => {
    const saved = cleanFinance(finance({ costs: [{ amount: 0, tag: 'Brand', note: 'prázdný' }, { amount: 1500.4, tag: 'Performance', note: ' SMS ' }], summary: ' ok ' }))
    expect(saved.costs).toEqual([{ amount: 1500, tag: 'Performance', note: 'SMS' }])
    expect(saved.summary).toBe('ok')
    expect(isEmptyFinance(finance({ costs: [{ amount: 0, tag: 'Brand', note: '' }] }))).toBe(true)
  })

  it('survives documents saved by another version', () => {
    expect(normalizeFinance(undefined)).toEqual(emptyFinance())
    const f = normalizeFinance({ costs: [{ amount: 100, tag: 'Jiný', note: 5 }, null, { amount: -3 }], results: { revenue: '5' }, evaluated: 'ano' })
    expect(f.costs).toEqual([{ amount: 100, tag: 'Performance', note: '' }])
    expect(f.results.revenue).toBeNull()
    expect(f.evaluated).toBe(false)
  })
})

describe('kpis', () => {
  const f = finance({
    costs: [{ amount: 60000, tag: 'Brand', note: '' }, { amount: 90000, tag: 'Performance', note: '' }],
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
    const k = kpis(finance({ costs: [{ amount: 1000, tag: 'Brand', note: '' }], results: { revenue: null, orders: 10, sessions: 0, views: null } }))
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
    ]
    const money = new Map([['done', finance({ evaluated: true })], ['bf', finance({ costs: [{ amount: 1, tag: 'Brand', note: '' }] })]])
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
