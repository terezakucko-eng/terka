import { daysInMonth, type ISODate, isISODate, iso } from './dates'
import { change } from './finance'
import { DEFAULT_LISTS, splitDomain, uniq } from './model'

// Numbers behind the marketing dashboard. They are copied into Firestore (plan_metrics) from the
// company's reporting sheets; the app only reads and combines them.

export type CostKind = 'Brand' | 'Performance' | 'Ostatní'
export const COST_KINDS: CostKind[] = ['Brand', 'Performance', 'Ostatní']

/** One market (e-shop, stores, B2B) in one month. Revenue is net of VAT. */
export interface MonthRow {
  m: string
  market: string
  revenue: number | null
  orders: number | null
  sessions: number | null
  /** Revenue plan of the month, where one exists. */
  target: number | null
  /** Revenue is "goods only" from the financial plan, a few percent below the Power BI figure. */
  goods: boolean
}

export interface ChannelRow {
  m: string
  market: string
  channel: string
  group: string
  brand: boolean
  sessions: number
  orders: number
  revenue: number
  cost: number
}

/** A cost line of the financial plan. market: 'Růžový Slon CZ', a brand ('Růžový Slon') when not split by country, '' when shared by brands. */
export interface CostRow {
  m: string
  market: string
  tag: CostKind
  line: string
  actual: number
  plan: number | null
  forecast: number | null
  /** Spend in the ad systems so far, for a month the books have not caught up with yet; null where no ad system stands behind the line. */
  spend: number | null
}

/** What a cost row has cost so far: what is booked, or the spend the ad systems already report when that is more. */
export const spent = (c: CostRow): number => Math.max(c.actual, c.spend ?? 0)

export interface DayRow {
  d: ISODate
  market: string
  revenue: number | null
  plan: number | null
  /** Revenue of the same weekday a year earlier (364 days back). */
  lastYear: number | null
  /** Revenue of the same date a year earlier; null in data stored before the robot wrote it. */
  lastYearDate: number | null
  sessions: number | null
  orders: number | null
}

export interface Source {
  name: string
  what: string
  range: string
  /** Day the source file last changed, when the refresh knows it. */
  updated: ISODate | ''
}

/** How the last automatic refresh went. When it fails, the stored data stay as they were. */
export interface RefreshStatus {
  checkedAt: number
  ok: boolean
  /** What went wrong, in sentences for people. */
  problems: string[]
}

export interface Metrics {
  /** Last day the daily numbers cover. A day is counted once it is two days old: until then its invoices are still coming in. */
  asOf: ISODate | ''
  /** Last month closed in the books; later months are preliminary. */
  closedThrough: string
  /** Last complete month with data. */
  lastMonth: string
  /** Day the channels and the ad spend of the month that is still running count through; '' when the daily sheet has none yet. */
  runningThrough: ISODate | ''
  months: MonthRow[]
  channels: ChannelRow[]
  costs: CostRow[]
  days: DayRow[]
  sources: Source[]
  /** When the data last changed. */
  updatedAt: number | null
  /** null: the data were loaded by hand, nothing refreshes them. */
  status: RefreshStatus | null
}

export const emptyMetrics = (): Metrics => ({ asOf: '', closedThrough: '', lastMonth: '', runningThrough: '', months: [], channels: [], costs: [], days: [], sources: [], updatedAt: null, status: null })

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const rows = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null) : [])
const isMonth = (v: string) => /^\d{4}-\d{2}$/.test(v)
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

function normalizeStatus(raw: unknown): RefreshStatus | null {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const checkedAt = num(r.checkedAt)
  if (checkedAt === null) return null
  return { checkedAt, ok: r.ok === true, problems: Array.isArray(r.problems) ? r.problems.filter((p): p is string => typeof p === 'string' && p !== '') : [] }
}

