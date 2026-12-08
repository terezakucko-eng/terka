import { addDays, diffDays, formatDate, formatRange, monthOf, MONTHS_SHORT, overlaps, shiftYears, yearOf, type ISODate } from './dates'
import { type OrderPoint, type Promo, type SovPoint } from './competitorHistory'
import { norm } from './parse'

/**
 * What the competitor report shows, worked out from the rows. Every number here counts records somebody wrote
 * down; a month without records is a month nobody wrote about, not a month without promotions.
 */

export const plural = (n: number, one: string, few: string, many: string): string => (n === 1 ? one : n >= 2 && n <= 4 ? few : many)

const records = (n: number): string => `${n} ${plural(n, 'zápis', 'zápisy', 'zápisů')}`

const nf1 = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 })

/** '50 %', '12,5 %' */
export const pct = (n: number): string => `${nf1.format(n)}\u00a0%`

export function median(xs: number[]): number | null {
  if (!xs.length) return null
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

export const byName = (a: string, b: string): number => a.localeCompare(b, 'cs')

export const marketsOf = (promos: Promo[]): string[] => [...new Set(promos.map((p) => p.market).filter(Boolean))].sort(byName)

export const yearsOf = (promos: Promo[]): number[] => [...new Set(promos.map((p) => yearOf(p.from)))].sort((a, b) => a - b)

/** Longest text shown in a summary; the full text is in the log. */
export function shorten(text: string, max = 120): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).replace(/[\s,;:(]+$/, '')}…`
}

// ---------- summary ----------

export interface WindowStats {
  from: ISODate
  to: ISODate
  count: number
  competitors: number
  /** Whoever has the most records in the window; several names when they tie. */
  top: { names: string[]; count: number } | null
  deepest: Promo | null
  withDiscount: number
}

export function windowStats(promos: Promo[], from: ISODate, to: ISODate): WindowStats {
  const inside = promos.filter((p) => overlaps(p.from, p.to, from, to))
  const perName = new Map<string, number>()
  for (const p of inside) perName.set(p.competitor, (perName.get(p.competitor) ?? 0) + 1)
  const best = Math.max(0, ...perName.values())
  const withDiscount = inside.filter((p) => p.discount != null)
  const deepest = withDiscount.reduce<Promo | null>((a, p) => (a == null || p.discount! > a.discount! || (p.discount === a.discount && p.from > a.from) ? p : a), null)
  return {
    from, to, count: inside.length, competitors: perName.size,
    top: best ? { names: [...perName].filter(([, n]) => n === best).map(([name]) => name).sort(byName), count: best } : null,
    deepest, withDiscount: withDiscount.length,
  }
}

/** One window in words: how many records, who was the most active, how deep the deepest discount went. */
export function windowSentence(s: WindowStats): string {
  if (!s.count) return 'Žádný zápis.'
  const parts: string[] = []
  if (s.competitors === 1) {
    parts.push(s.count === 1 ? `1 zápis, ${s.top!.names[0]}.` : `${records(s.count)}, všechny u ${s.top!.names[0]}.`)
  } else {
    parts.push(`${records(s.count)} u ${s.competitors} ${plural(s.competitors, 'konkurenta', 'konkurentů', 'konkurentů')}.`)
    const names = s.top!.names
    if (names.length === 1) parts.push(`Nejaktivnější: ${names[0]} (${s.top!.count}×).`)
    else if (names.length === s.competitors) parts.push(`Všichni mají stejně, každý ${s.top!.count}×.`)
    else parts.push(`Nejvíc zápisů mají shodně ${names.slice(0, 3).join(', ')}${names.length > 3 ? ' a další' : ''} (každý ${s.top!.count}×).`)
  }
  parts.push(s.deepest ? `Nejhlubší sleva: až ${pct(s.deepest.discount!)} (${s.deepest.competitor}, ${formatDate(s.deepest.from)}).` : 'Slevu v procentech žádný zápis neuvádí.')
  return parts.join(' ')
}

export interface SummaryLine {
  key: 'd30' | 'd30-year-ago' | 'd90' | 'd90-year-ago'
  label: string
  /** The exact days the line covers, e.g. '5. 11. – 4. 12. 2026'. */
  period: string
  text: string
  count: number
}

export interface AheadYear {
  yearsBack: number
  label: string
  period: string
  text: string
  count: number
  /** The records worth reading first: the deepest discounts, one per competitor where possible. */
  examples: Promo[]
}

export interface Summary {
  /** The first thing to know, e.g. that the records stop years ago. */
  headline: string
  /** True when the newest record is older than the longest window, so the windows below are empty by lack of records. */
  stale: boolean
  lines: SummaryLine[]
  ahead: { period: string; text: string; years: AheadYear[] }
}

const AHEAD_DAYS = 42
const YEAR_LABELS = ['', 'Loni', 'Předloni']

function examples(promos: Promo[], from: ISODate, to: ISODate, max = 4): Promo[] {
  const inside = promos.filter((p) => overlaps(p.from, p.to, from, to))
    .sort((a, b) => (b.discount ?? -1) - (a.discount ?? -1) || a.from.localeCompare(b.from) || byName(a.competitor, b.competitor))
  const picked: Promo[] = []
  for (const p of inside) if (picked.length < max && !picked.some((q) => q.competitor === p.competitor)) picked.push(p)
  for (const p of inside) if (picked.length < max && !picked.includes(p)) picked.push(p)
  return picked
}

/**
 * The key takeaways as sentences: the last 30 and 90 days, the same days a year ago, and what competitors ran in
 * earlier years during the six weeks that are coming now.
 */
export function summarize(promos: Promo[], today: ISODate): Summary {
  const window = (key: SummaryLine['key'], label: string, days: number, yearsBack: number): SummaryLine => {
    const from = shiftYears(addDays(today, -(days - 1)), -yearsBack), to = shiftYears(today, -yearsBack)
    const s = windowStats(promos, from, to)
    return { key, label, period: formatRange(from, to), text: windowSentence(s), count: s.count }
  }
  const lines = [
    window('d30', 'Posledních 30 dní', 30, 0), window('d30-year-ago', 'Stejných 30 dní loni', 30, 1),
    window('d90', 'Posledních 90 dní', 90, 0), window('d90-year-ago', 'Stejných 90 dní loni', 90, 1),
  ]

  const past = promos.filter((p) => p.from <= today)
  const latest = past.reduce<ISODate | null>((a, p) => (a == null || p.from > a ? p.from : a), null)
  const stale = latest != null && diffDays(latest, today) > 90
  let headline: string
  if (!promos.length) headline = 'Zatím tu není žádný zápis o akcích konkurence.'
  else if (latest == null) headline = 'Všechny zápisy mají datum v budoucnosti, zpětně zatím není co shrnout.'
  else if (stale) headline = `Poslední zápis je z ${formatDate(latest)}. Od té doby tu nic není, takže o posledních měsících report nic neříká.`
  else headline = lines[0].count ? `Za posledních 30 dní máme ${records(lines[0].count)}.` : `Za posledních 30 dní nemáme žádný zápis, poslední je z ${formatDate(latest)}.`

  const from = addDays(today, 1), to = addDays(today, AHEAD_DAYS)
  const firstYear = promos.length ? Math.min(...promos.map((p) => yearOf(p.from))) : yearOf(today)
  const years: AheadYear[] = []
  for (let back = 1; yearOf(today) - back >= firstYear - 1 && years.length < 4; back++) {
    const f = shiftYears(from, -back), t = shiftYears(to, -back)
    const s = windowStats(promos, f, t)
    // Last year is always said out loud, even when it is empty; older years only when they have something.
    if (back > 1 && !s.count) continue
    years.push({ yearsBack: back, label: YEAR_LABELS[back] ?? `Před ${back} lety`, period: formatRange(f, t), text: windowSentence(s), count: s.count, examples: examples(promos, f, t) })
  }
  if (!years.length) {
    const f = shiftYears(from, -1), t = shiftYears(to, -1)
    years.push({ yearsBack: 1, label: YEAR_LABELS[1], period: formatRange(f, t), text: windowSentence(windowStats(promos, f, t)), count: 0, examples: [] })
  }
  const known = years.filter((y) => y.count > 0)
  const deepest = known.flatMap((y) => y.examples).filter((p) => p.discount != null).sort((a, b) => b.discount! - a.discount!)[0]
  const text = !known.length
    ? 'Ze stejných šesti týdnů v minulých letech nemáme žádný zápis.'
    : `Ve stejných šesti týdnech měla konkurence v minulých letech zapsané akce${deepest ? `, nejhlubší sleva byla až ${pct(deepest.discount!)} (${deepest.competitor}, ${yearOf(deepest.from)})` : ''}. Počítej s tím při plánování.`
  return { headline, stale, lines, ahead: { period: formatRange(from, to), text, years } }
}

// ---------- who we watch ----------

export interface Profile {
  name: string
  markets: string[]
  /** On the watch list in the plan's sheet. */
  watched: boolean
  total: number
  perYear: Map<number, number>
  /** Median of the deepest discount per record, over the records that name one. */
  medianDiscount: number | null
  withDiscount: number
  /** Calendar months (0–11) with a record in at least half of the years we have for this competitor. */
  usualMonths: number[]
  last: Promo | null
}

export function profiles(promos: Promo[], watchList: { name: string; country: string }[] = []): Profile[] {
  const groups = new Map<string, { name: string; rows: Promo[]; watched: boolean; country: string }>()
  for (const w of watchList) if (w.name.trim()) groups.set(norm(w.name), { name: w.name.trim(), rows: [], watched: true, country: w.country.trim().toUpperCase() })
  for (const p of promos) {
    const key = norm(p.competitor)
    if (!groups.has(key)) groups.set(key, { name: p.competitor, rows: [], watched: false, country: '' })
    groups.get(key)!.rows.push(p)
  }
  return [...groups.values()].map((g): Profile => {
    const perYear = new Map<number, number>()
    const monthYears = Array.from({ length: 12 }, () => new Set<number>())
    for (const p of g.rows) {
      perYear.set(yearOf(p.from), (perYear.get(yearOf(p.from)) ?? 0) + 1)
      monthYears[monthOf(p.from)].add(yearOf(p.from))
    }
    const discounts = g.rows.map((p) => p.discount).filter((d): d is number => d != null)
    const need = Math.max(1, Math.ceil(perYear.size / 2))
    return {
      name: g.name, watched: g.watched, total: g.rows.length, perYear,
      markets: [...new Set([...g.rows.map((p) => p.market), g.country].filter(Boolean))].sort(byName),
      medianDiscount: median(discounts), withDiscount: discounts.length,
      usualMonths: monthYears.flatMap((ys, m) => (ys.size >= need && ys.size > 0 ? [m] : [])),
      last: g.rows.reduce<Promo | null>((a, p) => (a == null || p.from > a.from ? p : a), null),
    }
  }).sort((a, b) => b.total - a.total || byName(a.name, b.name))
}

/** [0, 1, 2, 10, 11] → 'led–bře, lis–pro'; all twelve → 'celý rok'. */
export function monthsText(months: number[]): string {
  if (!months.length) return ''
  if (months.length === 12) return 'celý rok'
  const runs: [number, number][] = []
  for (const m of [...months].sort((a, b) => a - b)) {
    const last = runs[runs.length - 1]
    if (last && last[1] === m - 1) last[1] = m
    else runs.push([m, m])
  }
  return runs.map(([a, b]) => (a === b ? MONTHS_SHORT[a] : `${MONTHS_SHORT[a]}–${MONTHS_SHORT[b]}`)).join(', ')
}

// ---------- calendar heat map ----------

export interface HeatCell { count: number; deepest: number | null; channels: [string, number][] }
export interface HeatRow { name: string; cells: HeatCell[]; total: number; deepest: number | null }

/** Competitor × month of one year. A record counts in the month it starts in. */
export function heatmap(promos: Promo[], year: number): { rows: HeatRow[]; max: number } {
  const rows = new Map<string, HeatRow>()
  const channels = new Map<string, Map<string, number>[]>()
  for (const p of promos) {
    if (yearOf(p.from) !== year) continue
    if (!rows.has(p.competitor)) {
      rows.set(p.competitor, { name: p.competitor, cells: Array.from({ length: 12 }, () => ({ count: 0, deepest: null, channels: [] })), total: 0, deepest: null })
      channels.set(p.competitor, Array.from({ length: 12 }, () => new Map()))
    }
    const row = rows.get(p.competitor)!, m = monthOf(p.from), cell = row.cells[m]
    cell.count++
    row.total++
    if (p.discount != null) {
      cell.deepest = Math.max(cell.deepest ?? 0, p.discount)
      row.deepest = Math.max(row.deepest ?? 0, p.discount)
    }
    const ch = channels.get(p.competitor)![m]
    ch.set(p.channel || 'kanál neuveden', (ch.get(p.channel || 'kanál neuveden') ?? 0) + 1)
  }
  for (const [name, row] of rows) row.cells.forEach((c, m) => { c.channels = [...channels.get(name)![m]].sort((a, b) => b[1] - a[1] || byName(a[0], b[0])) })
  const list = [...rows.values()].sort((a, b) => b.total - a.total || byName(a.name, b.name))
  return { rows: list, max: Math.max(0, ...list.flatMap((r) => r.cells.map((c) => c.count))) }
}

/** Upper bound of each colour step, e.g. max 14 → [3, 6, 9, 12, 15]; up to five records every count has its own step. */
export function heatBounds(max: number, steps = 5): number[] {
  if (max <= 0) return []
  const width = Math.ceil(max / steps)
  return Array.from({ length: Math.min(steps, Math.ceil(max / width)) }, (_, i) => (i + 1) * width)
}

/** 0 for an empty cell, otherwise the 1-based colour step. */
export const heatStep = (count: number, bounds: number[]): number => (count <= 0 ? 0 : Math.min(bounds.length, bounds.findIndex((b) => count <= b) + 1) || bounds.length)

// ---------- discount depth over time ----------

export interface DiscountPeriod {
  key: string
  label: string
  records: number
  withDiscount: number
  /** Null when fewer than MIN_FOR_MEDIAN records name a discount. */
  median: number | null
  max: number | null
}

export const MIN_FOR_MEDIAN = 3
/** Below this many records with a discount the whole section says nothing reliable. */
export const MIN_FOR_DEPTH = 12

const quarterOf = (d: ISODate): number => Math.floor(monthOf(d) / 3)

/** Every year or quarter from the first record to the last, the empty ones included, so gaps stay visible. */
export function discountPeriods(promos: Promo[], by: 'year' | 'quarter'): DiscountPeriod[] {
  if (!promos.length) return []
  const index = (d: ISODate): number => (by === 'year' ? yearOf(d) : yearOf(d) * 4 + quarterOf(d))
  const all = promos.map((p) => index(p.from))
  const first = Math.min(...all), last = Math.max(...all)
  const out: DiscountPeriod[] = []
  for (let i = first; i <= last; i++) {
    const rows = promos.filter((p) => index(p.from) === i)
    const ds = rows.map((p) => p.discount).filter((d): d is number => d != null)
    const label = by === 'year' ? String(i) : `${Math.floor(i / 4)} Q${(i % 4) + 1}`
    out.push({ key: String(i), label, records: rows.length, withDiscount: ds.length, median: ds.length >= MIN_FOR_MEDIAN ? median(ds) : null, max: ds.length ? Math.max(...ds) : null })
  }
  return out
}

export function discountCoverage(promos: Promo[]): { records: number; withDiscount: number; enough: boolean } {
  const withDiscount = promos.filter((p) => p.discount != null).length
  return { records: promos.length, withDiscount, enough: withDiscount >= MIN_FOR_DEPTH }
}

// ---------- share of voice ----------

export interface SovSeries {
  key: string
  label: string
  own: boolean
  /** Brands summed into this line, for the line that folds the small ones. */
  folded: string[]
  values: (number | null)[]
}

const mean = (xs: (number | null)[]): number => {
  const ys = xs.filter((x): x is number => x != null)
  return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : 0
}

/** Every month from the first to the last, so a month the sheet skips shows as a gap. */
export function monthRange(first: string, last: string): string[] {
  const out: string[] = []
  let y = Number(first.slice(0, 4)), m = Number(first.slice(5, 7))
  while (`${y}-${String(m).padStart(2, '0')}` <= last && out.length < 600) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    if (++m > 12) { m = 1; y++ }
  }
  return out
}

export const sovMarkets = (points: SovPoint[]): string[] => [...new Set(points.map((p) => p.market))]

/** A brand gets its own line when its average share reaches this; smaller ones are summed into one line. */
export const SOV_OWN_LINE = 3
export const SOV_MAX_LINES = 4

export interface SovChart {
  months: string[]
  /** Our brand: the line the chart is about. */
  hero: SovSeries | null
  others: SovSeries[]
  /** The small brands together, under the name of the brand when it is just one; null when there are none. */
  rest: SovSeries | null
}

/** `mayHaveLine` narrows which brands may get a line of their own, e.g. to those that have a colour. */
export function sovChart(points: SovPoint[], market: string, isOwn: (brand: string) => boolean, mayHaveLine?: (brand: string) => boolean): SovChart {
  const mine = points.filter((p) => p.market === market)
  if (!mine.length) return { months: [], hero: null, others: [], rest: null }
  const sorted = mine.map((p) => p.month).sort()
  const months = monthRange(sorted[0], sorted[sorted.length - 1])
  const at = new Map(months.map((m, i) => [m, i]))
  const byBrand = new Map<string, (number | null)[]>()
  for (const p of mine) {
    if (!byBrand.has(p.brand)) byBrand.set(p.brand, months.map(() => null))
    byBrand.get(p.brand)![at.get(p.month)!] = p.share
  }
  const series = [...byBrand].map(([brand, values]): SovSeries => ({ key: brand, label: brand, own: isOwn(brand), folded: [], values }))
    .sort((a, b) => mean(b.values) - mean(a.values) || byName(a.label, b.label))
  const hero = series.find((s) => s.own) ?? null
  const rest = series.filter((s) => s !== hero)
  const others = rest.filter((s) => mean(s.values) >= SOV_OWN_LINE && (!mayHaveLine || mayHaveLine(s.key))).slice(0, SOV_MAX_LINES)
  const small = rest.filter((s) => !others.includes(s))
  const folded: SovSeries | null = small.length ? {
    key: '__rest', label: small.length === 1 ? small[0].label : `Ostatní (${small.length})`, own: false, folded: small.map((s) => s.label),
    values: months.map((_, i) => { const vs = small.map((s) => s.values[i]).filter((v): v is number => v != null); return vs.length ? vs.reduce((a, b) => a + b, 0) : null }),
  } : null
  return { months, hero, others, rest: folded }
}

/**
 * A fixed colour slot per brand that gets its own line in any market, so a brand keeps its colour when the market
 * is switched. Brands beyond the palette stay in the line of the small ones.
 */
export function sovSlots(points: SovPoint[], isOwn: (brand: string) => boolean, slots: number): Map<string, number> {
  const out = new Map<string, number>()
  for (const market of sovMarkets(points)) {
    for (const s of sovChart(points, market, isOwn).others) if (!out.has(s.key) && out.size < slots) out.set(s.key, out.size)
  }
  return out
}

export interface SovRow { brand: string; own: boolean; latest: number | null; yearAgo: number | null; change: number | null }

/** Latest month of the market and the same month a year earlier, per brand; the change is in percentage points. */
export function sovTable(points: SovPoint[], market: string, isOwn: (brand: string) => boolean): { month: string | null; yearAgo: string | null; rows: SovRow[] } {
  const mine = points.filter((p) => p.market === market)
  const month = mine.reduce<string | null>((a, p) => (p.share != null && (a == null || p.month > a) ? p.month : a), null)
  if (!month) return { month: null, yearAgo: null, rows: [] }
  const yearAgo = `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`
  const value = (brand: string, m: string): number | null => mine.find((p) => p.brand === brand && p.month === m)?.share ?? null
  const rows = [...new Set(mine.map((p) => p.brand))].map((brand): SovRow => {
    const latest = value(brand, month), before = value(brand, yearAgo)
    return { brand, own: isOwn(brand), latest, yearAgo: before, change: latest != null && before != null ? Math.round((latest - before) * 10) / 10 : null }
  }).sort((a, b) => (b.latest ?? -1) - (a.latest ?? -1) || byName(a.brand, b.brand))
  return { month, yearAgo: mine.some((p) => p.month === yearAgo) ? yearAgo : null, rows }
}

/** '2026-11' → 'listopad 2026' style label in short form: 'lis 2026'. */
export const monthLabel = (month: string): string => `${MONTHS_SHORT[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`

// ---------- orders of the e-shops ----------

export const orderMarkets = (points: OrderPoint[]): string[] => [...new Set(points.map((p) => p.market))]

/** The same month a year earlier: '2026-11' → '2025-11'. */
export const yearBefore = (month: string): string => `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`

/** Change in percent, one decimal; null when either side is missing. */
export const changePct = (now: number | null, before: number | null): number | null =>
  now != null && before != null && before > 0 ? Math.round((now / before - 1) * 1000) / 10 : null

/** Shops that get a line of their own besides ours. */
export const ORDER_LINES = 5

/** The line and the row that add up our own e-shops of one country (Růžový slon, Kondomshop, Flagranti). */
export const OUR_GROUP = 'Naše skupina'

/**
 * Adds OUR_GROUP to every market with at least two of our shops: their orders summed per month. A shop counts from
 * its first number on (before that it did not run or was not tracked yet). A later month where one of them has no
 * number leaves the group without a number too, so the sum never drops just because a cell is empty.
 */
export function withOurGroup(points: OrderPoint[], isOwn: (shop: string) => boolean): OrderPoint[] {
  const added: OrderPoint[] = []
  for (const market of orderMarkets(points)) {
    const mine = points.filter((p) => p.market === market && isOwn(p.shop))
    const shops = [...new Set(mine.map((p) => p.shop))]
    if (shops.length < 2) continue
    const value = new Map(mine.map((p) => [`${p.shop}|${p.month}`, p.orders]))
    const first = new Map(shops.map((shop) => [shop, mine.filter((p) => p.shop === shop).reduce((a, p) => (p.month < a ? p.month : a), '9999')]))
    const months = mine.map((p) => p.month).sort()
    for (const month of monthRange(months[0], months[months.length - 1])) {
      const running = shops.filter((shop) => first.get(shop)! <= month)
      if (running.some((shop) => !value.has(`${shop}|${month}`))) continue
      added.push({ month, market, shop: OUR_GROUP, orders: running.reduce((a, shop) => a + value.get(`${shop}|${month}`)!, 0) })
    }
  }
  return added.length ? [...points, ...added] : points
}

/**
 * Monthly orders of one market as lines. The hero is OUR_GROUP when the market has it (then our single shops stay in
 * the table), otherwise our biggest shop. The biggest others by orders get a line each, the rest stays in the table.
 * 'yoy' turns every point into the change against the same month a year earlier. Months with nothing at all at either
 * end are cut off.
 */
export function orderChart(points: OrderPoint[], market: string, isOwn: (shop: string) => boolean, mode: 'orders' | 'yoy' = 'orders'): SovChart {
  const mine = points.filter((p) => p.market === market)
  if (!mine.length) return { months: [], hero: null, others: [], rest: null }
  const sorted = mine.map((p) => p.month).sort()
  const all = monthRange(sorted[0], sorted[sorted.length - 1])
  const value = new Map(mine.map((p) => [`${p.shop}|${p.month}`, p.orders]))
  const shops = [...new Set(mine.map((p) => p.shop))]
  const valuesOf = (shop: string): (number | null)[] => all.map((m) => {
    const now = value.get(`${shop}|${m}`) ?? null
    return mode === 'orders' ? now : changePct(now, value.get(`${shop}|${yearBefore(m)}`) ?? null)
  })
  const total = (shop: string): number => mine.filter((p) => p.shop === shop).reduce((a, p) => a + p.orders, 0)
  const series = shops.map((shop): SovSeries => ({ key: shop, label: shop, own: shop === OUR_GROUP || isOwn(shop), folded: [], values: valuesOf(shop) }))
    .filter((s) => s.values.some((v) => v != null))
    .sort((a, b) => total(b.key) - total(a.key) || byName(a.label, b.label))
  const group = series.find((s) => s.key === OUR_GROUP) ?? null
  const hero = group ?? series.find((s) => s.own) ?? null
  const others = series.filter((s) => s !== hero && !(group && s.own)).slice(0, ORDER_LINES)
  const shown = [...(hero ? [hero] : []), ...others]
  const used = all.map((_, i) => shown.some((s) => s.values[i] != null))
  const from = used.indexOf(true), to = used.lastIndexOf(true)
  if (from < 0) return { months: [], hero: null, others: [], rest: null }
  const cut = (s: SovSeries): SovSeries => ({ ...s, values: s.values.slice(from, to + 1) })
  return { months: all.slice(from, to + 1), hero: hero && cut(hero), others: others.map(cut), rest: null }
}

export interface OrderRow {
  shop: string
  own: boolean
  /** Orders in the latest month of the market and in the same month a year earlier. */
  latest: number | null
  yearAgo: number | null
  change: number | null
  /** From January to the latest month, against the same months a year earlier; only months that both years have. */
  ytd: number | null
  ytdBefore: number | null
  ytdChange: number | null
  /** How many months the January-to-date comparison has; fewer than the full count means some are missing. */
  ytdMonths: number
  /** The last month the shop has a number for. */
  last: string
}

export interface OrderTable {
  /** The latest month of the market; null when it has no orders at all. */
  month: string | null
  yearAgo: string | null
  /** Months from January to the latest month. */
  ytdMonths: number
  /** Single shops, ours first. OUR_GROUP is never among them. */
  rows: OrderRow[]
  /** OUR_GROUP, when the market has it. */
  group: OrderRow | null
  /** Competitors that can be compared (both months there), added up; null when there are none. */
  rivals: OrderTotal | null
}

export type OrderTotal = OrderRow & { shops: number }

/**
 * Latest month and January-to-date of one market against a year earlier, per shop. Shops with nothing this year
 * or last year are left out; they are history only.
 */
export function orderTable(points: OrderPoint[], market: string, isOwn: (shop: string) => boolean): OrderTable {
  const mine = points.filter((p) => p.market === market)
  const month = mine.reduce<string | null>((a, p) => (a == null || p.month > a ? p.month : a), null)
  if (!month) return { month: null, yearAgo: null, ytdMonths: 0, rows: [], group: null, rivals: null }
  const year = Number(month.slice(0, 4))
  const ytdMonths = Number(month.slice(5, 7))
  const value = new Map(mine.map((p) => [`${p.shop}|${p.month}`, p.orders]))
  const get = (shop: string, m: string): number | null => value.get(`${shop}|${m}`) ?? null
  const ytdKeys = Array.from({ length: ytdMonths }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  const shops = [...new Set(mine.filter((p) => Number(p.month.slice(0, 4)) >= year - 1).map((p) => p.shop))]
  const rows = shops.map((shop): OrderRow => {
    const latest = get(shop, month), yearAgo = get(shop, yearBefore(month))
    const paired = ytdKeys.filter((m) => get(shop, m) != null && get(shop, yearBefore(m)) != null)
    const ytd = paired.length ? paired.reduce((a, m) => a + get(shop, m)!, 0) : null
    const ytdBefore = paired.length ? paired.reduce((a, m) => a + get(shop, yearBefore(m))!, 0) : null
    const last = mine.filter((p) => p.shop === shop).reduce((a, p) => (p.month > a ? p.month : a), '')
    return { shop, own: shop === OUR_GROUP || isOwn(shop), latest, yearAgo, change: changePct(latest, yearAgo), ytd, ytdBefore, ytdChange: changePct(ytd, ytdBefore), ytdMonths: paired.length, last }
  }).sort((a, b) => (b.latest ?? -1) - (a.latest ?? -1) || (b.ytd ?? -1) - (a.ytd ?? -1) || b.last.localeCompare(a.last) || byName(a.shop, b.shop))
  const group = rows.find((r) => r.shop === OUR_GROUP) ?? null
  const single = rows.filter((r) => r !== group)
  const ours = single.filter((r) => r.own)
  return {
    month, yearAgo: mine.some((p) => p.month === yearBefore(month)) ? yearBefore(month) : null, ytdMonths,
    rows: [...ours, ...single.filter((r) => !r.own)], group,
    rivals: addUp(single.filter((r) => !r.own), 'Konkurence celkem', month),
  }
}

/** Latest month: shops with both months. January to date: every shop with paired months. */
function addUp(rows: OrderRow[], name: string, month: string): OrderTotal | null {
  const both = rows.filter((r) => r.latest != null && r.yearAgo != null)
  if (!both.length) return null
  const sum = (xs: (number | null)[]): number => xs.reduce<number>((a, x) => a + (x ?? 0), 0)
  const withYtd = rows.filter((r) => r.ytd != null)
  const latest = sum(both.map((r) => r.latest)), yearAgo = sum(both.map((r) => r.yearAgo))
  const ytd = withYtd.length ? sum(withYtd.map((r) => r.ytd)) : null, ytdBefore = withYtd.length ? sum(withYtd.map((r) => r.ytdBefore)) : null
  return {
    shop: name, own: false, shops: both.length, last: month, latest, yearAgo, change: changePct(latest, yearAgo),
    ytd, ytdBefore, ytdChange: changePct(ytd, ytdBefore), ytdMonths: Math.max(0, ...withYtd.map((r) => r.ytdMonths)),
  }
}

// ---------- the full log ----------

export interface LogFilter { search: string; competitor: string; market: string; year: number | null }

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Newest first. The search ignores case and diacritics and looks at who, what, where and the source. */
export function filterLog(promos: Promo[], f: LogFilter): Promo[] {
  const words = fold(f.search).split(/\s+/).filter(Boolean)
  return promos.filter((p) => {
    if (f.competitor && p.competitor !== f.competitor) return false
    if (f.market && p.market !== f.market) return false
    if (f.year != null && yearOf(p.from) !== f.year) return false
    if (!words.length) return true
    const hay = fold(`${p.competitor} ${p.what} ${p.channel} ${p.source} ${p.market}`)
    return words.every((w) => hay.includes(w))
  }).sort((a, b) => b.from.localeCompare(a.from) || byName(a.competitor, b.competitor))
}
