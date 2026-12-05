import { describe, expect, it } from 'vitest'
import { type AutoResults, emptyFinance, type Finance } from '../src/lib/finance'
import { compare, type CostLine, emptyMetrics, type Metrics, scopesOf } from '../src/lib/metrics'
import { type Akce, emptyLinks, SIGNIFICANT_DAY } from '../src/lib/model'
import {
  campaignRows, cleanReportNotes, costPlan, emptyNotes, extremes, marketRows, marketsWithoutPlan, monthLabel, monthTotals, newlyMeasured, normalizeReportNotes, OTHER_TEAM, planGap,
  plannedPno, planWords, pnoRanking, pointWords, publicationCounts, reportNotesId, reportPeriod, revenueBridge, revenuePlan, signedMoney, trendMonths, verdict, type VerdictInput, yearWords,
} from '../src/lib/report'

const CZ = 'Růžový Slon CZ'
const SK = 'Růžový Slon SK'
const KS = 'Kondomshop CZ'

const month = (m: string, market: string, revenue: number | null, orders: number | null = null, sessions: number | null = null, target: number | null = null) =>
  ({ m, market, revenue, orders, sessions, target, goods: false })
const day = (d: string, market: string, revenue: number | null) => ({ d, market, revenue, plan: 10, lastYear: 9, lastYearDate: 8, sessions: null, orders: null })

// Made-up numbers: CZ and SK have everything in both years, the third market got its visits and orders only this year.
const data = (over: Partial<Metrics> = {}): Metrics => ({
  ...emptyMetrics(),
  asOf: '2026-12-03', closedThrough: '2026-10', lastMonth: '2026-11',
  months: [
    month('2025-11', CZ, 200000, 200, 10000), month('2026-10', CZ, 150000, 150, 9000, 140000), month('2026-11', CZ, 300000, 250, 12000, 280000),
    month('2025-11', SK, 50000, 50, 2500), month('2026-11', SK, 45000, 50, 2000, 50000),
    month('2025-11', KS, 40000), month('2026-11', KS, 44000, 40, 900),
  ],
  costs: [
    { m: '2026-11', market: CZ, tag: 'Performance', line: 'Google Ads', actual: 30000, plan: 28000, forecast: null, spend: null },
    { m: '2026-11', market: 'Růžový Slon', tag: 'Brand', line: 'TV', actual: 20000, plan: 25000, forecast: null, spend: null },
  ],
  days: [day('2026-12-01', CZ, 10), day('2026-12-02', CZ, 12), day('2026-12-03', CZ, null)],
  ...over,
})

const scope = (metrics: Metrics, id: string) => {
  const found = scopesOf(metrics).find((s) => s.id === id)
  if (!found) throw new Error(`no scope ${id}`)
  return found
}
const plain = (s: string) => s.replace(/\u00a0/g, ' ')

describe('period of the report', () => {
  it('starts with the last complete month and offers the running one', () => {
    const m = data()
    expect(reportPeriod(m, scope(m, 'eshopy'), '')).toEqual({ month: '2026-11', first: '2025-11', newest: '2026-12', through: '' })
    expect(reportPeriod(m, scope(m, 'eshopy'), '2026-12')).toMatchObject({ month: '2026-12', through: '2026-12-02' })
    expect(reportPeriod(m, scope(m, 'eshopy'), '2026-10')).toMatchObject({ month: '2026-10', through: '' })
  })

  it('falls back to the last complete month when the wanted one is out of the data', () => {
    const m = data()
    expect(reportPeriod(m, scope(m, 'eshopy'), '2024-03').month).toBe('2026-11')
    expect(reportPeriod(m, scope(m, 'eshopy'), '2027-01').month).toBe('2026-11')
    // a market without daily numbers has no running month
    expect(reportPeriod(m, scope(m, SK), '2026-12')).toMatchObject({ month: '2026-11', newest: '2026-11', through: '' })
  })

  it('lists thirteen months that end with the month and begin with the same month a year earlier', () => {
    const months = trendMonths('2026-02')
    expect(months).toHaveLength(13)
    expect(months[0]).toBe('2025-02')
    expect(months[11]).toBe('2026-01')
    expect(months[12]).toBe('2026-02')
    expect(monthLabel('2026-11')).toBe('listopad 2026')
  })

  it('counts each month over the markets that have it and leaves out what is not there', () => {
    const m = data()
    const [none, october, november, running] = monthTotals(m, scope(m, 'eshopy'), ['2026-09', '2026-10', '2026-11', '2026-12'])
    expect(none).toBeNull()
    expect(october?.revenue).toBe(150000)
    expect(november?.revenue).toBe(389000)
    expect(running).toBeNull()
  })
})

