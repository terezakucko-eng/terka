import { addDays, easter, iso, type ISODate } from './dates'

/**
 * Public holidays (statutory non-working days) of the countries the shops sell in, worked out for any year.
 *
 * Only nationwide days named in each country's law. Not modelled: days off moved because a holiday fell on
 * a weekend (BG), working Saturdays swapped for bridge days (HU, BG) and one-off days off a government declares.
 * Easter Sunday and Whit Sunday are listed only where the law lists them (SI, HR, RO, BG).
 *
 * Checked in December 2026 against Wikipedia's "Public holidays in <country>" and:
 *   CZ  zákon č. 245/2000 Sb. (zakonyprolidi.cz)
 *   SK  zákon č. 241/1993 Z. z. as in force from 29 October 2026 (slov-lex.sk); 1 September, 28 October and
 *       17 November are state holidays but working days, 8 May and 15 September are working days in 2026 only (§ 4b)
 *   HU  Labour Code (2012. évi I. törvény) § 102; 24 December added by 2026. évi LXXII. törvény (njt.jog.gov.hu)
 *   RO  Codul muncii art. 139; 6 and 7 January added by Legea 52/2023
 *   SI  gov.si/en/topics/national-holidays
 *   HR  Zakon o blagdanima, spomendanima i neradnim danima (NN 110/2019)
 *   BG  gov.bg, "Bulgarian public holidays" (Labour Code art. 154)
 * Changes since 2024 carry their years; earlier years follow today's law and may differ in a day or two.
 */
export const HOLIDAY_COUNTRIES = ['CZ', 'SK', 'HU', 'RO', 'SI', 'HR', 'BG'] as const
export type HolidayCountry = (typeof HOLIDAY_COUNTRIES)[number]

export interface PublicHoliday {
  date: ISODate
  /** Czech name; the same day in several countries has one name. */
  name: string
  /** Countries with the day off, in the order of HOLIDAY_COUNTRIES. */
  countries: HolidayCountry[]
}

/** A country with the years the day applies in, when it has not been a day off all along. */
interface In {
  country: HolidayCountry
  from?: number
  until?: number
  except?: number[]
}

interface Rule {
  name: string
  /** [month, day] of a fixed date */
  on?: [number, number]
  /** days from Easter Sunday of the Western churches */
  easter?: number
  /** days from Orthodox Easter Sunday; `alone` is the name in years when the two Easters differ */
  orthodox?: number
  alone?: string
  where: readonly (HolidayCountry | In)[]
}

const ALL = HOLIDAY_COUNTRIES

const RULES: Rule[] = [
  { name: 'Nový rok', on: [1, 1], where: ALL },
  { name: 'Nový rok (2. den)', on: [1, 2], where: ['RO', 'SI'] },
  { name: 'Tři králové', on: [1, 6], where: ['SK', 'HR', { country: 'RO', from: 2024 }] },
  { name: 'Sv. Jan Křtitel', on: [1, 7], where: [{ country: 'RO', from: 2024 }] },
  { name: 'Den sjednocení knížectví', on: [1, 24], where: ['RO'] },
  { name: 'Prešerenův den', on: [2, 8], where: ['SI'] },
  { name: 'Den osvobození', on: [3, 3], where: ['BG'] },
  { name: 'Výročí revoluce 1848', on: [3, 15], where: ['HU'] },
  { name: 'Velký pátek', easter: -2, where: ['CZ', 'SK', 'HU'] },
  { name: 'Velikonoční neděle', easter: 0, where: ['SI', 'HR'] },
  { name: 'Velikonoční pondělí', easter: 1, where: ['CZ', 'SK', 'HU', 'SI', 'HR'] },
  { name: 'Velký pátek', alone: 'Velký pátek (pravoslavný)', orthodox: -2, where: ['RO', 'BG'] },
  { name: 'Bílá sobota', alone: 'Bílá sobota (pravoslavná)', orthodox: -1, where: ['BG'] },
  { name: 'Velikonoční neděle', alone: 'Velikonoční neděle (pravoslavná)', orthodox: 0, where: ['RO', 'BG'] },
  { name: 'Velikonoční pondělí', alone: 'Velikonoční pondělí (pravoslavné)', orthodox: 1, where: ['RO', 'BG'] },
  { name: 'Den odporu proti okupaci', on: [4, 27], where: ['SI'] },
  { name: 'Svátek práce', on: [5, 1], where: ALL },
  { name: 'Svátek práce (2. den)', on: [5, 2], where: ['SI'] },
  { name: 'Den sv. Jiří a armády', on: [5, 6], where: ['BG'] },
  { name: 'Den vítězství', on: [5, 8], where: ['CZ', { country: 'SK', except: [2026] }] },
  { name: 'Den Cyrila a Metoděje, písma a kultury', on: [5, 24], where: ['BG'] },
  { name: 'Den státnosti', on: [5, 30], where: ['HR'] },
  { name: 'Den dětí', on: [6, 1], where: ['RO'] },
  { name: 'Svatodušní neděle', easter: 49, where: ['SI'] },
  { name: 'Svatodušní pondělí', easter: 50, where: ['HU'] },
  { name: 'Svatodušní neděle', alone: 'Svatodušní neděle (pravoslavná)', orthodox: 49, where: ['RO'] },
  { name: 'Svatodušní pondělí', alone: 'Svatodušní pondělí (pravoslavné)', orthodox: 50, where: ['RO'] },
  { name: 'Boží tělo', easter: 60, where: ['HR'] },
  { name: 'Den antifašistického boje', on: [6, 22], where: ['HR'] },
  { name: 'Den státnosti', on: [6, 25], where: ['SI'] },
  { name: 'Cyril a Metoděj', on: [7, 5], where: ['CZ', 'SK'] },
  { name: 'Mistr Jan Hus', on: [7, 6], where: ['CZ'] },
  { name: 'Den vítězství a díkůvzdání vlasti', on: [8, 5], where: ['HR'] },
  { name: 'Nanebevzetí Panny Marie', on: [8, 15], where: ['RO', 'SI', 'HR'] },
  { name: 'Sv. Štěpán, založení státu', on: [8, 20], where: ['HU'] },
  { name: 'Výročí SNP', on: [8, 29], where: ['SK'] },
  { name: 'Den ústavy', on: [9, 1], where: [{ country: 'SK', until: 2023 }] },
  { name: 'Den sjednocení', on: [9, 6], where: ['BG'] },
  { name: 'Sedmibolestná Panna Maria', on: [9, 15], where: [{ country: 'SK', except: [2026] }] },
  { name: 'Den nezávislosti', on: [9, 22], where: ['BG'] },
  { name: 'Den české státnosti', on: [9, 28], where: ['CZ'] },
  { name: 'Výročí revoluce 1956', on: [10, 23], where: ['HU'] },
  { name: 'Vznik Československa', on: [10, 28], where: ['CZ'] },
  { name: 'Den reformace', on: [10, 31], where: ['SI'] },
  { name: 'Všech svatých', on: [11, 1], where: ['SK', 'HU', 'SI', 'HR'] },
  { name: 'Den boje za svobodu a demokracii', on: [11, 17], where: ['CZ', { country: 'SK', until: 2024 }] },
  { name: 'Den památky obětí vlastenecké války', on: [11, 18], where: ['HR'] },
  { name: 'Sv. Ondřej', on: [11, 30], where: ['RO'] },
  { name: 'Státní svátek Rumunska', on: [12, 1], where: ['RO'] },
  { name: 'Štědrý den', on: [12, 24], where: ['CZ', 'SK', 'BG', { country: 'HU', from: 2026 }] },
  { name: '1. svátek vánoční', on: [12, 25], where: ALL },
  { name: '2. svátek vánoční', on: [12, 26], where: ['CZ', 'SK', 'HU', 'RO', 'HR', 'BG'] },
  { name: 'Den samostatnosti a jednoty', on: [12, 26], where: ['SI'] },
]