/** Tolerant parse: whatever is stored, the dashboard gets well-formed rows or none. */
export function normalizeMetrics(raw: unknown): Metrics {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  return {
    asOf: str(r.asOf),
    closedThrough: str(r.closedThrough),
    lastMonth: str(r.lastMonth),
    runningThrough: isDay(str(r.runningThrough)) ? str(r.runningThrough) : '',
    months: rows(r.months).filter((x) => isMonth(str(x.m)) && str(x.market)).map((x) => ({
      m: str(x.m), market: str(x.market), revenue: num(x.revenue), orders: num(x.orders), sessions: num(x.sessions), target: num(x.target), goods: x.goods === true,
    })),
    channels: rows(r.channels).filter((x) => isMonth(str(x.m)) && str(x.channel)).map((x) => ({
      m: str(x.m), market: str(x.market), channel: str(x.channel), group: str(x.group) || 'Other', brand: x.brand === true,
      sessions: num(x.sessions) ?? 0, orders: num(x.orders) ?? 0, revenue: num(x.revenue) ?? 0, cost: num(x.cost) ?? 0,
    })),
    costs: rows(r.costs).filter((x) => isMonth(str(x.m))).map((x) => ({
      m: str(x.m), market: str(x.market), tag: COST_KINDS.includes(x.tag as CostKind) ? (x.tag as CostKind) : 'Ostatní', line: str(x.line) || 'Ostatní',
      actual: num(x.actual) ?? 0, plan: num(x.plan), forecast: num(x.forecast), spend: num(x.spend),
    })),
    days: rows(r.days).filter((x) => isDay(str(x.d))).map((x) => ({
      d: str(x.d), market: str(x.market), revenue: num(x.revenue), plan: num(x.plan), lastYear: num(x.lastYear), lastYearDate: num(x.lastYearDate),
      sessions: num(x.sessions), orders: num(x.orders),
    })),
    sources: rows(r.sources).map((x) => ({ name: str(x.name), what: str(x.what), range: str(x.range), updated: isDay(str(x.updated)) ? str(x.updated) : '' })).filter((x) => x.name),
    updatedAt: num(r.updatedAt),
    status: normalizeStatus(r.status),
  }
}

// ---------- automatic refresh ----------

/** The refresh runs every morning; this long without a check means it has stopped. */
const REFRESH_OVERDUE_MS = 2 * 24 * 3600 * 1000

export type RefreshState = 'manual' | 'ok' | 'failed' | 'overdue'

export function refreshState(status: RefreshStatus | null, now: number): RefreshState {
  if (!status) return 'manual'
  if (!status.ok) return 'failed'
  return now - status.checkedAt > REFRESH_OVERDUE_MS ? 'overdue' : 'ok'
}

// ---------- period ----------

export type Span = 'month' | 'ytd'

export const monthKey = (year: number, month0: number): string => `${year}-${String(month0 + 1).padStart(2, '0')}`
export const yearOfMonth = (m: string): number => Number(m.slice(0, 4))
export const month0Of = (m: string): number => Number(m.slice(5, 7)) - 1
export const yearBefore = (m: string): string => `${yearOfMonth(m) - 1}${m.slice(4)}`
export const shiftMonth = (m: string, by: number): string => {
  const n = yearOfMonth(m) * 12 + month0Of(m) + by
  return monthKey(Math.floor(n / 12), ((n % 12) + 12) % 12)
}

/** Months of the period: the month itself, or January up to it. */
export const monthsOf = (m: string, span: Span): string[] =>
  span === 'month' ? [m] : Array.from({ length: month0Of(m) + 1 }, (_, i) => monthKey(yearOfMonth(m), i))

// ---------- scope: which markets the numbers are for ----------

export interface Scope {
  id: string
  label: string
  markets: string[]
  /** Cost rows not split by country that belong to the scope: brand names, '' for costs shared by brands. */
  shared: string[]
  /** Covers the whole company or all e-shops, so the cost plan (kept per account, not per market) applies. */
  whole: boolean
}

const isEshop = (market: string) => splitDomain(market).country !== ''

export function marketsOf(metrics: Metrics): string[] {
  const known = DEFAULT_LISTS.domains
  const rank = (mk: string) => (known.includes(mk) ? known.indexOf(mk) : isEshop(mk) ? known.length : known.length + 1)
  return uniq(metrics.months.map((r) => r.market)).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'cs'))
}

