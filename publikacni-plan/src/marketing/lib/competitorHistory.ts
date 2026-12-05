import { daysInMonth, diffDays, iso, parseDate, yearOf, type ISODate } from './dates'
import { type CompetitorAction } from './model'
import { norm } from './parse'

/**
 * The older competitor spreadsheets, read into typed rows. The sheets were filled by hand over the years, so the
 * parsers take what they can read, leave the rest out and say how much that was. Nothing here writes anywhere.
 */

/** One thing a competitor was seen doing: a row written in the plan, or one cell of the older tracking sheet. */
export interface Promo {
  from: ISODate
  to: ISODate
  competitor: string
  /** Country code such as 'CZ'; '' when it cannot be told. */
  market: string
  channel: string
  what: string
  /** Deepest discount the text names, in percent; null when it names none. */
  discount: number | null
  origin: 'manual' | 'history'
  /** Where the row comes from, in words a person can check. */
  source: string
  link: string
}

export interface GridReport {
  tab: string
  /** False when the sheet no longer has a 'Datum' header to hold on to. */
  found: boolean
  /** Rows under the header that hold anything at all. */
  rows: number
  promos: number
  /** Rows left out because their date cannot be read. */
  noDate: number
  /** Dates written without a year; the year comes from the rows around them. */
  yearGuessed: number
  /** Dates whose year was a slip (a January row still carrying the old year), put right from the row above. */
  yearFixed: number
}

const TLD_MARKET: Record<string, string> = { cz: 'CZ', sk: 'SK', hu: 'HU', ro: 'RO', si: 'SI', hr: 'HR', bg: 'BG', pl: 'PL', at: 'AT', de: 'DE' }

/** 'shop.cz' → 'CZ'; names without a country domain give ''. */
export function marketOf(name: string): string {
  const m = /\.([a-z]{2})(?![a-z0-9-])/i.exec(name)
  return m ? TLD_MARKET[m[1].toLowerCase()] ?? '' : ''
}

const slug = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

/** True when the name belongs to one of our own brands ('Růžový slon' matches 'ruzovyslon.cz'). */
export function isOwnBrand(name: string, brands: string[]): boolean {
  const n = slug(name)
  return brands.some((b) => slug(b).length >= 3 && n.includes(slug(b)))
}

const PERCENT = /(?<![\d.,])(\d{1,2}(?:[.,]\d+)?)\s*%(?!\s*(?:spokojen|bavln|z[aá]ruk))/gi

/** The deepest discount a text names: 'až -50 %' → 50, 'sleva 20%, výprodej až 65 %' → 65. Amounts in crowns are not a depth. */
export function discountDepth(text: string): number | null {
  let best: number | null = null
  for (const m of text.matchAll(PERCENT)) {
    const n = Number(m[1].replace(',', '.'))
    if (n > 0 && (best == null || n > best)) best = n
  }
  return best
}

interface DayMonth { d: number; m: number; y: number | null }

const DATE_TOKEN = /(\d{1,2})\s*\.+\s*(\d{1,2})(?:\s*\.+\s*(\d{4})(?!\d))?\.?/g

function tokens(s: string): { at: number; end: number; date: DayMonth }[] {
  const out: { at: number; end: number; date: DayMonth }[] = []
  for (const m of s.matchAll(DATE_TOKEN)) {
    const d = Number(m[1]), mo = Number(m[2]), y = m[3] ? Number(m[3]) : null
    if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y ?? 2024, mo - 1)) continue
    out.push({ at: m.index, end: m.index + m[0].length, date: { d, m: mo, y } })
  }
  return out
}

const at = (date: DayMonth, year: number): ISODate => iso(year, date.m - 1, Math.min(date.d, daysInMonth(year, date.m - 1)))

export interface ReadDate { from: ISODate; to: ISODate; yearGuessed: boolean; yearFixed: boolean }

/**
 * A date as people typed it into the tracking sheet: '6. 9. 2023', '6.9.2023', 'Od 6. 9. 2023', 'Týden od …',
 * '6. 9. 2023 - 10. 9.', and '6. 9.' or '6. 9' with no year at all. `near` is the date of a neighbouring row:
 * it lends its year to a date without one and exposes a year that is a slip (a January row still dated last year).
 */