/** Orthodox Easter Sunday in the civil calendar: Meeus's Julian algorithm plus the gap between the two calendars. */
export function orthodoxEaster(year: number): ISODate {
  const a = year % 4, b = year % 7, c = year % 19
  const d = (19 * c + 15) % 30
  const e = (2 * a + 4 * b - d + 34) % 7
  const month = Math.floor((d + e + 114) / 31)
  const day = ((d + e + 114) % 31) + 1
  const gap = Math.floor(year / 100) - Math.floor(year / 400) - 2
  return addDays(iso(year, month - 1, day), gap)
}

const applies = (w: HolidayCountry | In, year: number): HolidayCountry | null => {
  if (typeof w === 'string') return w
  const on = (w.from === undefined || year >= w.from) && (w.until === undefined || year <= w.until) && !w.except?.includes(year)
  return on ? w.country : null
}

/**
 * Public holidays of a year for the given countries, by date. The same day in several countries is one entry
 * listing them all; a day no asked country has is left out.
 */
export function publicHolidays(year: number, countries: readonly string[] = HOLIDAY_COUNTRIES): PublicHoliday[] {
  const western = easter(year)
  const eastern = orthodoxEaster(year)
  const byKey = new Map<string, PublicHoliday>()
  for (const rule of RULES) {
    const date = rule.on ? iso(year, rule.on[0] - 1, rule.on[1]) : rule.easter !== undefined ? addDays(western, rule.easter) : addDays(eastern, rule.orthodox ?? 0)
    const name = rule.orthodox !== undefined && eastern !== western ? rule.alone ?? rule.name : rule.name
    const here = rule.where.map((w) => applies(w, year)).filter((c): c is HolidayCountry => c !== null && countries.includes(c))
    if (!here.length) continue
    const key = `${date}|${name}`
    const known = byKey.get(key)
    if (known) known.countries = HOLIDAY_COUNTRIES.filter((c) => known.countries.includes(c) || here.includes(c))
    else byKey.set(key, { date, name, countries: HOLIDAY_COUNTRIES.filter((c) => here.includes(c)) })
  }
  return [...byKey.values()].sort((a, b) => a.date.localeCompare(b.date) || b.countries.length - a.countries.length || a.name.localeCompare(b.name, 'cs'))
}

/** 'SK, HU', or 'Všude' when all seven countries have the day off. */
export const holidayWhere = (h: PublicHoliday): string => (h.countries.length === HOLIDAY_COUNTRIES.length ? 'Všude' : h.countries.join(', '))

/** 'SK, HU · Všech svatých' */
export const holidayLabel = (h: PublicHoliday): string => `${holidayWhere(h)} · ${h.name}`

/** For a tight place: more than three countries are counted ('4 země · Štědrý den'), so the name still fits. */
export function holidayShortLabel(h: PublicHoliday): string {
  const n = h.countries.length
  return n <= 3 || n === HOLIDAY_COUNTRIES.length ? holidayLabel(h) : `${n} ${n < 5 ? 'země' : 'zemí'} · ${h.name}`
}
