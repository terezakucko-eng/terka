import { describe, expect, it } from 'vitest'
import { niceScale } from '../src/components/charts'
import {
  channelCoverage, channelGaps, channelSection, channelTree, compare, compareDays, costLines, coverage, dailyMonths, dailySpan, dayRun, daySeries, emptyMetrics, formatDelta, formatPoints,
  formatShortCount, formatShortMoney, type Metrics, monthsOf, mtd, normalizeMetrics, pickDays, refreshState, scopesOf, shiftMonth, totals, yearBefore, yearSeries,
} from '../src/lib/metrics'

const CZ = 'Růžový Slon CZ'
const SK = 'Růžový Slon SK'
const KS = 'Kondomshop CZ'
const STORES = 'Prodejny'

const month = (m: string, market: string, revenue: number | null, orders: number | null = null, sessions: number | null = null, target: number | null = null, goods = false) =>
  ({ m, market, revenue, orders, sessions, target, goods })
const day = (d: string, market: string, revenue: number | null, plan: number, lastYear: number, sessions: number | null = null, orders: number | null = null, lastYearDate: number | null = lastYear - 1) =>
  ({ d, market, revenue, plan, lastYear, lastYearDate, sessions, orders })

const data = (over: Partial<Metrics> = {}): Metrics => ({
  ...emptyMetrics(),
  asOf: '2026-12-03', closedThrough: '2026-10', lastMonth: '2026-11',
  months: [
    month('2025-10', CZ, 100, 10, 1000), month('2025-11', CZ, 200, 20, 2000),
    month('2026-10', CZ, 150, 12, 1500, 140), month('2026-11', CZ, 300, 25, 2500, 280),
    month('2025-11', SK, 50, 5), month('2026-11', SK, 60, 6, null, 70),
    month('2025-11', KS, 40, null, null, null, true), month('2026-11', KS, 44),
    month('2025-11', STORES, 500), month('2026-11', STORES, null),
  ],
  costs: [
    { m: '2026-11', market: CZ, tag: 'Performance', line: 'Google Ads', actual: 30, plan: 28, forecast: null, spend: null },
    { m: '2026-11', market: 'Růžový Slon', tag: 'Brand', line: 'TV', actual: 20, plan: 25, forecast: null, spend: null },
    { m: '2026-11', market: '', tag: 'Ostatní', line: 'Mzdy', actual: 99, plan: null, forecast: null, spend: null },
    { m: '2025-11', market: CZ, tag: 'Performance', line: 'Google Ads', actual: 20, plan: null, forecast: null, spend: null },
    { m: '2025-11', market: 'Růžový Slon', tag: 'Brand', line: 'TV', actual: 10, plan: null, forecast: null, spend: null },
  ],
  channels: [
    { m: '2026-11', market: CZ, channel: 'Google ads sea', group: 'Paid', brand: false, sessions: 600, orders: 6, revenue: 60, cost: 30 },
    { m: '2026-11', market: CZ, channel: 'Newsletter', group: 'CRM', brand: false, sessions: 400, orders: 8, revenue: 80, cost: 0 },
    { m: '2025-11', market: CZ, channel: 'Google ads sea', group: 'Paid', brand: false, sessions: 300, orders: 3, revenue: 40, cost: 20 },
    { m: '2026-11', market: SK, channel: 'Newsletter', group: 'CRM', brand: false, sessions: 50, orders: 1, revenue: 9, cost: 0 },
  ],
  days: [
    day('2026-12-01', CZ, 10, 12, 11, 100, 1), day('2026-12-02', CZ, 12, 12, 10, 120, 2), day('2026-12-03', CZ, 14, 12, 12, 140, 3),
    day('2026-12-04', CZ, null, 12, 13), day('2026-12-05', CZ, null, 12, 14),
  ],
  ...over,
})

const scope = (metrics: Metrics, id: string) => {
  const found = scopesOf(metrics).find((s) => s.id === id)
  if (!found) throw new Error(`no scope ${id}`)
  return found
}
const plain = (s: string) => s.replace(/\u00a0/g, ' ')