describe('plans', () => {
  it('holds revenue against the plan of the markets that have one', () => {
    const m = data()
    const now = compare(m, scope(m, 'eshopy'), ['2026-11']).now
    expect(revenuePlan(now)).toEqual({ actual: 345000, plan: 330000 })
    expect(marketsWithoutPlan(m, [CZ, SK, KS], ['2026-11'])).toEqual([KS])
    expect(revenuePlan(compare(m, scope(m, KS), ['2026-11']).now)).toBeNull()
  })

  it('plans PNO only when costs and revenue are planned for the same markets', () => {
    expect(plannedPno(50000, { actual: 345000, plan: 400000 }, [])).toBeCloseTo(0.125)
    expect(plannedPno(50000, { actual: 345000, plan: 400000 }, [KS])).toBeNull()
    expect(plannedPno(null, { actual: 345000, plan: 400000 }, [])).toBeNull()
    expect(plannedPno(50000, null, [])).toBeNull()
  })

  it('names the markets whose visits are new this year', () => {
    expect(newlyMeasured(data(), [CZ, SK, KS], ['2026-11'])).toEqual([KS])
  })

  it('takes the finance plan where there is one, otherwise the plan of marketing', () => {
    const line = (over: Partial<CostLine>): CostLine => ({ tag: 'Brand', line: 'TV', actual: 0, plan: null, forecast: 0, before: 0, ...over })
    const fp = costPlan([line({ actual: 20, plan: 25, forecast: 30 }), line({ tag: 'Performance', line: 'PPC', actual: 30, plan: 28, forecast: 31 }), line({ tag: 'Ostatní', line: 'Mzdy', actual: 99, plan: 90 })])
    expect(fp).toEqual({ source: 'fp', brand: { actual: 20, plan: 25 }, performance: { actual: 30, plan: 28 }, total: { actual: 50, plan: 53 } })
    const mkt = costPlan([line({ actual: 20, forecast: 30 }), line({ tag: 'Performance', line: 'PPC', actual: 30 })])
    expect(mkt).toEqual({ source: 'mkt', brand: { actual: 20, plan: 30 }, performance: { actual: 30, plan: null }, total: { actual: 50, plan: 30 } })
    expect(costPlan([line({ actual: 20 })])).toMatchObject({ source: null, total: { actual: 20, plan: null } })
    expect(costPlan([])).toMatchObject({ source: null, total: { actual: 0, plan: null } })
  })
})

describe('comparisons in words', () => {
  it('says how a number stands against its plan', () => {
    expect(planWords(1032, 1000)).toMatchObject({ direction: 'up' })
    expect(plain(planWords(1032, 1000)?.text ?? '')).toBe('3,2 % nad plánem')
    expect(plain(planWords(880, 1000)?.text ?? '')).toBe('12 % pod plánem')
    expect(planWords(1000.2, 1000)).toMatchObject({ direction: 'flat', text: 'přesně podle plánu' })
    expect(planWords(5, null)).toBeNull()
    expect(planWords(null, 5)).toBeNull()
    expect(planWords(5, 0)).toBeNull()
  })

  it('says how a number stands against last year', () => {
    expect(plain(yearWords(121, 100)?.text ?? '')).toBe('o 21 % víc než loni')
    expect(yearWords(95, 100)).toMatchObject({ direction: 'down' })
    expect(plain(yearWords(95, 100)?.text ?? '')).toBe('o 5,0 % míň než loni')
    expect(yearWords(100, 100)?.text).toBe('stejně jako loni')
    expect(yearWords(100, null)).toBeNull()
  })

  it('compares two shares in percentage points', () => {
    expect(plain(pointWords(0.228, 0.226, 'plan')?.text ?? '')).toBe('o 0,2 p. b. víc než plán')
    expect(plain(pointWords(0.0461, 0.0497, 'year', 2)?.text ?? '')).toBe('o 0,36 p. b. míň než loni')
    expect(pointWords(0.1, 0.1002, 'plan')).toMatchObject({ direction: 'flat', text: 'stejně jako plán' })
    expect(pointWords(0.1, null, 'year')).toBeNull()
  })

  it('writes the gap to the plan in money', () => {
    expect(plain(planGap({ actual: 944000, plan: 1000000 }, 'revenue'))).toBe('chybělo 56 tis. Kč')
    expect(plain(planGap({ actual: 944000, plan: 1000000 }, 'revenue', true))).toBe('chybí 56 tis. Kč')
    expect(plain(planGap({ actual: 1200000, plan: 1000000 }, 'revenue'))).toBe('o 200 tis. Kč víc')
    expect(plain(planGap({ actual: 1060000, plan: 1000000 }, 'cost'))).toBe('o 60 tis. Kč víc')
    expect(plain(planGap({ actual: 880000, plan: 1000000 }, 'cost'))).toBe('zbylo 120 tis. Kč')
    expect(planGap({ actual: 1000000, plan: 1000000 }, 'cost')).toBe('')
    expect(plain(signedMoney(-15000))).toBe('−15 tis. Kč')
    expect(plain(signedMoney(2340000))).toBe('+2,34 mil. Kč')
    expect(plain(signedMoney(0))).toBe('0 Kč')
  })
})

