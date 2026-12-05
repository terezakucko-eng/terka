import { describe, expect, it } from 'vitest'
import { barLabel, holidayCountries, marketingBars, readPlanData, rivalBars, shownHolidays } from '../src/lib/calendarLayers'
import { EMPTY_FILTERS, type Filters } from '../src/lib/filters'
import { DEFAULT_LISTS } from '../src/lib/model'
import { exampleSeed, MemorySheets } from '../src/marketing/data/mockApi'
import { H, SHEET } from '../src/marketing/lib/model'

const TODAY = '2026-11-27'
const filters = (over: Partial<Filters> = {}): Filters => ({ ...EMPTY_FILTERS, ...over })

/** The example plan of the marketing tab: made-up activities around `TODAY`. */
const example = () => new MemorySheets(exampleSeed(TODAY))

describe('reading the marketing plan for the calendar layers', () => {
  it('reads activities, competitors and lists', async () => {
    const data = await readPlanData(example())
    expect(data.activities).toHaveLength(14)
    expect(data.competitors).toHaveLength(2)
    expect(data.lists.markets.find((m) => m.code === 'KS SK')).toMatchObject({ brand: 'Kondomshop', country: 'SK' })
  })

  it('never writes, not even an ID for a row typed by hand', async () => {
    const seed = exampleSeed(TODAY)
    const idColumn = seed[SHEET.activities][0].indexOf(H.id)
    seed[SHEET.activities][3][idColumn] = ''
    const api = new MemorySheets(seed)
    let writes = 0
    const update = api.updateValues.bind(api)
    api.updateValues = async (...args) => {
      writes++
      return update(...args)
    }
    const data = await readPlanData(api)
    expect(writes).toBe(0)
    expect(data.activities[2].id).toBe('radek-4')
    expect(api.sheets.get(SHEET.activities)![3][idColumn]).toBe('')
  })
})

describe('marketing plan layer', () => {
  it('shows what is meant to happen, with the channel and the name', async () => {
    const bars = marketingBars(await readPlanData(example()), filters(), TODAY, false)
    expect(bars).toHaveLength(13)
    expect(bars.some((b) => b.text.includes('zrušený'))).toBe(false)
    expect(bars[0]).toMatchObject({ id: 'U-01', kind: 'marketing', tag: 'TV Nova', dateFrom: '2026-10-06', dateTo: '2026-10-26' })
    expect(barLabel(bars[0])).toBe('TV Nova · Příklad: TV Nova, spot Podzimní akce')
  })

  it('keeps budgets to people with the finance access', async () => {
    const data = await readPlanData(example())
    const withMoney = marketingBars(data, filters(), TODAY, true)
    expect(withMoney[0].rows).toContainEqual(['Rozpočet', '1 800 000 Kč'])
    const without = JSON.stringify(marketingBars(data, filters(), TODAY, false))
    expect(without).not.toMatch(/Rozpočet|800|Kč/)
  })

  it('follows the brand, country and text filters of the calendar', async () => {
    const data = await readPlanData(example())
    const ids = (f: Filters) => marketingBars(data, f, TODAY, false).map((b) => b.id)
    expect(ids(filters({ brands: ['Kondomshop'] }))).toEqual(['U-06'])
    expect(ids(filters({ countries: ['HU'] }))).toEqual(['U-08'])
    expect(ids(filters({ brands: ['Růžový Slon'], countries: ['SK'] }))).toEqual(['U-02', 'U-03', 'U-08', 'U-09', 'U-13'])
    expect(ids(filters({ q: 'radio' }))).toEqual(['U-07'])
  })
})

describe('competition layer', () => {
  it('says who did what and with which discount', async () => {
    const bars = rivalBars(await readPlanData(example()), filters())
    expect(bars.map(barLabel)).toEqual(['eroticcity.cz · Příklad: výprodej skladu (slevy až 50 %)', 'superlove.sk · Příklad: doprava zdarma na víkend (doprava zdarma)'])
    expect(bars[0]).toMatchObject({ title: 'Příklad: výprodej skladu', rows: expect.arrayContaining([['Sleva / mechanika', 'slevy až 50 %']]) })
  })

  it('follows the country filter', async () => {
    const data = await readPlanData(example())
    expect(rivalBars(data, filters({ countries: ['SK'] })).map((b) => b.tag)).toEqual(['superlove.sk'])
    expect(rivalBars(data, filters({ brands: ['Kondomshop'] }))).toHaveLength(2)
  })
})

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