describe('period', () => {
  it('lists the months of a period and steps over a year end', () => {
    expect(monthsOf('2026-03', 'month')).toEqual(['2026-03'])
    expect(monthsOf('2026-03', 'ytd')).toEqual(['2026-01', '2026-02', '2026-03'])
    expect(yearBefore('2026-11')).toBe('2025-11')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2025-12', 1)).toBe('2026-01')
  })
})

describe('scopes', () => {
  it('offers all e-shops first, then the company, brands with more countries and single markets', () => {
    const scopes = scopesOf(data())
    expect(scopes.map((s) => s.id)).toEqual(['eshopy', 'firma', 'Růžový Slon', CZ, SK, KS, STORES])
    expect(scopes[0].markets).toEqual([CZ, SK, KS])
    expect(scopes[0].shared).toEqual(['Růžový Slon', 'Kondomshop', ''])
    expect(scopes[0].whole).toBe(true)
    expect(scope(data(), 'Růžový Slon')).toMatchObject({ markets: [CZ, SK], shared: ['Růžový Slon'], whole: false })
    expect(scope(data(), CZ)).toMatchObject({ markets: [CZ], shared: [], whole: false })
  })

  it('has no company scope when there are only e-shops', () => {
    const only = data({ months: data().months.filter((r) => r.market !== STORES) })
    expect(scopesOf(only).map((s) => s.id)).not.toContain('firma')
  })
})

describe('totals', () => {
  it('leaves out markets whose data for the period have not arrived', () => {
    const m = data()
    expect(coverage(m, scope(m, 'firma'), ['2026-11'])).toEqual({ markets: [CZ, SK, KS], missing: [STORES] })
    expect(coverage(m, scope(m, 'eshopy'), ['2026-10', '2026-11'])).toEqual({ markets: [CZ], missing: [SK, KS] })
  })

  it('adds up the period with costs of the markets and the shared ones', () => {
    const m = data()
    const s = scope(m, 'eshopy')
    const t = totals(m, s.markets, s.shared, ['2026-11'], true)
    expect(t).toMatchObject({ revenue: 404, orders: 31, sessions: 2500, target: 350, targetRevenue: 360, brand: 20, performance: 30, other: 99, ads: 50, adsPlan: 53 })
    expect(t.pno).toBeCloseTo(50 / 404)
    expect(t.costPerSession).toBeCloseTo(30 / 2500)
    // Conversion counts only markets that report visits.
    expect(t.conversion).toBeCloseTo(25 / 2500)
    expect(t.aov).toBeCloseTo(404 / 31)
  })

  it('counts a single market with the costs allocated to it only, and without the plan', () => {
    const m = data()
    const s = scope(m, CZ)
    const t = totals(m, s.markets, s.shared, ['2026-11'], s.whole)
    expect(t).toMatchObject({ revenue: 300, brand: 0, performance: 30, ads: 30, adsPlan: null })
  })

  it('has no costs rather than zero when none are recorded for the period', () => {
    const m = data()
    const t = totals(m, [CZ], [], ['2026-10'])
    expect(t).toMatchObject({ revenue: 150, brand: null, performance: null, ads: null, pno: null, costPerSession: null })
  })

  it('compares with the year before over the same markets and flags mixed revenue definitions', () => {
    const m = data()
    const c = compare(m, scope(m, 'firma'), ['2026-11'])
    expect(c.missing).toEqual([STORES])
    expect(c.now.revenue).toBe(404)
    // The stores had 500 a year ago, but they are not in this year's number, so they stay out of last year's too.
    expect(c.before.revenue).toBe(290)
    expect(c.before.ads).toBe(30)
    expect(c.mixed).toBe(true)
    expect(compare(m, scope(m, CZ), ['2026-11']).mixed).toBe(false)
  })

  it('draws the year month by month and stops after the last month with data', () => {
    const m = data()
    const { now, before } = yearSeries(m, scope(m, CZ), 2026, 'revenue')
    expect(now).toHaveLength(12)
    expect(now[9]).toBe(150)
    expect(now[10]).toBe(300)
    expect(now[11]).toBeNull()
    expect(before[9]).toBe(100)
    expect(before[10]).toBe(200)
    expect(before[11]).toBeNull()
  })
})

