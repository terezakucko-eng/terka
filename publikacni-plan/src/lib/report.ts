import { type ISODate, MONTHS, overlaps } from './dates'
import {
  type AutoField, autoFields, type AutoResults, change, type CostTotals, costTotals, emptyFinance, type Finance, formatPercent, isCampaign, isEmptyFinance, kpis, lastYearOf, withAuto,
} from './finance'
import {
  type Comparison, type CostLine, coverage, dailySpan, formatDelta, formatPoints, formatShortMoney, type Metrics, month0Of, monthEnd, type Scope, shiftMonth, totals, type Totals,
  yearBefore, yearOfMonth,
} from './metrics'
import { type Akce, type Person, type Publikace, type Template } from './model'

// The monthly marketing report: what it picks out of the dashboard's numbers, and the sentences it writes from them.
// Everything here is pure; the totals themselves come from the selectors of ./metrics.

export const monthLabel = (m: string): string => `${MONTHS[month0Of(m)]} ${yearOfMonth(m)}`

// ---------- period ----------

export interface ReportPeriod {
  /** The month the report is about. */
  month: string
  /** First and newest month that can be picked; the newest may be the month still running. */
  first: string
  newest: string
  /** Set when the month is still running: its numbers come from the daily rows, counted through this day. */
  through: ISODate | ''
}

/** The month to report on: the wanted one when the data reach it, otherwise the last complete month. */
export function reportPeriod(metrics: Metrics, scope: Scope, wanted: string): ReportPeriod {
  const last = metrics.lastMonth
  const first = metrics.months.reduce((a, r) => (r.m < a ? r.m : a), last)
  const daily = dailySpan(metrics, scope.markets)
  const running = daily && daily.through.slice(0, 7) > last ? daily.through.slice(0, 7) : ''
  const newest = running || last
  const month = wanted && wanted >= first && wanted <= newest ? wanted : last
  return { month, first, newest, through: month === running && daily ? daily.through : '' }
}

/** The month and the twelve before it, oldest first: the same month a year earlier opens the row. */
export const trendMonths = (month: string, count = 13): string[] => Array.from({ length: count }, (_, i) => shiftMonth(month, i - count + 1))

/** Totals month by month, each over the markets that have data for it, the way the dashboard counts a single month; null where there is none yet. */
export function monthTotals(metrics: Metrics, scope: Scope, months: string[]): (Totals | null)[] {
  return months.map((m) => {
    if (!metrics.lastMonth || m > metrics.lastMonth) return null
    const { markets } = coverage(metrics, scope, [m])
    return markets.length ? totals(metrics, markets, scope.shared, [m]) : null
  })
}

// ---------- plans ----------

export interface PlanPair {
  actual: number
  plan: number
}

/** Revenue against its plan, over the markets that have one. */
export const revenuePlan = (t: Totals): PlanPair | null =>
  t.target !== null && t.target > 0 && t.targetRevenue !== null ? { actual: t.targetRevenue, plan: t.target } : null

/** Markets without a revenue plan in some month of the period. */
export function marketsWithoutPlan(metrics: Metrics, markets: string[], months: string[]): string[] {
  const planned = new Set(metrics.months.filter((r) => r.target !== null).map((r) => `${r.m}|${r.market}`))
  return markets.filter((mk) => !months.every((m) => planned.has(`${m}|${mk}`)))
}

/**
 * Markets that report visits in the period but did not a year earlier. Their visits are in this year's total only,
 * so the change of visits and conversion against last year comes out larger than it was.
 */
export function newlyMeasured(metrics: Metrics, markets: string[], months: string[]): string[] {
  const measured = new Set(metrics.months.filter((r) => r.sessions !== null && r.sessions > 0).map((r) => `${r.m}|${r.market}`))
  return markets.filter((mk) => months.some((m) => measured.has(`${m}|${mk}`)) && !months.some((m) => measured.has(`${yearBefore(m)}|${mk}`)))
}

export interface CostPlan {
  /** The plan the costs are held against: the finance plan where the selection has one, otherwise marketing's own. null: there is neither. */
  source: 'fp' | 'mkt' | null
  brand: { actual: number; plan: number | null }
  performance: { actual: number; plan: number | null }
  total: { actual: number; plan: number | null }
}

