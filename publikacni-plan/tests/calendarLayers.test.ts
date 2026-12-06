import { describe, expect, it } from 'vitest'
import { calendarOverlay, holidayCountries, NO_OVERLAY, shownHolidays } from '../src/lib/calendarLayers'
import { EMPTY_FILTERS, type Filters } from '../src/lib/filters'
import { DEFAULT_LAYERS } from '../src/lib/layers'
import { DEFAULT_LISTS } from '../src/lib/model'

const filters = (over: Partial<Filters> = {}): Filters => ({ ...EMPTY_FILTERS, ...over })

describe('public holidays under the calendar filters', () => {
  const domains = DEFAULT_LISTS.domains

  it('shows every country until a brand or a country is picked', () => {
    expect(holidayCountries(filters(), domains)).toEqual(['CZ', 'SK', 'HU', 'RO', 'SI', 'HR', 'BG'])
    expect(holidayCountries(filters({ brands: ['Kondomshop'] }), domains)).toEqual(['CZ', 'SK'])
    expect(holidayCountries(filters({ countries: ['BG', 'HU'] }), domains)).toEqual(['HU', 'BG'])
    expect(holidayCountries(filters({ brands: ['Flagranti'], countries: ['HU'] }), domains)).toEqual([])
  })

  it('lists only their holidays and follows the search', () => {
    const kondomshop = shownHolidays(2026, filters({ brands: ['Kondomshop'] }), domains)
    expect(kondomshop.every((h) => h.countries.every((c) => c === 'CZ' || c === 'SK'))).toBe(true)
    expect(kondomshop.map((h) => h.date)).toContain('2026-07-06')
    expect(shownHolidays(2026, filters({ q: 'vanocni' }), domains).map((h) => h.date)).toEqual(['2026-12-25', '2026-12-26'])
  })
})

describe('what the holiday layer puts on the calendar', () => {
  const domains = DEFAULT_LISTS.domains

  it('is empty while the layer is off', () => {
    expect(calendarOverlay(DEFAULT_LAYERS, filters(), domains)).toBe(NO_OVERLAY)
  })

  it('gives the holidays of a year and their countries under the filters', () => {
    const overlay = calendarOverlay({ ...DEFAULT_LAYERS, svatky: true }, filters({ countries: ['SK'] }), domains)
    expect(overlay.holidayCountries).toEqual(['SK'])
    expect(overlay.holidays?.(2026).map((h) => h.date)).toContain('2026-08-29')
  })
})