describe('where the change in revenue came from', () => {
  it('splits the change into visits, conversion and average order, in this order', () => {
    // 10 000 visits × 2 % × 1 000 Kč → 12 000 visits × 2,0833 % × 1 200 Kč
    const bridge = revenueBridge(data(), [CZ], ['2026-11'])
    expect(bridge).toMatchObject({ before: 200000, now: 300000, sessions: 40000, conversion: 10000, aov: 50000, other: 0, unsplit: [] })
    expect(bridge?.drivers?.before).toEqual({ sessions: 10000, conversion: 0.02, aov: 1000 })
    expect(bridge?.drivers?.now.aov).toBe(1200)
  })

  it('keeps markets without visits or orders in one of the years as a step of their own', () => {
    const bridge = revenueBridge(data(), [CZ, SK, KS], ['2026-11'])
    expect(bridge).toMatchObject({ before: 290000, now: 389000, other: 4000, unsplit: [KS] })
    if (!bridge) throw new Error('no bridge')
    expect(bridge.sessions + bridge.conversion + bridge.aov + bridge.other).toBe(bridge.now - bridge.before)
    // the three effects are of CZ and SK together: 12 500 → 14 000 visits
    expect(bridge.drivers?.before.sessions).toBe(12500)
    expect(bridge.drivers?.now.sessions).toBe(14000)
  })

  it('adds up to the crown even when nothing divides evenly', () => {
    const odd = data({ months: [month('2025-11', CZ, 123457, 137, 9871), month('2026-11', CZ, 150003, 151, 10007), month('2025-11', SK, 7919, 11, 613), month('2026-11', SK, 6007, 7, 701)] })
    const bridge = revenueBridge(odd, [CZ, SK], ['2026-11'])
    if (!bridge) throw new Error('no bridge')
    expect(Number.isInteger(bridge.sessions) && Number.isInteger(bridge.conversion) && Number.isInteger(bridge.aov)).toBe(true)
    expect(bridge.sessions + bridge.conversion + bridge.aov + bridge.other).toBe(bridge.now - bridge.before)
    expect(bridge.other).toBe(0)
  })

  it('shows a fall with its signs', () => {
    const bridge = revenueBridge(data(), [SK], ['2026-11'])
    // 2 500 → 2 000 visits at 2 % and 1 000 Kč; conversion 2 % → 2,5 %; average order 1 000 → 900 Kč
    expect(bridge).toMatchObject({ sessions: -10000, conversion: 10000, aov: -5000, other: 0 })
  })

  it('has nothing to split without last year or without visits', () => {
    expect(revenueBridge(data(), [CZ], ['2026-10'])).toBeNull()
    expect(revenueBridge(data(), [KS], ['2026-11'])).toMatchObject({ sessions: 0, conversion: 0, aov: 0, other: 4000, unsplit: [KS], drivers: null })
  })
})