describe('month to date', () => {
  it('runs to the last settled day and compares with the plan and last year to that day', () => {
    const m = data()
    const r = mtd(m, scope(m, 'Růžový Slon'), '2026-12')
    expect(r).toMatchObject({
      through: '2026-12-03', dayCount: 3, revenue: 36, planToDate: 36, lastYearToDate: 33, monthPlan: 60, lastYearMonth: 60,
      sessions: { value: 360, through: '2026-12-03' }, orders: { value: 6, through: '2026-12-03' }, missing: [SK],
    })
    expect(r?.outlook).toBeCloseTo(60)
    expect(r?.points.map((p) => p.cumRevenue)).toEqual([10, 22, 36, null, null])
    expect(r?.points.map((p) => p.cumPlan)).toEqual([12, 24, 36, 48, 60])
    expect(dailyMonths(m)).toEqual(['2026-12'])
  })

  it('keeps the numbers of each day next to the running totals', () => {
    const m = data()
    const r = mtd(m, scope(m, CZ), '2026-12')
    expect(r?.points.map((p) => p.revenue)).toEqual([10, 12, 14, null, null])
    expect(r?.points.map((p) => p.plan)).toEqual([12, 12, 12, 12, 12])
    expect(r?.points.map((p) => p.lastYear)).toEqual([11, 10, 12, 13, 14])
  })

  it('compares with the same date last year when asked to', () => {
    const m = data()
    const r = mtd(m, scope(m, CZ), '2026-12', 'date')
    expect(r?.points.map((p) => p.lastYear)).toEqual([10, 9, 11, 12, 13])
    expect(r?.points.map((p) => p.cumLastYear)).toEqual([10, 19, 30, 42, 55])
    expect(r).toMatchObject({ revenue: 36, planToDate: 36, lastYearToDate: 30, lastYearMonth: 55 })
    expect(mtd(m, scope(m, CZ), '2026-12')).toMatchObject({ lastYearToDate: 33, lastYearMonth: 60 })
  })

  it('has no total by date from the first day that lacks last year', () => {
    const m = data({ days: data().days.map((d) => (d.d === '2026-12-02' ? { ...d, lastYearDate: null } : d)) })
    const r = mtd(m, scope(m, CZ), '2026-12', 'date')
    expect(r?.points.map((p) => p.lastYear)).toEqual([10, null, 11, 12, 13])
    expect(r).toMatchObject({ lastYearToDate: null, lastYearMonth: null })
    expect(mtd(m, scope(m, CZ), '2026-12')).toMatchObject({ lastYearToDate: 33 })
  })

  it('reads data stored before the robot wrote the same date', () => {
    const stored = normalizeMetrics({ days: [{ d: '2026-12-01', market: CZ, revenue: 10, plan: 12, lastYear: 11 }, { d: '2026-12-02', market: CZ, revenue: 9, lastYearDate: 8 }] })
    expect(stored.days.map((d) => [d.lastYear, d.lastYearDate])).toEqual([[11, null], [null, 8]])
  })

  it('keeps orders and visits of each day, and gives every daily metric by day or running', () => {
    const m = data()
    const r = mtd(m, scope(m, CZ), '2026-12')
    if (!r) throw new Error('no days')
    expect(r.points.map((p) => p.orders)).toEqual([1, 2, 3, null, null])
    expect(r.points.map((p) => p.cumSessions)).toEqual([100, 220, 360, null, null])
    expect(daySeries(r, 'revenue', false)).toEqual([10, 12, 14, null, null])
    expect(daySeries(r, 'orders', true)).toEqual([1, 3, 6, null, null])
    expect(daySeries(r, 'conversion', false)).toEqual([1 / 100, 2 / 120, 3 / 140, null, null])
    expect(daySeries(r, 'aov', true)).toEqual([10, 22 / 3, 36 / 6, null, null])
    expect(daySeries(r, 'pno', false)).toEqual([null, null, null, null, null])              // costs are kept by months
  })

  it('stops a running total at the first day without the number', () => {
    const m = data({ days: data().days.map((d) => (d.d === '2026-12-02' ? { ...d, sessions: null } : d)) })
    const r = mtd(m, scope(m, CZ), '2026-12')
    expect(r?.points.map((p) => p.cumSessions)).toEqual([100, null, null, null, null])
    expect(r?.points.map((p) => p.sessions)).toEqual([100, null, 140, null, null])
  })

  it('runs over any days picked by date', () => {
    const m = data()
    const r = dayRun(m, scope(m, CZ), '2026-12-02', '2026-12-04')
    expect(r).toMatchObject({ from: '2026-12-02', to: '2026-12-04', through: '2026-12-03', dayCount: 2, revenue: 26, planToDate: 24, lastYearToDate: 22, monthPlan: 36, outlook: null })
    expect(r?.points.map((p) => p.d)).toEqual(['2026-12-02', '2026-12-03', '2026-12-04'])
    expect(dayRun(m, scope(m, CZ), '2026-11-01', '2026-11-30')).toBeNull()
  })

  it('knows which days the daily numbers cover and keeps a pick inside them', () => {
    expect(dailySpan(data())).toEqual({ from: '2026-12-01', to: '2026-12-05', through: '2026-12-03' })
    expect(dailySpan(emptyMetrics())).toBeNull()
    expect(dailySpan(data(), [CZ])).toMatchObject({ through: '2026-12-03' })
    expect(dailySpan(data(), [SK])).toBeNull()    // a market without daily numbers is not offered days
    const daily = { from: '2026-11-01', through: '2026-12-03' }
    expect(pickDays('2026-11-10', '2026-11-20', daily, '2026-12')).toEqual({ from: '2026-11-10', to: '2026-11-20' })
    expect(pickDays('2026-10-10', '2027-01-20', daily, '2026-12')).toEqual({ from: '2026-11-01', to: '2026-12-03' })
    expect(pickDays('2026-11-20', '2026-11-10', daily, '2026-12')).toEqual({ from: '2026-11-20', to: '2026-11-20' })
    expect(pickDays('', '', daily, '2026-11')).toEqual({ from: '2026-11-01', to: '2026-11-30' })       // nothing picked: the month on screen
    expect(pickDays('', 'zítra', daily, '2026-09')).toEqual({ from: '2026-12-01', to: '2026-12-03' })  // no days there: the newest month
  })

  it('gives the main numbers of days: no costs, and of last year only the revenue', () => {
    const m = data()
    const c = compareDays(m, scope(m, 'Růžový Slon'), '2026-12-01', '2026-12-05')
    expect(c.now).toMatchObject({ revenue: 36, orders: 6, sessions: 360, target: 36, targetRevenue: 36, ads: null, pno: null, costPerSession: null })
    expect(c.now.conversion).toBeCloseTo(6 / 360)
    expect(c.now.aov).toBeCloseTo(6)
    expect(c.before).toMatchObject({ revenue: 33, orders: null, sessions: null, conversion: null })
    expect(c).toMatchObject({ markets: [CZ], missing: [SK], mixed: false })
    expect(compareDays(m, scope(m, CZ), '2026-12-02', '2026-12-03').now.revenue).toBe(26)
    expect(compareDays(m, scope(m, CZ), '2026-12-01', '2026-12-05', 'date').before.revenue).toBe(30)
    const gap = data({ days: data().days.map((d) => (d.d === '2026-12-02' ? { ...d, lastYearDate: null } : d)) })
    expect(compareDays(gap, scope(gap, CZ), '2026-12-01', '2026-12-05', 'date').before.revenue).toBeNull()
  })

  it('gives no outlook from the first two days', () => {
    const m = data({ days: data().days.map((d) => (d.d === '2026-12-03' ? { ...d, revenue: null } : d)) })
    const r = mtd(m, scope(m, CZ), '2026-12')
    expect(r).toMatchObject({ through: '2026-12-02', dayCount: 2, revenue: 22, outlook: null })
  })

  it('has nothing for a month without a settled day or a market without daily data', () => {
    const m = data()
    expect(mtd(m, scope(m, CZ), '2026-10')).toBeNull()
    expect(mtd(m, scope(m, STORES), '2026-12')).toBeNull()
  })
})