export function scopesOf(metrics: Metrics): Scope[] {
  const markets = marketsOf(metrics)
  const eshops = markets.filter(isEshop)
  const brands = uniq(eshops.map((mk) => splitDomain(mk).brand))
  const out: Scope[] = [{ id: 'eshopy', label: 'Všechny e-shopy', markets: eshops, shared: [...brands, ''], whole: true }]
  if (markets.length > eshops.length) out.push({ id: 'firma', label: 'Celá firma (e-shopy, prodejny, B2B)', markets, shared: [...brands, ''], whole: true })
  for (const brand of brands) {
    const own = eshops.filter((mk) => splitDomain(mk).brand === brand)
    if (own.length > 1) out.push({ id: brand, label: `${brand} – všechny země`, markets: own, shared: [brand], whole: false })
    for (const mk of own) out.push({ id: mk, label: mk, markets: [mk], shared: [], whole: false })
  }
  for (const mk of markets.filter((x) => !isEshop(x))) out.push({ id: mk, label: mk, markets: [mk], shared: [], whole: false })
  return out
}

// ---------- totals of a period ----------

export interface Totals {
  revenue: number | null
  orders: number | null
  sessions: number | null
  /** Revenue plan and the revenue of exactly those markets that have one, so the two compare like for like. */
  target: number | null
  targetRevenue: number | null
  brand: number | null
  performance: number | null
  other: number | null
  /** Advertising spend: Brand + Performance. */
  ads: number | null
  adsPlan: number | null
  pno: number | null
  costPerSession: number | null
  conversion: number | null
  aov: number | null
}

const sum = (values: (number | null)[]): number | null => {
  const known = values.filter((v): v is number => v !== null)
  return known.length ? known.reduce((a, b) => a + b, 0) : null
}
const ratio = (a: number | null, b: number | null): number | null => (a !== null && b !== null && b > 0 ? a / b : null)

type Index = Map<string, MonthRow>
const indexes = new WeakMap<Metrics, Index>()
function monthIndex(metrics: Metrics): Index {
  let idx = indexes.get(metrics)
  if (!idx) {
    idx = new Map(metrics.months.map((r) => [`${r.m}|${r.market}`, r]))
    indexes.set(metrics, idx)
  }
  return idx
}

/**
 * Markets of the scope that have revenue for every month of the period, and those that do not yet.
 * Totals and the year before are counted over the first group only, so a market whose data arrive
 * later does not look like a drop.
 */
export function coverage(metrics: Metrics, scope: Scope, months: string[]): { markets: string[]; missing: string[] } {
  const idx = monthIndex(metrics)
  const has = (mk: string) => months.every((m) => (idx.get(`${m}|${mk}`)?.revenue ?? null) !== null)
  return { markets: scope.markets.filter(has), missing: scope.markets.filter((mk) => !has(mk)) }
}

export function totals(metrics: Metrics, markets: string[], shared: string[], months: string[], withPlan = false): Totals {
  const idx = monthIndex(metrics)
  const cells = months.flatMap((m) => markets.map((mk) => idx.get(`${m}|${mk}`))).filter((r): r is MonthRow => r !== undefined)
  const revenue = sum(cells.map((r) => r.revenue))
  const orders = sum(cells.map((r) => r.orders))
  const withSessions = cells.filter((r) => r.sessions !== null && r.sessions > 0)
  const sessions = sum(withSessions.map((r) => r.sessions))
  const planned = cells.filter((r) => r.target !== null && r.revenue !== null)
  const monthSet = new Set(months)
  const places = new Set([...markets, ...shared])
  const costs = metrics.costs.filter((c) => monthSet.has(c.m) && places.has(c.market))
  const of = (tag: CostKind) => (costs.length ? costs.filter((c) => c.tag === tag).reduce((a, c) => a + spent(c), 0) : null)
  const brand = of('Brand')
  const performance = of('Performance')
  const ads = brand === null || performance === null ? null : brand + performance
  const planRows = costs.filter((c) => c.tag !== 'Ostatní' && c.plan !== null)
  return {
    revenue, orders, sessions,
    target: sum(planned.map((r) => r.target)),
    targetRevenue: sum(planned.map((r) => r.revenue)),
    brand, performance, other: of('Ostatní'), ads,
    adsPlan: withPlan && planRows.length ? planRows.reduce((a, c) => a + (c.plan ?? 0), 0) : null,
    pno: ratio(ads, revenue),
    costPerSession: ratio(performance, sessions),
    conversion: ratio(sum(withSessions.map((r) => r.orders)), sessions),
    aov: ratio(revenue, orders),
  }
}