describe('markets and what moved the most', () => {
  it('gives every market of the selection a row, counted the same way as the whole', () => {
    const m = data({ months: [...data().months, month('2025-11', 'Flagranti CZ', 9000)] })
    const rows = marketRows(scope(m, 'eshopy'), (one) => compare(m, one, ['2026-11']))
    expect(rows.map((r) => [r.market, r.missing, r.cmp.now.revenue])).toEqual([[CZ, false, 300000], [SK, false, 45000], [KS, false, 44000], ['Flagranti CZ', true, null]])
  })

  it('finds what added the most and what lost the most in crowns', () => {
    const found = extremes([{ name: 'A', now: 120, before: 100 }, { name: 'B', now: 90, before: 100 }, { name: 'C', now: 1100, before: 1090 }, { name: 'D', now: 50, before: null }])
    expect(found?.best).toMatchObject({ name: 'A', diff: 20 })
    expect(found?.best.change).toBeCloseTo(0.2)
    expect(found?.worst).toMatchObject({ name: 'B', diff: -10 })
    expect(extremes([{ name: 'A', now: 120, before: 100 }, { name: 'D', now: 50, before: null }])).toBeNull()
  })
})

describe('verdict', () => {
  const input = (over: Partial<VerdictInput> = {}): VerdictInput => ({
    period: 'listopad 2026', through: '',
    revenue: 389000, revenueBefore: 290000, revenuePlan: { actual: 345000, plan: 330000 },
    bridge: revenueBridge(data(), [CZ, SK, KS], ['2026-11']),
    costs: 50000, costsPlan: 53000, pno: 0.1285, pnoPlan: 0.1606, pnoBefore: 0.1034,
    movers: { of: 'market', best: { name: CZ, diff: 100000, change: 0.5 }, worst: { name: SK, diff: -5000, change: -0.1 } },
    ...over,
  })

  it('tells a whole month in four sentences', () => {
    const text = verdict(input()).map(plain)
    expect(text).toHaveLength(4)
    expect(text[0]).toBe('Tržby za listopad 2026 byly 389 tis. Kč: 4,5 % nad plánem a o 34 % víc než loni.')
    expect(text[1]).toMatch(/^Meziroční růst táhl[ay] hlavně .+ \(\+\d+ tis\. Kč\)/)
    expect(text[2]).toBe('Marketing stál 50 tis. Kč, 5,7 % pod plánem, a PNO vyšlo 12,9 % (plán 16,1 %, loni 10,3 %).')
    expect(text[3]).toBe(`Nejvíc meziročně přidal trh ${CZ} (+100 tis. Kč, +50 %), nejvíc ubral trh ${SK} (−5 000 Kč, −10 %).`)
  })

  it('names what caused a fall and what eased it', () => {
    const bridge = revenueBridge(data(), [SK], ['2026-11'])
    const text = verdict(input({ revenue: 45000, revenueBefore: 50000, revenuePlan: { actual: 45000, plan: 50000 }, bridge, movers: null })).map(plain)
    expect(text[0]).toBe('Tržby za listopad 2026 byly 45 tis. Kč: 10 % pod plánem a o 10 % míň než loni.')
    expect(text[1]).toBe('Meziroční pokles způsobily hlavně návštěvy (−10 tis. Kč), zmírnila ho konverze (+10 tis. Kč).')
  })

  it('says so when the plan or last year is missing, and leaves out sentences without numbers', () => {
    const text = verdict(input({ revenuePlan: null, bridge: null, costs: null, movers: null })).map(plain)
    expect(text).toEqual(['Tržby za listopad 2026 byly 389 tis. Kč: o 34 % víc než loni. Plán tržeb pro tento výběr není.'])
    expect(plain(verdict(input({ revenuePlan: null, revenueBefore: null, bridge: null, costs: null, movers: null }))[0])).toBe('Tržby za listopad 2026 byly 389 tis. Kč. Plán ani loňské číslo pro srovnání nejsou.')
    expect(plain(verdict(input({ costsPlan: null, pnoPlan: null, pnoBefore: null, bridge: null, movers: null }))[1])).toBe('Marketing stál 50 tis. Kč a PNO vyšlo 12,9 %.')
  })

  it('speaks of all markets when they all went the same way', () => {
    const up = verdict(input({ movers: { of: 'group', best: { name: 'Placené nonbrand', diff: 9000, change: 0.3 }, worst: { name: 'CRM', diff: 100, change: 0.01 } } })).map(plain)
    expect(up[3]).toBe('Všechny skupiny kanálů meziročně rostly, nejvíc skupina kanálů Placené nonbrand (+9 000 Kč, +30 %).')
    const down = verdict(input({ movers: { of: 'market', best: { name: CZ, diff: -100, change: -0.01 }, worst: { name: SK, diff: -5000, change: -0.1 } } })).map(plain)
    expect(down[3]).toBe(`Všechny trhy meziročně klesly, nejvíc trh ${SK} (−5 000 Kč, −10 %).`)
  })

  it('keeps to revenue while the month is running', () => {
    const text = verdict(input({ period: 'prosinec 2026', through: '2026-12-02', revenue: 22000, revenueBefore: 20000, revenuePlan: { actual: 22000, plan: 24000 } })).map(plain)
    expect(text).toEqual([
      'Prosinec 2026 ještě běží. K 2. 12. jsou tržby 22 tis. Kč: 8,3 % pod plánem na ty dny a o 10 % víc než ve stejných dnech loni.',
      'Náklady, PNO a rozklad změny tržeb budou v reportu, až měsíc skončí.',
    ])
  })

  it('has nothing to say without revenue', () => {
    expect(verdict(input({ revenue: null }))).toEqual(['Za listopad 2026 zatím nejsou tržby, proto tu shrnutí chybí.'])
  })
})