describe('channels', () => {
  it('gives channels shares, efficiency and the change against last year', () => {
    const tree = channelTree(data(), [CZ], ['2026-11'])
    const [sea] = tree!.sections[0].channels
    expect(sea).toMatchObject({ channel: 'Google ads sea', section: 'Placené nonbrand', sessions: 600, share: 0.6, pno: 0.5, costPerSession: 0.05, conversion: 0.01, sessionsChange: 1 })
    expect(sea.revenueChange).toBeCloseTo(0.5)
    // A channel without spend has no PNO or price per visit; a channel new this year has no change.
    expect(tree!.sections[1].channels[0]).toMatchObject({ channel: 'Newsletter', pno: null, costPerSession: null, sessionsChange: null, revenueChange: null })
  })

  it('lays channels out like the daily overview: sections in its order, their channels under them, and the total', () => {
    const row = (channel: string, group: string, sessions: number, market = CZ) => ({ m: '2026-11', market, channel, group, brand: false, sessions, orders: 1, revenue: 10, cost: 0 })
    const tree = channelTree(data({
      channels: [
        row('SMS', 'CRM', 5), row('Other', 'Other', 40), row('Google organic', 'Organic', 30), row('Direct', 'Brand & Direct', 20), row('Facebook', 'Organic', 10),
        row('Heureka', 'Paid', 50), row('Google ads sea', 'Paid', 45), row('Nový srovnávač', 'Paid', 60), row('Podcast', 'Zvláštní', 7), row('Heureka', 'Paid', 50, SK),
      ],
    }), [CZ], ['2026-11'])!
    expect(tree.sections.map((s) => [s.channel, s.channels.map((c) => c.channel)])).toEqual([
      // the overview counts Facebook as paid; a channel it does not know stays in its source's group, after the known ones
      ['Placené nonbrand', ['Google ads sea', 'Heureka', 'Facebook', 'Nový srovnávač']],
      ['Brand + Direct', ['Direct']],
      ['Neplacené nonbrand', ['Google organic', 'Other', 'Podcast']],
      ['CRM (newsletter + SMS)', ['SMS']],
    ])
    expect(tree.sections.map((s) => s.sessions)).toEqual([165, 20, 77, 5])
    expect(tree.total).toMatchObject({ channel: '', sessions: 267, orders: 9, revenue: 90, share: 1 })
    expect(tree.sections[0].share).toBeCloseTo(165 / 267)      // of the visits of this market alone
    expect(channelSection('Brand organic', 'Brand & Direct')).toBe('Brand + Direct')
  })

  it('sums markets, leaves out empty sections and has nothing for markets without channels', () => {
    const tree = channelTree(data(), [CZ, SK], ['2026-11'])!
    expect(tree.sections.map((s) => [s.channel, s.sessions])).toEqual([['Placené nonbrand', 600], ['CRM (newsletter + SMS)', 450]])
    expect(tree.total.sessions).toBe(1050)
    expect(tree.total.sessionsChange).toBeCloseTo(2.5)                                            // against the 300 visits of a year before
    expect(channelTree(data(), [KS], ['2026-11'])).toBeNull()
  })

  it('names the months of a period the breakdown does not cover', () => {
    // The export behind the channels can stop while revenue keeps coming from elsewhere.
    expect(channelGaps(data(), [CZ], ['2026-10', '2026-11'])).toEqual(['2026-10'])
    expect(channelGaps(data(), [CZ, SK], ['2026-11'])).toEqual([])
    expect(channelGaps(data(), [SK], ['2025-11', '2026-11'])).toEqual(['2025-11'])
    expect(channelGaps(data(), [KS], ['2026-11'])).toEqual(['2026-11'])
  })

  it('says which markets of a selection have channels in the period', () => {
    // Small markets get channels from the daily sheet for the running month only.
    expect(channelCoverage(data(), [CZ, SK, KS], ['2026-11'])).toEqual([CZ, SK])
    expect(channelCoverage(data(), [CZ, SK], ['2025-11'])).toEqual([CZ])
    expect(channelCoverage(data(), [KS], ['2026-11'])).toEqual([])
  })

  it('compares nothing with the year before for a month still running', () => {
    const tree = channelTree(data(), [CZ], ['2026-11'], false)!
    expect(tree.sections[0].channels[0]).toMatchObject({ channel: 'Google ads sea', sessions: 600, sessionsChange: null, revenueChange: null })
    expect(tree.total).toMatchObject({ sessions: 1000, sessionsChange: null })
  })

  it('keeps the day the running month counts through only when it is a day', () => {
    expect(normalizeMetrics({ runningThrough: '2026-12-02' }).runningThrough).toBe('2026-12-02')
    expect(normalizeMetrics({ runningThrough: '2026-12' }).runningThrough).toBe('')
    expect(normalizeMetrics({}).runningThrough).toBe('')
  })
})