export interface Comparison {
  now: Totals
  before: Totals
  missing: string[]
  markets: string[]
  /** Some market has Power BI revenue in one of the two periods and goods-only revenue in the other, so the change is slightly off. */
  mixed: boolean
}

/** The period and the same period a year earlier, over the same markets. */
export function compare(metrics: Metrics, scope: Scope, months: string[]): Comparison {
  const { markets, missing } = coverage(metrics, scope, months)
  const idx = monthIndex(metrics)
  const goods = (mk: string, ms: string[]) => ms.some((m) => idx.get(`${m}|${mk}`)?.goods === true)
  const before = months.map(yearBefore)
  return {
    now: totals(metrics, markets, scope.shared, months, scope.whole),
    before: totals(metrics, markets, scope.shared, before),
    missing, markets,
    mixed: markets.some((mk) => goods(mk, months) !== goods(mk, before) && before.some((m) => idx.has(`${m}|${mk}`))),
  }
}

// ---------- trend: a year month by month ----------

export type MetricKey = 'revenue' | 'orders' | 'sessions' | 'ads' | 'pno' | 'costPerSession' | 'conversion' | 'aov'

export const METRICS: Record<MetricKey, { label: string; kind: 'money' | 'count' | 'percent'; digits?: number }> = {
  revenue: { label: 'Tržby', kind: 'money' },
  orders: { label: 'Objednávky', kind: 'count' },
  sessions: { label: 'Návštěvy', kind: 'count' },
  ads: { label: 'Náklady na reklamu', kind: 'money' },
  pno: { label: 'PNO', kind: 'percent', digits: 1 },
  costPerSession: { label: 'Cena za návštěvu', kind: 'money', digits: 2 },
  conversion: { label: 'Konverze', kind: 'percent', digits: 2 },
  aov: { label: 'Průměrná objednávka', kind: 'money' },
}

/** Twelve values of the year and of the year before; months without data are null. */
export function yearSeries(metrics: Metrics, scope: Scope, year: number, key: MetricKey): { now: (number | null)[]; before: (number | null)[] } {
  const now: (number | null)[] = []
  const before: (number | null)[] = []
  for (let i = 0; i < 12; i++) {
    const m = monthKey(year, i)
    const done = metrics.lastMonth !== '' && m <= metrics.lastMonth
    // After the last complete month there is nothing to align with: last year's line simply runs on over the whole scope.
    const markets = done ? coverage(metrics, scope, [m]).markets : scope.markets
    now.push(done && markets.length ? totals(metrics, markets, scope.shared, [m])[key] : null)
    before.push(markets.length ? totals(metrics, markets, scope.shared, [yearBefore(m)])[key] : null)
  }
  return { now, before }
}

// ---------- month to date, day by day ----------

/** What a day is compared with a year earlier: the same weekday (364 days back) or the same date. */
export type YearAlign = 'weekday' | 'date'

export interface DayPoint {
  d: ISODate
  revenue: number | null
  plan: number | null
  lastYear: number | null
  orders: number | null
  sessions: number | null
  /** Running totals; revenue, orders and visits stop at the last day with data, plan and last year run to the last day. */
  cumRevenue: number | null
  cumPlan: number | null
  cumLastYear: number | null
  cumOrders: number | null
  cumSessions: number | null
}

/** A run of days: a month, or any days picked by date. */
export interface Mtd {
  from: ISODate
  to: ISODate
  /** Last day with revenue. */
  through: ISODate
  dayCount: number
  points: DayPoint[]
  revenue: number
  planToDate: number | null
  lastYearToDate: number | null
  /** Plan of all the days of the run, also those still ahead. */
  monthPlan: number | null
  /** Last year's days over the whole run, aligned the way the points are. */
  lastYearMonth: number | null
  /** Month plan scaled by how the month runs against the plan so far; only when the run is a month. */
  outlook: number | null
  sessions: { value: number; through: ISODate } | null
  orders: { value: number; through: ISODate } | null
  /** Markets of the scope the daily numbers do not cover. */
  missing: string[]
}

export const dailyMonths = (metrics: Metrics): string[] => uniq(metrics.days.filter((d) => d.revenue !== null).map((d) => d.d.slice(0, 7))).sort()

