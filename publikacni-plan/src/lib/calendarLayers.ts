import { readMatrix, type SheetsApi, Table } from '../marketing/data/sheets'
import { type Activity, activityFromRow, CH, type CompetitorAction, competitorFromRow, H, type Lists as PlanLists, listsFromMatrix, marketByCode, SHEET, STATUS } from '../marketing/lib/model'
import { money as formatMoney } from '../marketing/lib/parse'
import { effectiveStatus } from '../marketing/lib/status'
import { formatRange, type ISODate } from './dates'
import { type Filters, hasDomainFilter } from './filters'
import { countriesOf, splitDomain } from './model'
import { HOLIDAY_COUNTRIES, type HolidayCountry, type PublicHoliday, publicHolidays } from './publicHolidays'

/** What the calendar layers take from the marketing plan's spreadsheet. */
export interface PlanData {
  activities: Activity[]
  competitors: CompetitorAction[]
  lists: PlanLists
}

/**
 * Reads the three sheets the layers need. Unlike the marketing plan's own store it never writes,
 * not even the IDs that store fills in for rows typed by hand.
 */
export async function readPlanData(api: SheetsApi): Promise<PlanData> {
  const matrix = await readMatrix(api, SHEET.lists)
  const activities = new Table(api, SHEET.activities, { used: H.name, verify: H.id })
  const competitors = new Table(api, SHEET.competitors, { used: CH.competitor, verify: CH.id })
  await Promise.all([activities.load(), competitors.load()])
  return {
    lists: listsFromMatrix(matrix),
    activities: activities.rows.flatMap((row) => {
      const a = activityFromRow(row)
      return a ? [{ ...a, id: a.id || `radek-${row.__row}` }] : []
    }),
    competitors: competitors.rows.flatMap((row) => {
      const c = competitorFromRow(row)
      return c ? [{ ...c, id: c.id || `radek-${row.__row}` }] : []
    }),
  }
}

/** One item of a read-only layer, shaped like a plan item so the same lane layout places it. */
export interface LayerBar {
  id: string
  kind: 'marketing' | 'konkurence'
  dateFrom: ISODate
  dateTo: ISODate
  /** Channel of an activity, or the competitor. */
  tag: string
  text: string
  /** Heading of the detail; its lines are caption and value. */
  title: string
  rows: [string, string][]
}

export const barLabel = (b: LayerBar): string => `${b.tag} · ${b.text}`

const norm = (s: string): string => s.toLocaleLowerCase('cs').normalize('NFD').replace(/\p{Diacritic}/gu, '')

const textMatch = (q: string, ...texts: string[]): boolean => {
  const needle = norm(q.trim())
  return needle === '' || texts.some((t) => norm(t).includes(needle))
}

const filled = (rows: [string, string][]): [string, string][] => rows.filter(([, value]) => value.trim() !== '')

/** The sheet names markets by code ('RS CZ'); its list of markets says which brand and country a code is. */
function marketsMatch(markets: string[], lists: PlanLists, f: Filters): boolean {
  if (!hasDomainFilter(f) || markets.length === 0) return true
  return markets.some((code) => {
    const market = marketByCode(lists, code)
    const country = (market?.country ?? code.slice(code.lastIndexOf(' ') + 1)).toUpperCase()
    const brandFits = f.brands.length === 0 || !market || f.brands.some((b) => norm(b) === norm(market.brand))
    return brandFits && (f.countries.length === 0 || f.countries.includes(country))
  })
}

/**
 * Activities of the marketing plan that are still meant to happen (not cancelled or deleted) and pass the
 * calendar's brand, country and text filters. The budget is included only for people who may see money.
 */
export function marketingBars(data: PlanData, f: Filters, today: ISODate, withMoney: boolean): LayerBar[] {
  return data.activities.flatMap((a): LayerBar[] => {
    const status = effectiveStatus(a, false, today)
    if (status === STATUS.deleted || status === STATUS.cancelled) return []
    if (!marketsMatch(a.markets, data.lists, f) || !textMatch(f.q, a.name, a.channel, a.theme, a.mechanics)) return []
    return [{
      id: a.id,
      kind: 'marketing',
      dateFrom: a.from,
      dateTo: a.to,
      tag: a.channel || 'Bez kanálu',
      text: a.name,
      title: a.name,
      rows: filled([
        ['Kanál', a.channel],
        ['Termín', formatRange(a.from, a.to)],
        ['Značka a země', a.markets.join(', ')],
        ['Stav', status],
        ['Typ', a.type],
        ['Téma nebo produkt', a.theme],
        ['Sleva / mechanika', a.mechanics],
        ...(withMoney ? [['Rozpočet', formatMoney(a.budget)] as [string, string]] : []),
      ]),
    }]
  })
}

/** What competitors did; the country filter applies, brands do not (a competitor belongs to no brand of ours). */
export function rivalBars(data: PlanData, f: Filters): LayerBar[] {
  return data.competitors.flatMap((c): LayerBar[] => {
    const country = c.country.trim().toUpperCase()
    if (f.countries.length > 0 && country !== '' && !f.countries.includes(country)) return []
    if (!textMatch(f.q, c.competitor, c.what, c.mechanics)) return []
    return [{
      id: c.id,
      kind: 'konkurence',
      dateFrom: c.from,
      dateTo: c.to,
      tag: c.competitor,
      text: [c.what, c.mechanics && `(${c.mechanics})`].filter(Boolean).join(' ') || 'akce',
      title: c.what || c.competitor,
      rows: filled([
        ['Konkurent', c.competitor],
        ['Termín', formatRange(c.from, c.to)],
        ['Země', c.country],
        ['Kanál', c.channel],
        ['Sleva / mechanika', c.mechanics],
      ]),
    }]
  })
}

/** Countries whose holidays the calendar shows: all of them, or those of the domains that pass the brand and country filter. */
export function holidayCountries(f: Filters, domains: string[]): HolidayCountry[] {
  if (!hasDomainFilter(f)) return [...HOLIDAY_COUNTRIES]
  const shown = countriesOf(domains.filter((d) => {
    const { brand, country } = splitDomain(d)
    return (f.brands.length === 0 || f.brands.includes(brand)) && (f.countries.length === 0 || f.countries.includes(country))
  }))
  return HOLIDAY_COUNTRIES.filter((c) => shown.includes(c))
}

/** Public holidays of a year as the calendar shows them under its filters. */
export function shownHolidays(year: number, f: Filters, domains: string[]): PublicHoliday[] {
  return publicHolidays(year, holidayCountries(f, domains)).filter((h) => textMatch(f.q, h.name))
}

/** What the read-only layers put on the calendar; null means the layer is off. */
export interface CalendarOverlay {
  /** Public holidays of a year. */
  holidays: ((year: number) => PublicHoliday[]) | null
  /** Countries the holidays are shown for, one lane each in the year timeline. */
  holidayCountries: HolidayCountry[]
  marketing: LayerBar[] | null
  rivals: LayerBar[] | null
}

export const NO_OVERLAY: CalendarOverlay = { holidays: null, holidayCountries: [], marketing: null, rivals: null }