describe('cost lines', () => {
  it('lists Brand, Performance and the rest with the plan and last year', () => {
    const m = data()
    const s = scope(m, 'eshopy')
    expect(costLines(m, s.markets, s.shared, ['2026-11'], true)).toEqual([
      { tag: 'Brand', line: 'TV', actual: 20, plan: 25, forecast: 0, before: 10 },
      { tag: 'Performance', line: 'Google Ads', actual: 30, plan: 28, forecast: 0, before: 20 },
      { tag: 'Ostatní', line: 'Mzdy', actual: 99, plan: 0, forecast: 0, before: 0 },
    ])
    expect(costLines(m, [CZ], [], ['2026-11'], false)).toEqual([{ tag: 'Performance', line: 'Google Ads', actual: 30, plan: null, forecast: 0, before: 20 }])
  })

  it('carries the marketing plan, which a single market has too', () => {
    const line = { m: '2026-11', market: CZ, tag: 'Performance' as const, line: 'Sklik', plan: null, spend: null }
    const m = data({ costs: [{ ...line, actual: 8, forecast: 10 }] })
    expect(costLines(m, [CZ], [], ['2026-11'], false)).toEqual([{ tag: 'Performance', line: 'Sklik', actual: 8, plan: null, forecast: 10, before: 0 }])
    const ahead = data({ costs: [{ ...line, actual: 0, forecast: 10 }] })                    // planned, nothing spent yet
    expect(costLines(ahead, [CZ], [], ['2026-11'], true).map((l) => [l.line, l.plan, l.forecast])).toEqual([['Sklik', 0, 10]])
  })

  it('counts a month the books have not caught up with by what the ad systems already spent', () => {
    const row = { m: '2026-12', market: CZ, tag: 'Performance' as const, plan: null, forecast: 100 }
    const m = data({ costs: [
      { ...row, line: 'Google Ads', actual: 0, spend: 40 },      // no invoice yet
      { ...row, line: 'Sklik', actual: 25, spend: 9 },           // credit bought ahead: the invoice is the bigger number
      { ...row, tag: 'Brand' as const, line: 'TV', actual: 0, spend: null },
    ] })
    expect(costLines(m, [CZ], [], ['2026-12'], false).map((l) => [l.line, l.actual, l.forecast])).toEqual([['TV', 0, 100], ['Google Ads', 40, 100], ['Sklik', 25, 100]])
    expect(totals(m, [CZ], [], ['2026-12']).performance).toBe(65)
    expect(normalizeMetrics({ costs: [{ m: '2026-12', market: CZ, tag: 'Performance', line: 'Sklik', actual: 1, spend: 2 }] }).costs[0].spend).toBe(2)
    expect(normalizeMetrics({ costs: [{ m: '2026-11', market: CZ, tag: 'Performance', line: 'Sklik', actual: 1 }] }).costs[0].spend).toBeNull()
  })
})