/** First and last day the daily numbers have rows for, and the last day that already counts; of all markets, or of those given. */
export function dailySpan(metrics: Metrics, markets?: string[]): { from: ISODate; to: ISODate; through: ISODate } | null {
  let from = ''
  let to = ''
  let through = ''
  for (const d of metrics.days) {
    if (markets && !markets.includes(d.market)) continue
    if (!from || d.d < from) from = d.d
    if (d.d > to) to = d.d
    if (d.revenue !== null && d.d > through) through = d.d
  }
  return through ? { from, to, through } : null
}

/** Last day of a month. */
export const monthEnd = (m: string): ISODate => iso(yearOfMonth(m), month0Of(m), daysInMonth(yearOfMonth(m), month0Of(m)))

/**
 * Days picked by date, kept inside what the daily numbers already count. Without a valid pick:
 * the days of `month`, or of the newest month when the daily numbers do not reach `month`.
 */
export function pickDays(from: string, to: string, daily: { from: ISODate; through: ISODate }, month: string): { from: ISODate; to: ISODate } {
  const seed = month && `${month}-01` <= daily.through && monthEnd(month) >= daily.from ? month : daily.through.slice(0, 7)
  const inside = (d: ISODate) => (d < daily.from ? daily.from : d > daily.through ? daily.through : d)
  const start = inside(isISODate(from) ? from : `${seed}-01`)
  const end = inside(isISODate(to) ? to : monthEnd(seed))
  return { from: start, to: end < start ? start : end }
}

/** The days from `from` to `to`, one point each. */
export function dayRun(metrics: Metrics, scope: Scope, from: ISODate, to: ISODate, align: YearAlign = 'weekday'): Mtd | null {
  const all = metrics.days.filter((d) => d.d >= from && d.d <= to)
  const covered = new Set(all.map((d) => d.market))
  const markets = new Set(scope.markets.filter((mk) => covered.has(mk)))
  const days = all.filter((d) => markets.has(d.market))
  const through = days.filter((d) => d.revenue !== null).map((d) => d.d).sort().at(-1)
  if (!through) return null
  const byDay = new Map<ISODate, DayRow[]>()
  for (const d of days) byDay.set(d.d, [...(byDay.get(d.d) ?? []), d])
  const add = (total: number | null, value: number | null) => (total === null || value === null ? null : total + value)
  let cumRevenue = 0
  let cumPlan: number | null = 0
  let cumLastYear: number | null = 0
  let cumOrders: number | null = 0
  let cumSessions: number | null = 0
  const points: DayPoint[] = []
  let planToDate: number | null = null
  let lastYearToDate: number | null = null
  for (const d of [...byDay.keys()].sort()) {
    const list = byDay.get(d) ?? []
    const counts = d <= through
    const revenue = counts ? sum(list.map((x) => x.revenue)) : null
    const plan = sum(list.map((x) => x.plan))
    const lastYear = sum(list.map((x) => (align === 'date' ? x.lastYearDate : x.lastYear)))
    const orders = counts ? sum(list.map((x) => x.orders)) : null
    const sessions = counts ? sum(list.map((x) => x.sessions)) : null
    cumRevenue += revenue ?? 0
    cumPlan = add(cumPlan, plan)
    cumLastYear = add(cumLastYear, lastYear)
    cumOrders = add(cumOrders, orders)
    cumSessions = add(cumSessions, sessions)
    points.push({
      d, revenue, plan, lastYear, orders, sessions, cumPlan, cumLastYear,
      cumRevenue: counts ? cumRevenue : null, cumOrders: counts ? cumOrders : null, cumSessions: counts ? cumSessions : null,
    })
    if (d === through) {
      planToDate = cumPlan
      lastYearToDate = cumLastYear
    }
  }
  const measure = (key: 'sessions' | 'orders') => {
    const known = days.filter((d) => d[key] !== null && d.d <= through)
    if (!known.length) return null
    return { value: known.reduce((a, d) => a + (d[key] ?? 0), 0), through: known.map((d) => d.d).sort().at(-1) ?? through }
  }
  return {
    from, to, through, points,
    dayCount: points.filter((p) => p.d <= through).length,
    revenue: cumRevenueAt(points, through),
    planToDate, lastYearToDate,
    monthPlan: points.at(-1)?.cumPlan ?? null,
    lastYearMonth: points.at(-1)?.cumLastYear ?? null,
    outlook: null,
    sessions: measure('sessions'), orders: measure('orders'),
    missing: scope.markets.filter((mk) => !covered.has(mk)),
  }
}