describe('campaigns of the month', () => {
  const akce = (id: string, over: Partial<Akce> = {}): Akce => ({
    id, name: `Kampaň ${id}`, type: 'Hlavní kampaň', dateFrom: '2026-11-10', dateTo: '2026-11-20', domains: [CZ], stores: [], benefit: '', info: '', links: emptyLinks(), ...over,
  })
  const finance = (cost: number, revenue: number | null, over: Partial<Finance> = {}): Finance => ({
    ...emptyFinance(), costs: cost ? [{ amount: cost, tag: 'Performance', kind: 'direct', note: '' }] : [], results: { revenue, orders: null, sessions: null, views: null }, ...over,
  })
  const counted = (revenue: number, lastYear: number | null): AutoResults =>
    ({ from: '2026-11-10', to: '2026-11-20', through: '2026-11-20', markets: [CZ], missing: [], revenue, orders: 10, sessions: 500, plan: null, lastYear })

  it('lists the campaigns that ran in the month for the markets of the selection, oldest first', () => {
    const m = data()
    const all = [
      akce('b', { dateFrom: '2026-11-25', dateTo: '2026-12-05' }), akce('a', { dateFrom: '2026-10-28', dateTo: '2026-11-02' }),
      akce('sk', { domains: [SK] }), akce('all', { domains: [], dateFrom: '2026-11-11' }),
      akce('october', { dateFrom: '2026-10-01', dateTo: '2026-10-31' }), akce('day', { type: SIGNIFICANT_DAY }),
    ]
    const rows = (id: string) => campaignRows(all, new Map(), new Map(), scope(m, id), '2026-11-01', '2026-11-30').map((r) => r.akce.id)
    expect(rows(CZ)).toEqual(['a', 'all', 'b'])
    expect(rows('eshopy')).toEqual(['a', 'sk', 'all', 'b'])
  })

  it('shows what people typed and fills the rest from the daily numbers', () => {
    const m = data()
    const last = akce('last', { name: 'Kampaň typed 2025', dateFrom: '2025-11-10', dateTo: '2025-11-20' })
    const all = [akce('typed', { name: 'Kampaň typed 2026' }), akce('auto'), akce('empty'), last]
    const money = new Map([['typed', finance(20000, 200000)], ['auto', finance(5000, null)], ['last', finance(0, 160000)], ['empty', finance(0, null, { skipped: true })]])
    const auto = new Map([['auto', counted(100000, 80000)], ['typed', counted(999, 1)]])
    const [a, e, t] = campaignRows(all, money, auto, scope(m, CZ), '2026-11-01', '2026-11-30')
    expect(t).toMatchObject({ pno: 0.1, auto: [], revenueBefore: 160000, filled: true })
    expect(t.costs).toEqual({ Brand: 0, Performance: 20000, direct: 20000, indirect: 0, total: 20000 })
    expect(a).toMatchObject({ pno: 0.05, revenueBefore: 80000, filled: true })
    expect(a.auto).toContain('revenue')
    expect(a.finance.results.revenue).toBe(100000)
    expect(e).toMatchObject({ pno: null, revenueBefore: null, filled: false })
  })

  it('ranks by PNO only when there is enough to rank', () => {
    const m = data()
    const pnos = [0.3, 0.05, 0.2, 0.1, 0.25, 0.15, 0.4]
    const all = pnos.map((_, i) => akce(`k${i}`))
    const money = new Map(pnos.map((p, i) => [`k${i}`, finance(p * 100000, 100000)]))
    const rows = campaignRows([...all, akce('none')], money, new Map(), scope(m, CZ), '2026-11-01', '2026-11-30')
    const ranking = pnoRanking(rows)
    expect(ranking.best.map((r) => r.akce.id)).toEqual(['k1', 'k3', 'k5'])
    expect(ranking.worst.map((r) => r.akce.id)).toEqual(['k6', 'k0', 'k4'])
    const three = pnoRanking(rows.slice(0, 3))
    expect([three.best.length, three.worst.length]).toEqual([1, 1])
    expect(pnoRanking(rows.slice(0, 1))).toEqual({ best: [], worst: [] })
  })
})