describe('stored data', () => {
  it('reads what is well-formed and drops the rest', () => {
    const m = normalizeMetrics({
      asOf: '2026-12-01', lastMonth: '2026-11', closedThrough: 7,
      months: [{ m: '2026-11', market: CZ, revenue: 5, goods: 'yes' }, { m: 'listopad', market: CZ, revenue: 1 }, { m: '2026-11', revenue: 1 }, null],
      channels: [{ m: '2026-11', market: CZ, channel: 'Direct', sessions: '12' }],
      costs: [{ m: '2026-11', market: '', tag: 'Něco', actual: 3 }],
      days: [{ d: '2026-12-01', market: CZ, revenue: 9 }, { d: '1. 12.', market: CZ, revenue: 9 }],
      sources: [{ name: 'Power BI', what: 'tržby', range: '2025–2026', updated: '2026-12-03' }, { name: 'Plán', updated: 'včera' }, { what: 'bez názvu' }],
      status: { checkedAt: 1000, ok: 'ano', problems: ['Chybí list.', 5, ''] },
    })
    expect(m.closedThrough).toBe('')
    expect(m.months).toEqual([{ m: '2026-11', market: CZ, revenue: 5, orders: null, sessions: null, target: null, goods: false }])
    expect(m.channels).toEqual([{ m: '2026-11', market: CZ, channel: 'Direct', group: 'Other', brand: false, sessions: 0, orders: 0, revenue: 0, cost: 0 }])
    expect(m.costs).toEqual([{ m: '2026-11', market: '', tag: 'Ostatní', line: 'Ostatní', actual: 3, plan: null, forecast: null, spend: null }])
    expect(m.days.map((d) => d.d)).toEqual(['2026-12-01'])
    expect(m.sources).toEqual([{ name: 'Power BI', what: 'tržby', range: '2025–2026', updated: '2026-12-03' }, { name: 'Plán', what: '', range: '', updated: '' }])
    expect(m.status).toEqual({ checkedAt: 1000, ok: false, problems: ['Chybí list.'] })
    expect(normalizeMetrics({ status: { ok: true } }).status).toBeNull()
    expect(normalizeMetrics(undefined)).toEqual(emptyMetrics())
    expect(normalizeMetrics('x')).toEqual(emptyMetrics())
  })
})

