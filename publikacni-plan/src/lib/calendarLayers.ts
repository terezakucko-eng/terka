import { type Filters, hasDomainFilter } from './filters'
import { type Layers } from './layers'
import { countriesOf, splitDomain } from './model'
import { HOLIDAY_COUNTRIES, type HolidayCountry, type PublicHoliday, publicHolidays } from './publicHolidays'

const norm = (s: string): string => s.toLocaleLowerCase('cs').normalize('NFD').replace(/\p{Diacritic}/gu, '')

const textMatch = (q: string, ...texts: string[]): boolean => {
  const needle = norm(q.trim())
  return needle === '' || texts.some((t) => norm(t).includes(needle))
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

/** What the read-only layer of public holidays puts on the calendar; null means the layer is off. */
export interface CalendarOverlay {
  /** Public holidays of a year. */
  holidays: ((year: number) => PublicHoliday[]) | null
  /** Countries the holidays are shown for, one lane each in the year timeline. */
  holidayCountries: HolidayCountry[]
}

export const NO_OVERLAY: CalendarOverlay = { holidays: null, holidayCountries: [] }

/** The holidays under the calendar's own filters. */
export function calendarOverlay(layers: Layers, filters: Filters, domains: string[]): CalendarOverlay {
  if (!layers.svatky) return NO_OVERLAY
  return { holidays: (year) => shownHolidays(year, filters, domains), holidayCountries: holidayCountries(filters, domains) }
}