/** Advertising costs (Brand + Performance) of cost lines against one of the two plans. */
export function costPlan(lines: CostLine[]): CostPlan {
  const ads = lines.filter((l) => l.tag !== 'Ostatní')
  const source = ads.some((l) => (l.plan ?? 0) > 0) ? 'fp' : ads.some((l) => l.forecast > 0) ? 'mkt' : null
  const side = (of: CostLine[]) => {
    const plan = of.reduce((a, l) => a + (source === 'fp' ? l.plan ?? 0 : l.forecast), 0)
    return { actual: of.reduce((a, l) => a + l.actual, 0), plan: source !== null && plan > 0 ? plan : null }
  }
  return { source, brand: side(ads.filter((l) => l.tag === 'Brand')), performance: side(ads.filter((l) => l.tag === 'Performance')), total: side(ads) }
}

/**
 * PNO the two plans add up to: planned costs over planned revenue. Only when they cover the same thing,
 * that is when every market the revenue is counted for has a plan.
 */
export function plannedPno(costs: number | null, revenue: PlanPair | null, withoutPlan: string[]): number | null {
  return costs !== null && revenue !== null && withoutPlan.length === 0 ? costs / revenue.plan : null
}

// ---------- words for a comparison ----------

export interface Variance {
  direction: 'up' | 'down' | 'flat'
  /** The difference as a share (0.032), or in the case of two shares their difference. */
  diff: number
  text: string
}

// Under this the two numbers read as the same.
const FLAT = 0.0005
const unsigned = (text: string): string => text.replace(/^[+−-]/, '')
// A share without its sign; rounded first, so that 45 against 50 reads '10 %' and not '10,0 %'.
const shareText = (diff: number): string => unsigned(formatDelta(Math.round(diff * 1e6) / 1e6))
const direction = (diff: number): Variance['direction'] => (Math.abs(diff) < FLAT ? 'flat' : diff > 0 ? 'up' : 'down')

/** '3,2 % nad plánem' */
export function planWords(actual: number | null, plan: number | null): Variance | null {
  if (actual === null || plan === null || plan <= 0) return null
  const diff = actual / plan - 1
  const dir = direction(diff)
  return { direction: dir, diff, text: dir === 'flat' ? 'přesně podle plánu' : `${shareText(diff)} ${dir === 'up' ? 'nad plánem' : 'pod plánem'}` }
}

/** 'o 8,1 % víc než loni' */
export function yearWords(now: number | null, before: number | null): Variance | null {
  const diff = change(now, before)
  if (diff === null) return null
  const dir = direction(diff)
  return { direction: dir, diff, text: dir === 'flat' ? 'stejně jako loni' : `o ${shareText(diff)} ${dir === 'up' ? 'víc' : 'míň'} než loni` }
}

/** Two shares (conversion, PNO) compared in percentage points: 'o 0,4 p. b. míň než plán'. */
export function pointWords(now: number | null, other: number | null, against: 'plan' | 'year', digits = 1): Variance | null {
  if (now === null || other === null) return null
  const diff = now - other
  const than = against === 'plan' ? 'plán' : 'loni'
  if (Math.abs(diff) * 100 < 0.5 / 10 ** digits) return { direction: 'flat', diff: 0, text: `stejně jako ${than}` }
  return { direction: diff > 0 ? 'up' : 'down', diff, text: `o ${unsigned(formatPoints(now, other, digits))} ${diff > 0 ? 'víc' : 'míň'} než ${than}` }
}

/**
 * What the difference from the plan is in money, to follow planWords: 'o 850 tis. Kč víc', 'chybělo 56 tis. Kč',
 * 'zbylo 120 tis. Kč'. `running`: the period is not over, so what is missing is still missing ('chybí').
 */
export function planGap(pair: PlanPair, kind: 'revenue' | 'cost', running = false): string {
  const diff = pair.actual - pair.plan
  if (direction(pair.actual / pair.plan - 1) === 'flat') return ''
  const amount = formatShortMoney(Math.abs(diff))
  if (diff > 0) return `o ${amount} víc`
  if (kind === 'revenue') return `${running ? 'chybí' : 'chybělo'} ${amount}`
  return `${running ? 'zbývá' : 'zbylo'} ${amount}`
}