describe('publications of the month', () => {
  const pub = (dateFrom: string, channels: string[], domains: string[] = [CZ], dateTo = dateFrom) => ({ dateFrom, dateTo, channels, domains })
  const templates = [{ team: 'CRM', channels: ['Newsletter'] }, { team: 'CRM', channels: ['SMS'] }, { team: 'Sociální sítě', channels: ['IG - post'] }, { team: 'Sociální sítě', channels: ['IG - stories'] }]
  const pubs = [
    pub('2026-11-03', ['Newsletter']), pub('2026-11-10', ['Newsletter']), pub('2026-11-12', ['SMS'], [SK]),
    pub('2026-11-05', ['IG - post', 'IG - stories']), pub('2026-11-20', ['Rádio'], []), pub('2026-11-21', []),
    pub('2026-10-28', ['IG - post'], [CZ], '2026-11-02'), pub('2026-10-06', ['Newsletter']), pub('2026-10-07', ['Podcasty']),
    pub('2026-12-01', ['Newsletter']),
  ]

  it('counts by team and channel against the month before', () => {
    const m = data()
    const counts = publicationCounts(pubs, scope(m, 'eshopy'), '2026-11', templates)
    expect(counts).toMatchObject({ now: 7, before: 3 })
    expect(counts.teams.map((t) => [t.name, t.now, t.before])).toEqual([['CRM', 3, 1], ['Sociální sítě', 2, 1], [OTHER_TEAM, 2, 1]])
    expect(counts.teams[0].channels).toEqual([{ name: 'Newsletter', now: 2, before: 1 }, { name: 'SMS', now: 1, before: 0 }])
    // a publication with two channels of one team counts once in the team and once in each channel
    expect(counts.teams[1].channels).toEqual([{ name: 'IG - post', now: 2, before: 1 }, { name: 'IG - stories', now: 1, before: 0 }])
    expect(counts.teams[2].channels.map((c) => c.name)).toEqual(['Bez kanálu', 'Rádio', 'Podcasty'])
  })

  it('keeps to the markets of the selection and to what has no market', () => {
    const m = data()
    const counts = publicationCounts(pubs, scope(m, SK), '2026-11', templates)
    // the SMS for this market and the radio spot that has no market
    expect(counts).toMatchObject({ now: 2, before: 0 })
    expect(counts.teams.map((t) => [t.name, t.now])).toEqual([['CRM', 1], [OTHER_TEAM, 1]])
  })
})

describe('commentary', () => {
  it('reads whatever is stored', () => {
    expect(normalizeReportNotes(undefined)).toEqual(emptyNotes())
    expect(normalizeReportNotes({ what: 5, why: 'Protože', next: null, updatedAt: 12, updatedBy: { uid: 'u', name: 'Test', email: 'test@ruzovyslon.cz' } }))
      .toEqual({ what: '', why: 'Protože', next: '', updatedAt: 12, updatedBy: { uid: 'u', name: 'Test', email: 'test@ruzovyslon.cz' } })
  })

  it('saves the three texts, trimmed', () => {
    expect(cleanReportNotes({ what: '  Výpadek brány \n', why: '', next: ' Zopakovat', updatedAt: 5 })).toEqual({ what: 'Výpadek brány', why: '', next: 'Zopakovat' })
  })

  it('keeps one document per month and selection', () => {
    expect(reportNotesId('2026-11', 'eshopy')).toBe('2026-11__eshopy')
    expect(reportNotesId('2026-11', CZ)).toBe(`2026-11__${CZ}`)
    expect(reportNotesId('2026-11', 'a/b')).toBe('2026-11__a-b')
  })
})