/** A whole month day by day, with the outlook for its end. */
export function mtd(metrics: Metrics, scope: Scope, month: string, align: YearAlign = 'weekday'): Mtd | null {
  const run = dayRun(metrics, scope, `${month}-01`, `${month}-31`, align)
  if (!run) return null
  // Two days say little about a month; the outlook starts with the third.
  const { dayCount, monthPlan, planToDate, revenue } = run
  return { ...run, outlook: dayCount >= 3 && monthPlan !== null && planToDate !== null && planToDate > 0 ? (monthPlan * revenue) / planToDate : null }
}

/** Metrics the daily numbers can show. Only revenue has a plan and last year's days. */
export const DAILY_METRICS: MetricKey[] = ['revenue', 'orders', 'sessions', 'conversion', 'aov']

/** One value per day of the run: of the day itself, or running from the first day. */
export function daySeries(run: Mtd, key: MetricKey, running: boolean): (number | null)[] {
  return run.points.map((p) => {
    const revenue = running ? p.cumRevenue : p.revenue
    const orders = running ? p.cumOrders : p.orders
    const sessions = running ? p.cumSessions : p.sessions
    if (key === 'revenue') return revenue
    if (key === 'orders') return orders
    if (key === 'sessions') return sessions
    if (key === 'conversion') return ratio(orders, sessions)
    return key === 'aov' ? ratio(revenue, orders) : null
  })
}

/**
 * The main numbers of a run of days, shaped like those of whole months. They come from the daily
 * rows, which know no costs, and of the year before only the revenue.
 */
export function compareDays(metrics: Metrics, scope: Scope, from: ISODate, to: ISODate, align: YearAlign = 'weekday'): Comparison {
  const settled = metrics.days.filter((d) => d.d >= from && d.d <= to && d.revenue !== null)
  const covered = new Set(settled.map((d) => d.market))
  const markets = scope.markets.filter((mk) => covered.has(mk))
  const rows = settled.filter((d) => markets.includes(d.market))
  const withSessions = rows.filter((d) => d.sessions !== null && d.sessions > 0)
  const planned = rows.filter((d) => d.plan !== null)
  const revenue = sum(rows.map((d) => d.revenue))
  const orders = sum(rows.map((d) => d.orders))
  const sessions = sum(withSessions.map((d) => d.sessions))
  const before = rows.map((d) => (align === 'date' ? d.lastYearDate : d.lastYear))
  const none: Totals = {
    revenue: null, orders: null, sessions: null, target: null, targetRevenue: null, brand: null, performance: null, other: null,
    ads: null, adsPlan: null, pno: null, costPerSession: null, conversion: null, aov: null,
  }
  return {
    now: {
      ...none, revenue, orders, sessions,
      target: sum(planned.map((d) => d.plan)), targetRevenue: sum(planned.map((d) => d.revenue)),
      conversion: ratio(sum(withSessions.map((d) => d.orders)), sessions), aov: ratio(revenue, orders),
    },
    // A day without last year's number would make the year before look smaller than it was.
    before: { ...none, revenue: before.every((v) => v !== null) ? sum(before) : null },
    missing: scope.markets.filter((mk) => !covered.has(mk)), markets, mixed: false,
  }
}

const cumRevenueAt = (points: DayPoint[], day: ISODate): number => points.find((p) => p.d === day)?.cumRevenue ?? 0

// ---------- channels ----------

/**
 * The channel tree of the daily market overview: its four sections, and under each its channels in its order.
 * The sources name three channels differently: Brand organic is Google and Seznam organic brand together,
 * Google organic and Seznam organic are the nonbrand ones.
 */
export const CHANNEL_SECTIONS = ['Placené nonbrand', 'Brand + Direct', 'Neplacené nonbrand', 'CRM (newsletter + SMS)']
const SECTION_CHANNELS = [
  ['Google ads sea', 'Google ads pmax', 'Google ads pla', 'Google ads other', 'Heureka', 'Zbozi', 'Seznam sklik sea', 'Seznam sklik display', 'Seznam sklik other', 'Srovname',
    'Facebook', 'Affil', 'Ostatní performance'],
  ['Google ads brand', 'Seznam sklik brand', 'Brand organic', 'Direct'],
  ['Google organic', 'Seznam organic', 'Referral', 'Organic other', 'Other', 'Arukereso'],
  ['Newsletter', 'SMS'],
]
const PLACE = new Map(SECTION_CHANNELS.flatMap((channels, section) => channels.map((channel, at) => [channel, { section, at }] as const)))
// A channel the tree does not name goes by the group its source gave it; what is left counts as unpaid, the way the overview files "Other".
const SECTION_OF_GROUP: Record<string, number> = { Paid: 0, 'Brand & Direct': 1, CRM: 3 }