describe('automatic refresh', () => {
  const HOUR = 3600 * 1000
  const now = 1000 * HOUR

  it('is quiet while the morning checks keep coming', () => {
    expect(refreshState({ checkedAt: now - 20 * HOUR, ok: true, problems: [] }, now)).toBe('ok')
    expect(refreshState({ checkedAt: now - 47 * HOUR, ok: true, problems: [] }, now)).toBe('ok')
  })

  it('speaks up when a check failed or the checks stopped', () => {
    expect(refreshState({ checkedAt: now - HOUR, ok: false, problems: ['x'] }, now)).toBe('failed')
    expect(refreshState({ checkedAt: now - 49 * HOUR, ok: true, problems: [] }, now)).toBe('overdue')
    expect(refreshState({ checkedAt: now - 90 * 24 * HOUR, ok: false, problems: [] }, now)).toBe('failed')
  })

  it('does not apply to data loaded by hand', () => {
    expect(refreshState(null, now)).toBe('manual')
  })
})

describe('formatting', () => {
  it('shortens money and counts', () => {
    expect(plain(formatShortMoney(24972525))).toBe('24,97 mil. Kč')
    expect(plain(formatShortMoney(258_500_000))).toBe('258,5 mil. Kč')
    expect(plain(formatShortMoney(420930))).toBe('421 tis. Kč')
    expect(plain(formatShortMoney(9500))).toBe('9 500 Kč')
    expect(formatShortMoney(null)).toBe('–')
    expect(plain(formatShortCount(266713))).toBe('266,7 tis.')
    expect(plain(formatShortCount(3_370_000))).toBe('3,37 mil.')
    expect(plain(formatShortCount(8270))).toBe('8 270')
    expect(formatShortCount(null)).toBe('–')
  })

  it('writes changes with a sign', () => {
    expect(plain(formatDelta(0.034))).toBe('+3,4 %')
    expect(plain(formatDelta(0.21))).toBe('+21 %')
    expect(plain(formatDelta(-0.25))).toBe('−25 %')
    expect(plain(formatDelta(0))).toBe('0,0 %')
    expect(formatDelta(null)).toBe('–')
    expect(plain(formatPoints(0.182, 0.161))).toBe('+2,1 p. b.')
    expect(plain(formatPoints(0.0739, 0.0764, 2))).toBe('−0,25 p. b.')
    expect(formatPoints(null, 0.1)).toBe('–')
  })
})

describe('chart axis', () => {
  it('ends on a round value just above the largest one, in at most five steps', () => {
    expect(niceScale(40)).toEqual({ max: 40, step: 10 })
    expect(niceScale(46_400_000)).toEqual({ max: 50_000_000, step: 10_000_000 })
    expect(niceScale(7.64)).toEqual({ max: 8, step: 2 })
    expect(niceScale(0)).toEqual({ max: 1, step: 1 })
    for (const top of [0.03, 1, 9.9, 12, 37, 61, 99, 101, 250, 404_500, 31_550_000]) {
      const { max, step } = niceScale(top)
      expect(max).toBeGreaterThanOrEqual(top)
      expect(max / step).toBeLessThanOrEqual(5 + 1e-9)
      expect(max - step).toBeLessThan(top)
    }
  })
})