export const signedMoney = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${formatShortMoney(Math.abs(n))}`

// ---------- where the change in revenue came from ----------

export interface Bridge {
  /** Revenue a year earlier and now, over the same markets. */
  before: number
  now: number
  /**
   * What each of the three added to the revenue or took from it, in whole CZK. Counted one after another in this order:
   * visits (at last year's conversion and average order), then conversion (at this year's visits and last year's
   * average order), then the average order. Another order would split the same change a little differently.
   */
  sessions: number
  conversion: number
  aov: number
  /** Change of the markets that cannot be split: without visits or orders in one of the two periods. */
  other: number
  unsplit: string[]
  /** Visits, conversion and average order of the markets that are split, a year earlier and now; null when none can be. */
  drivers: { before: Drivers; now: Drivers } | null
}

export interface Drivers {
  sessions: number
  conversion: number
  aov: number
}

/**
 * Revenue = visits × conversion × average order, so the change against the year before splits into the effect of each.
 * The four effects always add up to `now - before`. Null when one of the two periods has no revenue to compare.
 */
export function revenueBridge(metrics: Metrics, markets: string[], months: string[]): Bridge | null {
  const cells = new Map(metrics.months.map((r) => [`${r.m}|${r.market}`, r]))
  const side = (market: string, ms: string[]) => {
    const out = { revenue: 0, orders: 0, sessions: 0, any: false, whole: true }
    for (const m of ms) {
      const r = cells.get(`${m}|${market}`)
      if (!r || r.revenue === null) { out.whole = false; continue }
      out.any = true
      out.revenue += r.revenue
      if (r.orders === null || r.orders <= 0 || r.sessions === null || r.sessions <= 0) out.whole = false
      else {
        out.orders += r.orders
        out.sessions += r.sessions
      }
    }
    return out
  }
  const before = months.map(yearBefore)
  const sum = { before: 0, now: 0, anyBefore: false, anyNow: false }
  const split = { before: { revenue: 0, orders: 0, sessions: 0 }, now: { revenue: 0, orders: 0, sessions: 0 } }
  const unsplit: string[] = []
  for (const market of markets) {
    const b = side(market, before)
    const n = side(market, months)
    sum.before += b.revenue
    sum.now += n.revenue
    sum.anyBefore ||= b.any
    sum.anyNow ||= n.any
    if (!b.whole || !n.whole) { unsplit.push(market); continue }
    for (const key of ['revenue', 'orders', 'sessions'] as const) {
      split.before[key] += b[key]
      split.now[key] += n[key]
    }
  }
  if (!sum.anyBefore || !sum.anyNow) return null
  const total = sum.now - sum.before
  if (split.before.sessions <= 0 || split.now.sessions <= 0) {
    return { before: sum.before, now: sum.now, sessions: 0, conversion: 0, aov: 0, other: total, unsplit, drivers: null }
  }
  const drivers = (s: typeof split.now): Drivers => ({ sessions: s.sessions, conversion: s.orders / s.sessions, aov: s.revenue / s.orders })
  const b = drivers(split.before)
  const n = drivers(split.now)
  const sessions = Math.round((n.sessions - b.sessions) * b.conversion * b.aov)
  const conversion = Math.round(n.sessions * (n.conversion - b.conversion) * b.aov)
  const splitChange = split.now.revenue - split.before.revenue
  // The last effect is what remains, so rounding never leaves a crown unexplained.
  return { before: sum.before, now: sum.now, sessions, conversion, aov: splitChange - sessions - conversion, other: total - splitChange, unsplit, drivers: { before: b, now: n } }
}

// ---------- markets ----------

export interface MarketRow {
  market: string
  cmp: Comparison
  /** The market has no data for the period yet. */
  missing: boolean
}

/** One row per market of the selection; `compareOne` counts a single market the way the report counts the whole selection. */
export function marketRows(scope: Scope, compareOne: (single: Scope) => Comparison): MarketRow[] {
  return scope.markets.map((market) => {
    const cmp = compareOne({ id: market, label: market, markets: [market], shared: [], whole: false })
    return { market, cmp, missing: cmp.now.revenue === null }
  })
}

export interface Mover {
  name: string
  /** Change of revenue against the year before, in CZK and as a share. */
  diff: number
  change: number | null
}

/** The item that added the most revenue against the year before and the one that added the least (or lost the most); null with fewer than two to compare. */
export function extremes(items: { name: string; now: number | null; before: number | null }[]): { best: Mover; worst: Mover } | null {
  const movers = items.flatMap((i): Mover[] => (i.now !== null && i.before !== null && i.before > 0 ? [{ name: i.name, diff: i.now - i.before, change: change(i.now, i.before) }] : []))
  if (movers.length < 2) return null
  const sorted = movers.slice().sort((a, b) => b.diff - a.diff)
  return { best: sorted[0], worst: sorted[sorted.length - 1] }
}

// ---------- the verdict ----------

export interface VerdictInput {
  /** 'listopad 2026' */
  period: string
  /** The month is still running and counted through this day; '' for a whole month. */
  through: ISODate | ''
  revenue: number | null
  revenueBefore: number | null
  revenuePlan: PlanPair | null
  bridge: Bridge | null
  costs: number | null
  costsPlan: number | null
  pno: number | null
  pnoPlan: number | null
  pnoBefore: number | null
  /** Markets of the selection, or the channel groups of a single market, with the best and the worst of them. */
  movers: { of: 'market' | 'group'; best: Mover; worst: Mover } | null
}

const DRIVER_WORDS: Record<'sessions' | 'conversion' | 'aov', { name: string; pulled: string; made: string; slowed: string; eased: string }> = {
  sessions: { name: 'návštěvy', pulled: 'táhly', made: 'způsobily', slowed: 'brzdily', eased: 'zmírnily' },
  conversion: { name: 'konverze', pulled: 'táhla', made: 'způsobila', slowed: 'brzdila', eased: 'zmírnila' },
  aov: { name: 'průměrná objednávka', pulled: 'táhla', made: 'způsobila', slowed: 'brzdila', eased: 'zmírnila' },
}

const dayMonth = (d: ISODate): string => `${Number(d.slice(8, 10))}. ${Number(d.slice(5, 7))}.`
const capital = (s: string): string => `${s[0].toUpperCase()}${s.slice(1)}`
const moverText = (m: Mover): string => `${signedMoney(m.diff)}${m.change === null ? '' : `, ${formatDelta(m.change)}`}`

function revenueSentence(v: VerdictInput, revenue: number): string {
  const plan = v.revenuePlan ? planWords(v.revenuePlan.actual, v.revenuePlan.plan) : null
  const year = yearWords(revenue, v.revenueBefore)
  if (v.through) {
    const head = `${capital(v.period)} ještě běží. K ${dayMonth(v.through)} jsou tržby ${formatShortMoney(revenue)}`
    const parts = [plan && (plan.direction === 'flat' ? 'přesně podle plánu na ty dny' : `${plan.text} na ty dny`), year && year.text.replace('než loni', 'než ve stejných dnech loni').replace('jako loni', 'jako ve stejných dnech loni')].filter(Boolean)
    return parts.length ? `${head}: ${parts.join(' a ')}.` : `${head}.`
  }
  const head = `Tržby za ${v.period} byly ${formatShortMoney(revenue)}`
  if (plan && year) return `${head}: ${plan.text} a ${year.text}.`
  if (plan) return `${head}: ${plan.text}. Loňské číslo pro srovnání není.`
  if (year) return `${head}: ${year.text}. Plán tržeb pro tento výběr není.`
  return `${head}. Plán ani loňské číslo pro srovnání nejsou.`
}

function driverSentence(bridge: Bridge): string | null {
  if (!bridge.drivers) return null
  const total = bridge.now - bridge.before
  const effects = (['sessions', 'conversion', 'aov'] as const).map((key) => ({ key, value: bridge[key] }))
  const up = effects.filter((e) => e.value > 0).sort((a, b) => b.value - a.value)[0]
  const down = effects.filter((e) => e.value < 0).sort((a, b) => a.value - b.value)[0]
  const say = (e: { key: keyof typeof DRIVER_WORDS; value: number }, verb: 'pulled' | 'made' | 'slowed' | 'eased') => {
    const w = DRIVER_WORDS[e.key]
    return verb === 'pulled' || verb === 'made' ? `${w[verb]} hlavně ${w.name} (${signedMoney(e.value)})` : `${w[verb]} ho ${w.name} (${signedMoney(e.value)})`
  }
  if (total > 0 && up) return `Meziroční růst ${say(up, 'pulled')}${down ? `, ${say(down, 'slowed')}` : ''}.`
  if (total < 0 && down) return `Meziroční pokles ${say(down, 'made')}${up ? `, ${say(up, 'eased')}` : ''}.`
  return null
}

function costSentence(v: VerdictInput): string | null {
  if (v.costs === null) return null
  const plan = planWords(v.costs, v.costsPlan)
  const compared = [v.pnoPlan !== null && `plán ${formatPercent(v.pnoPlan, 1)}`, v.pnoBefore !== null && `loni ${formatPercent(v.pnoBefore, 1)}`].filter(Boolean)
  const pno = v.pno === null ? '' : `PNO vyšlo ${formatPercent(v.pno, 1)}${compared.length ? ` (${compared.join(', ')})` : ''}`
  const head = `Marketing stál ${formatShortMoney(v.costs)}${plan ? `, ${plan.text}` : ''}`
  return pno ? `${head}${plan ? ',' : ''} a ${pno}.` : `${head}.`
}

function moverSentence(movers: NonNullable<VerdictInput['movers']>): string {
  const { best, worst } = movers
  const one = movers.of === 'market' ? 'trh' : 'skupina kanálů'
  const all = movers.of === 'market' ? 'Všechny trhy' : 'Všechny skupiny kanálů'
  const [added, lost] = movers.of === 'market' ? ['přidal', 'ubral'] : ['přidala', 'ubrala']
  if (worst.diff >= 0) return `${all} meziročně rostly, nejvíc ${one} ${best.name} (${moverText(best)}).`
  if (best.diff <= 0) return `${all} meziročně klesly, nejvíc ${one} ${worst.name} (${moverText(worst)}).`
  return `Nejvíc meziročně ${added} ${one} ${best.name} (${moverText(best)}), nejvíc ${lost} ${one} ${worst.name} (${moverText(worst)}).`
}

/**
 * The month in two to four plain sentences: revenue against the plan and last year, what moved it,
 * what marketing cost, and where the change came from. Each sentence is left out when its numbers are missing.
 */
export function verdict(v: VerdictInput): string[] {
  if (v.revenue === null) return [`Za ${v.period} zatím nejsou tržby, proto tu shrnutí chybí.`]
  const first = revenueSentence(v, v.revenue)
  if (v.through) return [first, 'Náklady, PNO a rozklad změny tržeb budou v reportu, až měsíc skončí.']
  return [first, v.bridge && driverSentence(v.bridge), costSentence(v), v.movers && moverSentence(v.movers)].filter((s): s is string => !!s)
}

// ---------- campaigns of the month ----------

export interface CampaignRow {
  akce: Akce
  /** Costs and results to show: what people typed, or where they typed none, the daily numbers. */
  finance: Finance
  costs: CostTotals
  pno: number | null
  /** Results that come from the daily numbers. */
  auto: AutoField[]
  /** Revenue to compare with: last year's same days for daily numbers, last year's campaign for typed ones. */
  revenueBefore: number | null
  /** Has a cost or a result. */
  filled: boolean
}

/** Campaigns from the plan (not significant days) that ran between the two days in the markets of the selection, in the order they started. */
export function campaignRows(akce: Akce[], finance: Map<string, Finance>, auto: Map<string, AutoResults>, scope: Scope, from: ISODate, to: ISODate): CampaignRow[] {
  return akce.filter(isCampaign)
    .filter((a) => overlaps(a.dateFrom, a.dateTo, from, to))
    .filter((a) => scope.whole || a.domains.length === 0 || a.domains.some((d) => scope.markets.includes(d)))
    .sort((a, b) => a.dateFrom.localeCompare(b.dateFrom) || a.name.localeCompare(b.name, 'cs'))
    .map((a) => {
      const typed = finance.get(a.id) ?? emptyFinance()
      const record = auto.get(a.id)
      const shown = withAuto(typed, record)
      const fields = autoFields(typed, record)
      const previous = fields.includes('revenue') ? undefined : lastYearOf(a, akce)
      return {
        akce: a, finance: shown, costs: costTotals(shown.costs), pno: kpis(shown).pno, auto: fields,
        revenueBefore: fields.includes('revenue') ? record?.lastYear ?? null : previous ? finance.get(previous.id)?.results.revenue ?? null : null,
        // A campaign that is only marked as not to be evaluated has nothing to show.
        filled: !isEmptyFinance({ ...shown, skipped: false }),
      }
    })
}

/**
 * Campaigns with the lowest and the highest PNO, three of each when there are at least six with a PNO;
 * with fewer, half of them each, so no campaign is in both lists.
 */
export function pnoRanking(rows: CampaignRow[]): { best: CampaignRow[]; worst: CampaignRow[] } {
  const ranked = rows.filter((r) => r.pno !== null).sort((a, b) => (a.pno ?? 0) - (b.pno ?? 0))
  const count = Math.min(3, Math.floor(ranked.length / 2))
  return { best: ranked.slice(0, count), worst: count ? ranked.slice(-count).reverse() : [] }
}

// ---------- what went out in the publication plan ----------

export interface PublicationCount {
  name: string
  now: number
  before: number
}

export interface PublicationCounts {
  /** Publications of the month and of the month before; each counted once, whatever its channels. */
  now: number
  before: number
  /** Teams by what they published, under each its channels. A publication counts once in a team and once in each of its channels. */
  teams: (PublicationCount & { channels: PublicationCount[] })[]
}

export const OTHER_TEAM = 'Ostatní kanály'
const NO_CHANNEL = 'Bez kanálu'

/**
 * Publications that ran in the month, against the month before. A channel belongs to the team whose preset
 * of the publication form lists it; channels no preset knows go under "Ostatní kanály".
 */
export function publicationCounts(
  pubs: Pick<Publikace, 'dateFrom' | 'dateTo' | 'channels' | 'domains'>[], scope: Scope, month: string, templates: Pick<Template, 'team' | 'channels'>[],
): PublicationCounts {
  const teamOf = new Map<string, string>()
  for (const t of templates) for (const c of t.channels) if (t.team && !teamOf.has(c)) teamOf.set(c, t.team)
  const inScope = pubs.filter((p) => scope.whole || p.domains.length === 0 || p.domains.some((d) => scope.markets.includes(d)))
  const of = (m: string) => inScope.filter((p) => overlaps(p.dateFrom, p.dateTo, `${m}-01`, monthEnd(m)))
  const sides = { now: of(month), before: of(shiftMonth(month, -1)) }
  const teams = new Map<string, PublicationCount & { channels: Map<string, PublicationCount> }>()
  for (const key of ['now', 'before'] as const) {
    for (const p of sides[key]) {
      const channels = p.channels.length ? [...new Set(p.channels)] : [NO_CHANNEL]
      for (const name of new Set(channels.map((c) => teamOf.get(c) ?? OTHER_TEAM))) {
        const team = teams.get(name) ?? { name, now: 0, before: 0, channels: new Map() }
        team[key] += 1
        teams.set(name, team)
      }
      for (const c of channels) {
        const team = teams.get(teamOf.get(c) ?? OTHER_TEAM)
        if (!team) continue
        const channel = team.channels.get(c) ?? { name: c, now: 0, before: 0 }
        channel[key] += 1
        team.channels.set(c, channel)
      }
    }
  }
  const bySize = (a: PublicationCount, b: PublicationCount) => b.now - a.now || b.before - a.before || a.name.localeCompare(b.name, 'cs')
  return {
    now: sides.now.length, before: sides.before.length,
    teams: [...teams.values()]
      .map((t) => ({ ...t, channels: [...t.channels.values()].sort(bySize) }))
      .sort((a, b) => Number(a.name === OTHER_TEAM) - Number(b.name === OTHER_TEAM) || bySize(a, b)),
  }
}

// ---------- the commentary people write ----------

/** Commentary of one report (document plan_reports/<YYYY-MM>__<scope>). */
export interface ReportNotes {
  /** What happened. */
  what: string
  why: string
  /** What comes next. */
  next: string
  updatedAt?: number
  updatedBy?: Person
}

export const NOTE_FIELDS = ['what', 'why', 'next'] as const

export const emptyNotes = (): ReportNotes => ({ what: '', why: '', next: '' })

/** Stored data may be incomplete: anything that is not text reads as empty. */
export function normalizeReportNotes(raw: unknown): ReportNotes {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const text = (v: unknown) => (typeof v === 'string' ? v : '')
  const notes: ReportNotes = { what: text(r.what), why: text(r.why), next: text(r.next) }
  if (typeof r.updatedAt === 'number') notes.updatedAt = r.updatedAt
  if (r.updatedBy) notes.updatedBy = r.updatedBy as Person
  return notes
}

/** What gets saved: the three texts, trimmed. */
export function cleanReportNotes(n: ReportNotes): Pick<ReportNotes, (typeof NOTE_FIELDS)[number]> {
  const { what, why, next } = normalizeReportNotes(n)
  return { what: what.trim(), why: why.trim(), next: next.trim() }
}

/** Id of the commentary of a month and a selection of markets. A slash would split the document path. */
export const reportNotesId = (month: string, scopeId: string): string => `${month}__${scopeId.replace(/\//g, '-')}`