export const channelSection = (channel: string, group: string): string => CHANNEL_SECTIONS[PLACE.get(channel)?.section ?? SECTION_OF_GROUP[group] ?? 2]
/** Where a channel stands within its section in the overview; channels the tree does not name go last. */
export const channelRank = (channel: string): number => PLACE.get(channel)?.at ?? SECTION_CHANNELS.flat().length

export interface ChannelStat {
  /** The channel; on a section's row its section, on the total ''. */
  channel: string
  section: string
  sessions: number
  orders: number
  revenue: number
  cost: number
  /** Share of the sessions of all channels. */
  share: number | null
  pno: number | null
  costPerSession: number | null
  conversion: number | null
  sessionsChange: number | null
  revenueChange: number | null
}

export interface ChannelTree {
  total: ChannelStat
  /** In the order of the overview, without the sections that have no channel in the period. */
  sections: (ChannelStat & { channels: ChannelStat[] })[]
}

/** Markets with a channel breakdown (the sources have it for some markets only). */
export const channelMarkets = (metrics: Metrics): string[] => uniq(metrics.channels.map((c) => c.market))

/** Months of the period without any channel row for these markets: the export behind the breakdown can lag behind the revenue. */
export function channelGaps(metrics: Metrics, markets: string[], months: string[]): string[] {
  const marketSet = new Set(markets)
  const have = new Set(metrics.channels.filter((c) => marketSet.has(c.market)).map((c) => c.m))
  return months.filter((m) => !have.has(m))
}

type Sums = { sessions: number; orders: number; revenue: number; cost: number; section: string }

function sumChannels(rowsIn: ChannelRow[], key: (c: ChannelRow) => string): Map<string, Sums> {
  const out = new Map<string, Sums>()
  for (const c of rowsIn) {
    const k = key(c)
    const s = out.get(k) ?? { sessions: 0, orders: 0, revenue: 0, cost: 0, section: channelSection(c.channel, c.group) }
    s.sessions += c.sessions
    s.orders += c.orders
    s.revenue += c.revenue
    s.cost += c.cost
    out.set(k, s)
  }
  return out
}

function stats(now: Map<string, Sums>, before: Map<string, Sums>): ChannelStat[] {
  const all = [...now.values()].reduce((a, s) => a + s.sessions, 0)
  return [...now].map(([channel, s]) => {
    const b = before.get(channel)
    return {
      channel, section: s.section, sessions: s.sessions, orders: s.orders, revenue: s.revenue, cost: s.cost,
      share: all > 0 ? s.sessions / all : null,
      pno: s.cost > 0 ? ratio(s.cost, s.revenue) : null,
      costPerSession: s.cost > 0 ? ratio(s.cost, s.sessions) : null,
      conversion: ratio(s.orders, s.sessions),
      sessionsChange: change(s.sessions, b?.sessions ?? null),
      revenueChange: change(s.revenue, b?.revenue ?? null),
    }
  })
}

/** Of these markets, the ones with a channel row in the period. */
export function channelCoverage(metrics: Metrics, markets: string[], months: string[]): string[] {
  const set = new Set(months)
  const have = new Set(metrics.channels.filter((c) => set.has(c.m)).map((c) => c.market))
  return markets.filter((mk) => have.has(mk))
}

/**
 * Channels of the period the way the daily overview lays them out: the sections, under each its channels, and the total,
 * all with the change against the year before. Null when the markets have no channel row in the period.
 * `whole` false: the period is a month still running, which has nothing fair to compare with a year back.
 */