export function readPromoDate(raw: unknown, near: ISODate | null): ReadDate | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const s = raw.trim()
  const plain = parseDate(s)
  if (plain && !/^\d{1,2}\s*\./.test(s)) return { from: plain, to: plain, yearGuessed: false, yearFixed: false }
  const found = tokens(s)
  if (!found.length) return null
  const first = found[0].date
  // Only a dash, 'až' or 'do' between two dates makes them a range; a list of dates keeps the first one.
  const second = found[1] && /^\s*(?:[-–—]|až|do)\s*$/i.test(s.slice(found[0].end, found[1].at)) ? found[1].date : null
  let year: number
  let yearGuessed = false
  let shift = 0
  if (first.y != null) {
    year = first.y
    if (near) {
      const gap = diffDays(near, at(first, year))
      const step = gap < -200 ? 1 : gap > 200 ? -1 : 0
      const again = step ? diffDays(near, at(first, year + step)) : 0
      if (step && again >= -14 && again <= 60) shift = step
    }
    year += shift
  } else if (second?.y != null) {
    // '27. 12. – 2. 1. 2022': the year is written once, at the end.
    year = at(first, second.y) > at(second, second.y) ? second.y - 1 : second.y
  } else {
    if (!near) return null
    year = yearOf(near)
    const gap = diffDays(near, at(first, year))
    if (gap < -180) year += 1
    else if (gap > 180) year -= 1
    yearGuessed = true
  }
  const from = at(first, year)
  let to = from
  if (second) {
    to = at(second, second.y != null ? second.y + shift : year)
    if (to < from) to = second.y == null ? at(second, year + 1) : from
  }
  return { from, to, yearGuessed, yearFixed: shift !== 0 }
}

const tidy = (s: unknown): string => (typeof s === 'string' ? s : '').replace(/\s+/g, ' ').trim()

/** 'SOCIÁLNÍ SÍTĚ (zatím jen Instagram)' → 'Sociální sítě' */
function channelFromTitle(title: string): string {
  const t = tidy(title.replace(/\([^)]*\)?/g, ' '))
  return t && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t
}

/** A cell that only says "nothing": empty, a dash, a question mark. */
const isBlank = (s: string): boolean => /^[\s\-–—?.x×]*$/i.test(s)

/**
 * One tab of the tracking sheet: a 'Datum' column followed by one column per competitor, each cell saying in free
 * text what that competitor ran on that date. A tab may hold several such blocks side by side, each with a merged
 * title above it (banners, social networks, newsletters); the title becomes the channel.
 */
export function parsePromoGrid(matrix: string[][], opts: { tab: string; channel: string; source: string }): { promos: Promo[]; report: GridReport } {
  const report: GridReport = { tab: opts.tab, found: false, rows: 0, promos: 0, noDate: 0, yearGuessed: 0, yearFixed: 0 }
  const promos: Promo[] = []
  const headerRow = matrix.findIndex((r) => r.some((c) => norm(c) === 'datum'))
  if (headerRow < 0) return { promos, report }
  const header = matrix[headerRow]
  const body = matrix.slice(headerRow + 1)

  for (let c = 0; c < header.length; c++) {
    if (norm(header[c]) !== 'datum') continue
    const cols: { col: number; name: string }[] = []
    for (let k = c + 1; k < header.length && norm(header[k]) !== '' && norm(header[k]) !== 'datum'; k++) cols.push({ col: k, name: tidy(header[k]) })
    if (!cols.length) continue
    report.found = true
    const last = cols[cols.length - 1].col
    let title = ''
    for (let r = headerRow - 1; r >= 0 && !title; r--) title = (matrix[r] ?? []).slice(c, last + 1).map(tidy).find(Boolean) ?? ''
    const channel = channelFromTitle(title) || opts.channel

    // A date without a year at the very top borrows the year from the first row below that has one.
    let near: ISODate | null = null
    for (const row of body) {
      const d = readPromoDate(row[c], null)
      if (d) { near = d.from; break }
    }
    for (const row of body) {
      const cells = cols.map((k) => ({ ...k, text: (row[k.col] ?? '').trim() })).filter((k) => !isBlank(k.text))
      const rawDate = (row[c] ?? '').trim()
      if (!rawDate && !cells.length) continue
      report.rows++
      const date = readPromoDate(rawDate, near)
      if (!date) { if (cells.length) report.noDate++; continue }
      near = date.from
      if (date.yearGuessed) report.yearGuessed++
      if (date.yearFixed) report.yearFixed++
      for (const cell of cells) {
        promos.push({
          from: date.from, to: date.to, competitor: cell.name, market: marketOf(cell.name), channel, what: cell.text.replace(/\s*\n\s*/g, ' ').replace(/[ \t]+/g, ' '),
          discount: discountDepth(cell.text), origin: 'history', source: opts.source, link: '',
        })
      }
    }
  }
  report.promos = promos.length
  return { promos, report }
}

