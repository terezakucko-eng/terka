import { describe, expect, it } from 'vitest'
import { easter } from '../src/lib/dates'
import { HOLIDAY_COUNTRIES, holidayLabel, holidayShortLabel, orthodoxEaster, publicHolidays } from '../src/lib/publicHolidays'

/** Days off of one country; a date with two holidays counts once. */
const dates = (year: number, country: string) => [...new Set(publicHolidays(year, [country]).map((h) => h.date))]
const on = (year: number, date: string, countries?: string[]) => publicHolidays(year, countries).filter((h) => h.date === date)

describe('Easter of both calendars', () => {
  it('knows the Western dates', () => {
    expect([2025, 2026, 2027].map(easter)).toEqual(['2025-04-20', '2026-04-05', '2027-03-28'])
  })

  it('knows the Orthodox dates', () => {
    expect([2025, 2026, 2027].map(orthodoxEaster)).toEqual(['2025-04-20', '2026-04-12', '2027-05-02'])
    expect(orthodoxEaster(2024)).toBe('2024-05-05')
  })
})

describe('public holidays', () => {
  it('lists the Czech days off of 2026', () => {
    expect(dates(2026, 'CZ')).toEqual([
      '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-01', '2026-05-08', '2026-07-05', '2026-07-06',
      '2026-09-28', '2026-10-28', '2026-11-17', '2026-12-24', '2026-12-25', '2026-12-26',
    ])
  })

  it('follows the Slovak changes: 1 September and 17 November are working days, 8 May and 15 September only in 2026', () => {
    expect(dates(2026, 'SK')).toEqual([
      '2026-01-01', '2026-01-06', '2026-04-03', '2026-04-06', '2026-05-01', '2026-07-05', '2026-08-29',
      '2026-11-01', '2026-12-24', '2026-12-25', '2026-12-26',
    ])
    expect(dates(2027, 'SK')).toEqual(expect.arrayContaining(['2027-05-08', '2027-09-15']))
    expect(dates(2027, 'SK')).not.toEqual(expect.arrayContaining(['2027-09-01']))
    expect(dates(2027, 'SK')).not.toEqual(expect.arrayContaining(['2027-11-17']))
    expect(dates(2027, 'SK')).not.toEqual(expect.arrayContaining(['2027-10-28']))
    expect(dates(2024, 'SK')).toContain('2024-11-17')
    expect(dates(2023, 'SK')).toContain('2023-09-01')
  })

  it('uses Orthodox Easter for Romania and Bulgaria', () => {
    expect(dates(2026, 'RO')).toEqual([
      '2026-01-01', '2026-01-02', '2026-01-06', '2026-01-07', '2026-01-24', '2026-04-10', '2026-04-12', '2026-04-13', '2026-05-01',
      '2026-05-31', '2026-06-01', '2026-08-15', '2026-11-30', '2026-12-01', '2026-12-25', '2026-12-26',
    ])
    expect(dates(2026, 'BG')).toEqual([
      '2026-01-01', '2026-03-03', '2026-04-10', '2026-04-11', '2026-04-12', '2026-04-13', '2026-05-01', '2026-05-06', '2026-05-24',
      '2026-09-06', '2026-09-22', '2026-12-24', '2026-12-25', '2026-12-26',
    ])
    // Children's Day and Whit Monday fall on the same day in 2026: two holidays, one date.
    expect(on(2026, '2026-06-01', ['RO']).map((h) => h.name)).toEqual(['Den dětí', 'Svatodušní pondělí (pravoslavné)'])
  })

  it('uses Western Easter for the rest, with the days each law names', () => {
    expect(dates(2027, 'HU')).toEqual([
      '2027-01-01', '2027-03-15', '2027-03-26', '2027-03-29', '2027-05-01', '2027-05-17', '2027-08-20', '2027-10-23', '2027-11-01',
      '2027-12-24', '2027-12-25', '2027-12-26',
    ])
    expect(dates(2025, 'HU')).not.toContain('2025-12-24')
    expect(dates(2026, 'SI')).toEqual([
      '2026-01-01', '2026-01-02', '2026-02-08', '2026-04-05', '2026-04-06', '2026-04-27', '2026-05-01', '2026-05-02', '2026-05-24',
      '2026-06-25', '2026-08-15', '2026-10-31', '2026-11-01', '2026-12-25', '2026-12-26',
    ])
    expect(dates(2026, 'HR')).toEqual([
      '2026-01-01', '2026-01-06', '2026-04-05', '2026-04-06', '2026-05-01', '2026-05-30', '2026-06-04', '2026-06-22', '2026-08-05',
      '2026-08-15', '2026-11-01', '2026-11-18', '2026-12-25', '2026-12-26',
    ])
  })

  it('puts the same day of several countries on one line', () => {
    expect(on(2026, '2026-01-01')).toEqual([{ date: '2026-01-01', name: 'Nový rok', countries: [...HOLIDAY_COUNTRIES] }])
    expect(holidayLabel(on(2026, '2026-01-01')[0])).toBe('Všude · Nový rok')
    expect(on(2026, '2026-11-01').map(holidayLabel)).toEqual(['SK, HU, SI, HR · Všech svatých'])
    expect(on(2026, '2026-12-26').map(holidayLabel)).toEqual(['CZ, SK, HU, RO, HR, BG · 2. svátek vánoční', 'SI · Den samostatnosti a jednoty'])
  })

  it('counts the countries where there is no room for more than three codes', () => {
    expect(on(2026, '2026-12-26').map(holidayShortLabel)).toEqual(['6 zemí · 2. svátek vánoční', 'SI · Den samostatnosti a jednoty'])
    expect(on(2026, '2026-12-24').map(holidayShortLabel)).toEqual(['4 země · Štědrý den'])
    expect(on(2026, '2026-12-25').map(holidayShortLabel)).toEqual(['Všude · 1. svátek vánoční'])
  })

  it('names the Orthodox days apart only when the two Easters differ', () => {
    expect(on(2026, '2026-04-13').map(holidayLabel)).toEqual(['RO, BG · Velikonoční pondělí (pravoslavné)'])
    expect(on(2025, '2025-04-21').map(holidayLabel)).toEqual(['Všude · Velikonoční pondělí'])
    expect(on(2025, '2025-04-18').map(holidayLabel)).toEqual(['CZ, SK, HU, RO, BG · Velký pátek'])
  })

  it('keeps only the countries asked for', () => {
    expect(on(2026, '2026-01-06', ['CZ', 'SK']).map(holidayLabel)).toEqual(['SK · Tři králové'])
    expect(on(2026, '2026-01-06', ['CZ'])).toEqual([])
    expect(publicHolidays(2026, [])).toEqual([])
    expect(publicHolidays(2026, ['AT'])).toEqual([])
  })

  it('comes sorted by date', () => {
    const all = publicHolidays(2027).map((h) => h.date)
    expect(all).toEqual([...all].sort())
    expect(all.every((d) => d.startsWith('2027-'))).toBe(true)
  })
})