export function channelTree(metrics: Metrics, markets: string[], months: string[], whole = true): ChannelTree | null {
  const marketSet = new Set(markets)
  const pick = (ms: string[]) => {
    const set = new Set(ms)
    return metrics.channels.filter((c) => set.has(c.m) && marketSet.has(c.market))
  }
  const now = pick(months)
  if (now.length === 0) return null
  const before = whole ? pick(months.map(yearBefore)) : []
  const by = (key: (c: ChannelRow) => string) => stats(sumChannels(now, key), sumChannels(before, key))
  // channels the tree names keep its order, the rest follow by visits
  const place = (c: ChannelStat) => PLACE.get(c.channel)?.at ?? Number.MAX_SAFE_INTEGER
  const channels = by((c) => c.channel).sort((a, b) => place(a) - place(b) || b.sessions - a.sessions)
  const sections = by((c) => channelSection(c.channel, c.group))
  return {
    total: { ...by(() => '')[0], section: '' },
    sections: CHANNEL_SECTIONS.flatMap((name) => {
      const section = sections.find((s) => s.channel === name)
      return section ? [{ ...section, channels: channels.filter((c) => c.section === name) }] : []
    }),
  }
}

// ---------- costs by line ----------

export interface CostLine {
  tag: CostKind
  line: string
  actual: number
  /** Finance plan; kept per account, so only whole selections have it. */
  plan: number | null
  /** Marketing's own plan from the same sheet, kept row by row. */
  forecast: number
  before: number
}

export function costLines(metrics: Metrics, markets: string[], shared: string[], months: string[], withPlan: boolean): CostLine[] {
  const places = new Set([...markets, ...shared])
  const nowSet = new Set(months)
  const beforeSet = new Set(months.map(yearBefore))
  const out = new Map<string, CostLine>()
  for (const c of metrics.costs) {
    if (!places.has(c.market)) continue
    const isNow = nowSet.has(c.m)
    if (!isNow && !beforeSet.has(c.m)) continue
    const k = `${c.tag}|${c.line}`
    const line = out.get(k) ?? { tag: c.tag, line: c.line, actual: 0, plan: withPlan ? 0 : null, forecast: 0, before: 0 }
    if (isNow) {
      line.actual += spent(c)
      line.forecast += c.forecast ?? 0
      if (line.plan !== null) line.plan += c.plan ?? 0
    } else line.before += c.actual
    out.set(k, line)
  }
  return [...out.values()].filter((l) => l.actual !== 0 || l.before !== 0 || (l.plan ?? 0) !== 0 || l.forecast !== 0)
    .sort((a, b) => COST_KINDS.indexOf(a.tag) - COST_KINDS.indexOf(b.tag) || b.actual - a.actual)
}

// ---------- formatting ----------

const NBSP = ' '
const fixed = (n: number, digits: number) => n.toLocaleString('cs-CZ', { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace(/\s/g, NBSP)

/** 24 972 525 → '24,97 mil. Kč', 420 930 → '421 tis. Kč' */
export function formatShortMoney(n: number | null): string {
  if (n === null) return '–'
  const abs = Math.abs(n)
  if (abs >= 1e6) return `${fixed(n / 1e6, abs >= 1e8 ? 1 : 2)}${NBSP}mil.${NBSP}Kč`
  if (abs >= 1e4) return `${fixed(n / 1e3, 0)}${NBSP}tis.${NBSP}Kč`
  return `${fixed(n, 0)}${NBSP}Kč`
}

/** 266 713 → '266,7 tis.' */
export function formatShortCount(n: number | null): string {
  if (n === null) return '–'
  const abs = Math.abs(n)
  if (abs >= 1e6) return `${fixed(n / 1e6, 2)}${NBSP}mil.`
  if (abs >= 1e4) return `${fixed(n / 1e3, 1)}${NBSP}tis.`
  return fixed(n, 0)
}

/** Change against the year before: one decimal under ten percent, whole percent above. 0.034 → '+3,4 %' */
export function formatDelta(share: number | null): string {
  if (share === null) return '–'
  const pct = share * 100
  const text = fixed(Math.abs(pct), Math.abs(pct) < 10 ? 1 : 0)
  return `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${text}${NBSP}%`
}

/** Difference of two shares in percentage points: 0.182 vs 0.161 → '+2,1 p. b.' */
export function formatPoints(now: number | null, before: number | null, digits = 1): string {
  if (now === null || before === null) return '–'
  const diff = (now - before) * 100
  const text = fixed(Math.abs(diff), digits)
  return `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${text}${NBSP}p.${NBSP}b.`
}