/** Rows people wrote into the plan's own sheet, in the same shape as the history. */
export function manualPromos(actions: CompetitorAction[]): Promo[] {
  return actions.map((a) => {
    const what = [a.what, a.mechanics].map(tidy).filter(Boolean).join(' · ')
    const detail = [a.source && norm(a.source) !== 'ručně' ? a.source : '', a.confidence ? `jistota ${a.confidence}` : ''].filter(Boolean).join(', ')
    return {
      from: a.from, to: a.to, competitor: tidy(a.competitor), market: tidy(a.country).toUpperCase() || marketOf(a.competitor), channel: a.channel, what,
      discount: discountDepth(`${a.mechanics} ${a.what}`), origin: 'manual' as const, source: `Ručně v plánu${detail ? ` (${detail})` : ''}`, link: a.link,
    }
  })
}

export interface SovPoint {
  /** 'YYYY-MM' */
  month: string
  market: string
  brand: string
  /** Share of voice in percent; null when the sheet has no readable number for that month. */
  share: number | null
}

export interface SovReport {
  tab: string
  found: boolean
  rows: number
  months: number
  /** Rows left out: no readable month, or a month that is already there. */
  skipped: number
  brands: number
}

function monthKeyOf(raw: string): string | null {
  const s = raw.trim()
  let m = /^(\d{4})[-/.](\d{1,2})$/.exec(s)
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[1]}-${m[2].padStart(2, '0')}`
  m = /^(\d{1,2})\s*[/.]\s*(\d{4})$/.exec(s)
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return `${m[2]}-${m[1].padStart(2, '0')}`
  const d = parseDate(s)
  return d ? d.slice(0, 7) : null
}

/** '61,5%' → 61.5. Anything that is not a plain number (an empty cell, '#DIV/0!') is missing, never zero. */
function share(raw: string | undefined): number | null {
  const m = /^(-?\d+(?:[.,]\d+)?)\s*%?$/.exec((raw ?? '').trim())
  if (!m) return null
  const n = Number(m[1].replace(',', '.'))
  return n >= 0 && n <= 100 ? n : null
}

/**
 * One market's tab of the share-of-voice sheet: a 'Měsíc' column ('2024-01') and, among others, one '<brand> SoV'
 * column per brand with its share in percent. The index and total columns beside them are not needed.
 */
export function parseShareOfVoice(matrix: string[][], opts: { tab: string; market: string }): { points: SovPoint[]; report: SovReport } {
  const report: SovReport = { tab: opts.tab, found: false, rows: 0, months: 0, skipped: 0, brands: 0 }
  const points: SovPoint[] = []
  const headerRow = matrix.findIndex((r) => r.some((c) => norm(c) === 'měsíc' || norm(c) === 'mesic'))
  if (headerRow < 0) return { points, report }
  const header = matrix[headerRow]
  const monthCol = header.findIndex((c) => norm(c) === 'měsíc' || norm(c) === 'mesic')
  const brands: { col: number; brand: string }[] = []
  header.forEach((h, col) => {
    const m = /^(.*\S)\s+sov$/i.exec(tidy(h))
    if (m) brands.push({ col, brand: m[1] })
  })
  if (!brands.length) return { points, report }
  report.found = true
  report.brands = brands.length
  const seen = new Set<string>()
  for (const row of matrix.slice(headerRow + 1)) {
    if (!row.some((c) => (c ?? '').trim() !== '')) continue
    report.rows++
    const month = monthKeyOf(row[monthCol] ?? '')
    if (!month || seen.has(month)) { report.skipped++; continue }
    const values = brands.map((b) => share(row[b.col]))
    // A month the sheet has prepared but not filled in yet is not a month of data.
    if (values.every((v) => v == null)) continue
    seen.add(month)
    brands.forEach((b, i) => points.push({ month, market: opts.market, brand: b.brand, share: values[i] }))
  }
  report.months = seen.size
  return { points, report }
}
