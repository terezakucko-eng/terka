import { describe, expect, it } from 'vitest'
import { type OrderPoint, type Promo, type SovPoint } from '../../src/marketing/lib/competitorHistory'
import {
  changePct, discountCoverage, discountPeriods, filterLog, heatBounds, heatmap, heatStep, marketsOf, median, MIN_FOR_DEPTH, monthLabel, monthRange, monthsText, orderChart, orderMarkets, orderTable, OUR_GROUP, pct, profiles,
  shorten, sovChart, sovSlots, sovTable, summarize, windowSentence, windowStats, withOurGroup, yearsOf,
} from '../../src/marketing/lib/competitorReport'

// Made-up competitors and numbers throughout.

const promo = (competitor: string, from: string, discount: number | null = null, over: Partial<Promo> = {}): Promo => ({
  from, to: from, competitor, market: 'CZ', channel: 'Web', what: discount == null ? 'akce' : `sleva ${discount} %`, discount, origin: 'history', source: 'Tabulka', link: '', ...over,
})

/** The sentences use a non-breaking space before the percent sign. */
const plain = (s: string): string => s.replace(/\u00a0/g, ' ')

const TODAY = '2026-12-05'
const RECENT: Promo[] = [
  promo('A', '2026-11-20', 50), promo('A', '2026-11-28'), promo('B', '2026-11-10', 30), promo('B', '2026-09-20', 65),
  promo('A', '2025-11-25', 40), promo('C', '2025-12-10', 70), promo('C', '2025-12-20', 20), promo('B', '2024-12-15', 55),
]

describe('one window in words', () => {
  it('says who was the most active and how deep the discount went', () => {
    expect(plain(windowSentence(windowStats(RECENT, '2026-11-06', '2026-12-05')))).toBe('3 zápisy u 2 konkurentů. Nejaktivnější: A (2×). Nejhlubší sleva: až 50 % (A, 20. 11. 2026).')
  })
  it('names a tie as a tie', () => {
    expect(plain(windowSentence(windowStats(RECENT, '2026-09-07', '2026-12-05')))).toBe('4 zápisy u 2 konkurentů. Všichni mají stejně, každý 2×. Nejhlubší sleva: až 65 % (B, 20. 9. 2026).')
    const three = [...RECENT, promo('C', '2026-10-01')]
    expect(plain(windowSentence(windowStats(three, '2026-09-07', '2026-12-05')))).toBe('5 zápisů u 3 konkurentů. Nejvíc zápisů mají shodně A, B (každý 2×). Nejhlubší sleva: až 65 % (B, 20. 9. 2026).')
  })
  it('handles one record, one competitor and no discount', () => {
    expect(plain(windowSentence(windowStats(RECENT, '2025-11-06', '2025-12-05')))).toBe('1 zápis, A. Nejhlubší sleva: až 40 % (A, 25. 11. 2025).')
    expect(plain(windowSentence(windowStats(RECENT, '2025-12-06', '2026-01-16')))).toBe('2 zápisy, všechny u C. Nejhlubší sleva: až 70 % (C, 10. 12. 2025).')
    expect(windowSentence(windowStats([promo('A', '2026-01-05'), promo('B', '2026-01-06')], '2026-01-01', '2026-01-31'))).toBe('2 zápisy u 2 konkurentů. Všichni mají stejně, každý 1×. Slevu v procentech žádný zápis neuvádí.')
    expect(windowSentence(windowStats(RECENT, '2023-01-01', '2023-12-31'))).toBe('Žádný zápis.')
  })
  it('counts a promotion that runs into the window', () => {
    const s = windowStats([promo('A', '2026-10-28', 20, { to: '2026-11-08' })], '2026-11-06', '2026-12-05')
    expect(s).toMatchObject({ count: 1, competitors: 1, withDiscount: 1, top: { names: ['A'], count: 1 } })
  })
})

describe('the summary', () => {
  it('covers the last 30 and 90 days and the same days a year ago', () => {
    const s = summarize(RECENT, TODAY)
    expect(s.stale).toBe(false)
    expect(s.headline).toBe('Za posledních 30 dní máme 3 zápisy.')
    expect(s.lines.map((l) => [l.key, l.label, l.period, l.count])).toEqual([
      ['d30', 'Posledních 30 dní', '6. 11. – 5. 12. 2026', 3],
      ['d30-year-ago', 'Stejných 30 dní loni', '6. 11. – 5. 12. 2025', 1],
      ['d90', 'Posledních 90 dní', '7. 9. – 5. 12. 2026', 4],
      ['d90-year-ago', 'Stejných 90 dní loni', '7. 9. – 5. 12. 2025', 1],
    ])
    expect(plain(s.lines[0].text)).toContain('Nejaktivnější: A (2×)')
  })
  it('warns about what competitors ran in the coming six weeks in earlier years', () => {
    const { ahead } = summarize(RECENT, TODAY)
    expect(ahead.period).toBe('6. 12. 2026 – 16. 1. 2027')
    expect(ahead.years.map((y) => [y.label, y.period, y.count])).toEqual([['Loni', '6. 12. 2025 – 16. 1. 2026', 2], ['Předloni', '6. 12. 2024 – 16. 1. 2025', 1]])
    expect(ahead.years[0].examples.map((p) => p.discount)).toEqual([70, 20])
    expect(plain(ahead.text)).toBe('Ve stejných šesti týdnech měla konkurence v minulých letech zapsané akce, nejhlubší sleva byla až 70 % (C, 2025). Počítej s tím při plánování.')
  })
  it('says plainly when the records stop years ago', () => {
    const old = [promo('A', '2021-12-13', 45), promo('B', '2021-12-20', 60), promo('A', '2022-05-04', 15)]
    const s = summarize(old, TODAY)
    expect(s.stale).toBe(true)
    expect(s.headline).toBe('Poslední zápis je z 4. 5. 2022. Od té doby tu nic není, takže o posledních měsících report nic neříká.')
    expect(s.lines.every((l) => l.text === 'Žádný zápis.' && l.count === 0)).toBe(true)
    // Last year is always said, also when empty; older years only when they hold something.
    expect(s.ahead.years.map((y) => [y.label, y.count])).toEqual([['Loni', 0], ['Před 5 lety', 2]])
    expect(plain(s.ahead.text)).toContain('až 60 % (B, 2021)')
  })
  it('has something honest to say about no records at all', () => {
    const s = summarize([], TODAY)
    expect(s.headline).toBe('Zatím tu není žádný zápis o akcích konkurence.')
    expect(s.lines.map((l) => l.text)).toEqual(['Žádný zápis.', 'Žádný zápis.', 'Žádný zápis.', 'Žádný zápis.'])
    expect(s.ahead.years).toHaveLength(1)
    expect(s.ahead.text).toBe('Ze stejných šesti týdnů v minulých letech nemáme žádný zápis.')
    expect(summarize([promo('A', '2027-02-01')], TODAY).headline).toBe('Všechny zápisy mají datum v budoucnosti, zpětně zatím není co shrnout.')
    expect(summarize([promo('A', '2026-10-01')], TODAY).headline).toBe('Za posledních 30 dní nemáme žádný zápis, poslední je z 1. 10. 2026.')
  })
})

describe('who we watch', () => {
  const rows = [
    promo('A', '2024-11-20', 40), promo('A', '2024-12-02', 20), promo('A', '2025-11-18', 60), promo('A', '2025-03-03'),
    promo('B', '2025-06-01', 10, { market: 'SK' }), promo('b', '2025-07-01', null, { market: '' }),
  ]
  const list = profiles(rows, [{ name: 'A', country: 'cz' }, { name: 'Z', country: 'SK' }])

  it('gives one line per competitor, the most recorded first', () => {
    expect(list.map((p) => [p.name, p.total, p.watched])).toEqual([['A', 4, true], ['B', 2, false], ['Z', 0, true]])
  })
  it('works out years, median discount, usual months and the last record', () => {
    const a = list[0]
    expect([...a.perYear]).toEqual([[2024, 2], [2025, 2]])
    expect(a.medianDiscount).toBe(40)
    expect(a.withDiscount).toBe(3)
    // November has a record in both years; December and March in one of two, which is half.
    expect(a.usualMonths).toEqual([2, 10, 11])
    expect(a.last?.from).toBe('2025-11-18')
    expect(a.markets).toEqual(['CZ'])
  })
  it('shows a watched competitor without records as such', () => {
    expect(list[2]).toMatchObject({ total: 0, medianDiscount: null, usualMonths: [], last: null, markets: ['SK'] })
    expect(list[1].markets).toEqual(['SK'])
  })
  it('writes months as ranges', () => {
    expect(monthsText([0, 1, 2, 10, 11])).toBe('led–bře, lis–pro')
    expect(monthsText([5])).toBe('čvn')
    expect(monthsText([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])).toBe('celý rok')
    expect(monthsText([])).toBe('')
  })
})

describe('the calendar heat map', () => {
  const rows = [
    promo('A', '2025-11-03', 30), promo('A', '2025-11-17', 70, { channel: 'Newsletter' }), promo('A', '2025-11-24', null, { channel: 'Newsletter' }),
    promo('B', '2025-11-28', null, { to: '2025-12-05', channel: '' }), promo('A', '2024-11-01', 90),
  ]
  it('counts records in the month they start in', () => {
    const { rows: out, max } = heatmap(rows, 2025)
    expect(max).toBe(3)
    expect(out.map((r) => [r.name, r.total, r.deepest])).toEqual([['A', 3, 70], ['B', 1, null]])
    expect(out[0].cells[10]).toEqual({ count: 3, deepest: 70, channels: [['Newsletter', 2], ['Web', 1]] })
    expect(out[1].cells[10]).toEqual({ count: 1, deepest: null, channels: [['kanál neuveden', 1]] })
    expect(out[1].cells[11].count).toBe(0)
    expect(heatmap(rows, 2023)).toEqual({ rows: [], max: 0 })
  })
  it('splits counts into at most five colour steps', () => {
    expect(heatBounds(0)).toEqual([])
    expect(heatBounds(4)).toEqual([1, 2, 3, 4])
    expect(heatBounds(5)).toEqual([1, 2, 3, 4, 5])
    expect(heatBounds(6)).toEqual([2, 4, 6])
    expect(heatBounds(14)).toEqual([3, 6, 9, 12, 15])
    const b = heatBounds(14)
    expect([0, 1, 3, 4, 7, 14].map((n) => heatStep(n, b))).toEqual([0, 1, 1, 2, 3, 5])
    expect(heatStep(99, b)).toBe(5)
  })
})

describe('discount depth over time', () => {
  const rows = [
    promo('A', '2022-01-10', 20), promo('A', '2022-02-10', 30), promo('B', '2022-03-10', 70), promo('B', '2022-05-10'),
    promo('A', '2024-08-01', 15), promo('B', '2024-12-01', 55),
  ]
  it('gives every year, the empty ones too, and no median from a handful', () => {
    expect(discountPeriods(rows, 'year')).toEqual([
      { key: '2022', label: '2022', records: 4, withDiscount: 3, median: 30, max: 70 },
      { key: '2023', label: '2023', records: 0, withDiscount: 0, median: null, max: null },
      { key: '2024', label: '2024', records: 2, withDiscount: 2, median: null, max: 55 },
    ])
  })
  it('splits into quarters', () => {
    const q = discountPeriods(rows, 'quarter')
    expect(q).toHaveLength(12)
    expect(q[0]).toMatchObject({ label: '2022 Q1', records: 3, median: 30, max: 70 })
    expect(q[1]).toMatchObject({ label: '2022 Q2', records: 1, withDiscount: 0, median: null, max: null })
    expect(q[11]).toMatchObject({ label: '2024 Q4', records: 1, max: 55 })
    expect(discountPeriods([], 'year')).toEqual([])
  })
  it('knows when there is too little to say anything', () => {
    expect(discountCoverage(rows)).toEqual({ records: 6, withDiscount: 5, enough: false })
    expect(discountCoverage(Array.from({ length: MIN_FOR_DEPTH }, (_, i) => promo('A', '2022-01-10', 10 + i))).enough).toBe(true)
  })
})

describe('share of voice', () => {
  const point = (month: string, brand: string, share: number | null, market = 'CZ'): SovPoint => ({ month, market, brand, share })
  const isOwn = (b: string) => b === 'Náš obchod' || b === 'Náš druhý obchod'
  const POINTS: SovPoint[] = [
    ...['2025-10', '2025-11', '2026-01', '2026-10', '2026-11'].flatMap((m, i) => [
      point(m, 'Náš obchod', 60 + i), point(m, 'Náš druhý obchod', 4), point(m, 'Konkurent A', 20 - i), point(m, 'Konkurent B', 10),
      point(m, 'Konkurent C', 2), point(m, 'Konkurent D', i === 4 ? null : 1),
    ]),
    point('2026-11', 'Náš obchod', 50, 'SK'), point('2026-11', 'Konkurent B', 30, 'SK'), point('2026-11', 'Konkurent E', 20, 'SK'),
  ]

  it('draws our brand, the bigger competitors and the small ones together', () => {
    const c = sovChart(POINTS, 'CZ', isOwn)
    expect(c.months).toEqual(monthRange('2025-10', '2026-11'))
    expect(c.months).toHaveLength(14)
    expect(c.hero).toMatchObject({ key: 'Náš obchod', own: true })
    expect(c.others.map((s) => s.key)).toEqual(['Konkurent A', 'Konkurent B', 'Náš druhý obchod'])
    expect(c.rest).toMatchObject({ key: '__rest', label: 'Ostatní (2)', folded: ['Konkurent C', 'Konkurent D'] })
    // The small ones are summed where they have a value.
    expect(c.rest!.values[0]).toBe(3)
    expect(c.rest!.values[13]).toBe(2)
  })
  it('leaves a month the sheet skips as a gap', () => {
    const c = sovChart(POINTS, 'CZ', isOwn)
    expect(c.hero!.values.slice(0, 4)).toEqual([60, 61, null, 62])
    expect(c.rest!.values[2]).toBeNull()
    expect(sovChart(POINTS, 'HU', isOwn)).toEqual({ months: [], hero: null, others: [], rest: null })
  })
  it('folds lines that may not have a colour, and names a single small brand', () => {
    const c = sovChart(POINTS, 'CZ', isOwn, (b) => b === 'Konkurent A')
    expect(c.others.map((s) => s.key)).toEqual(['Konkurent A'])
    expect(c.rest).toMatchObject({ label: 'Ostatní (4)', folded: ['Konkurent B', 'Náš druhý obchod', 'Konkurent C', 'Konkurent D'] })
    expect(c.rest!.values[0]).toBe(17)
    const one = sovChart([point('2026-01', 'Náš obchod', 90), point('2026-01', 'Konkurent A', 8), point('2026-01', 'Konkurent C', 2)], 'CZ', isOwn)
    expect(one.rest).toMatchObject({ key: '__rest', label: 'Konkurent C', folded: ['Konkurent C'] })
  })
  it('keeps a brand in the same colour slot in every market', () => {
    const slots = sovSlots(POINTS, isOwn, 5)
    expect([...slots]).toEqual([['Konkurent A', 0], ['Konkurent B', 1], ['Náš druhý obchod', 2], ['Konkurent E', 3]])
    expect([...sovSlots(POINTS, isOwn, 2).keys()]).toEqual(['Konkurent A', 'Konkurent B'])
  })
  it('puts the latest month next to the same month a year earlier', () => {
    const t = sovTable(POINTS, 'CZ', isOwn)
    expect([t.month, t.yearAgo]).toEqual(['2026-11', '2025-11'])
    expect(t.rows[0]).toEqual({ brand: 'Náš obchod', own: true, latest: 64, yearAgo: 61, change: 3 })
    expect(t.rows.find((r) => r.brand === 'Konkurent A')).toMatchObject({ latest: 16, yearAgo: 19, change: -3 })
    expect(t.rows.find((r) => r.brand === 'Konkurent D')).toMatchObject({ latest: null, yearAgo: 1, change: null })
    expect(sovTable(POINTS, 'SK', isOwn)).toMatchObject({ month: '2026-11', yearAgo: null })
    expect(sovTable(POINTS, 'HU', isOwn)).toEqual({ month: null, yearAgo: null, rows: [] })
    expect(monthLabel('2026-11')).toBe('lis 2026')
  })
})

describe('the full log', () => {
  const rows = [
    promo('konkurent-a.cz', '2022-03-01', 50, { what: 'Velký výprodej skladu' }), promo('konkurent-b.sk', '2022-04-01', null, { market: 'SK', what: 'doprava zdarma' }),
    promo('konkurent-a.cz', '2026-11-20', 60, { what: 'Black Friday', origin: 'manual', source: 'Ručně v plánu', channel: 'Newsletter' }),
  ]
  const all = { search: '', competitor: '', market: '', year: null }

  it('lists the newest first and filters by who, where and when', () => {
    expect(filterLog(rows, all).map((p) => p.from)).toEqual(['2026-11-20', '2022-04-01', '2022-03-01'])
    expect(filterLog(rows, { ...all, competitor: 'konkurent-a.cz' })).toHaveLength(2)
    expect(filterLog(rows, { ...all, market: 'SK' }).map((p) => p.what)).toEqual(['doprava zdarma'])
    expect(filterLog(rows, { ...all, year: 2022 })).toHaveLength(2)
    expect(filterLog(rows, { ...all, year: 2022, market: 'CZ', competitor: 'konkurent-b.sk' })).toEqual([])
  })
  it('searches without minding case and diacritics', () => {
    expect(filterLog(rows, { ...all, search: 'vyprodej SKLADU' }).map((p) => p.from)).toEqual(['2022-03-01'])
    expect(filterLog(rows, { ...all, search: 'rucne newsletter' }).map((p) => p.from)).toEqual(['2026-11-20'])
    expect(filterLog(rows, { ...all, search: 'nic takového' })).toEqual([])
  })
})

describe('small helpers', () => {
  it('formats and counts', () => {
    expect(plain(pct(12.5))).toBe('12,5 %')
    expect(median([5, 1, 3])).toBe(3)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBeNull()
    expect(marketsOf([promo('A', '2022-01-01', null, { market: 'SK' }), promo('B', '2022-01-01'), promo('C', '2022-01-01', null, { market: '' })])).toEqual(['CZ', 'SK'])
    expect(yearsOf([promo('A', '2024-05-01'), promo('A', '2021-05-01'), promo('B', '2024-01-01')])).toEqual([2021, 2024])
  })
  it('cuts a long text at a word', () => {
    expect(shorten('krátký text')).toBe('krátký text')
    const cut = shorten('velký výprodej všeho možného zboží na skladě, doprava zdarma a dárek ke každé objednávce nad tisíc korun', 40)
    expect(cut.endsWith('…')).toBe(true)
    expect(cut.length).toBeLessThanOrEqual(41)
    expect(cut).toBe('velký výprodej všeho možného zboží na…')
  })
})

describe('orders of the e-shops', () => {
  const own = (shop: string) => shop.startsWith('ruzovyslon')
  const o = (shop: string, month: string, orders: number, market = 'CZ'): OrderPoint => ({ shop, month, orders, market })
  // two years of a made-up market: ours grows, A shrinks, B stopped being tracked, C has a gap
  const points: OrderPoint[] = [
    ...['01', '02', '03'].flatMap((m, i) => [
      o('ruzovyslon.cz', `2025-${m}`, 1000 + i * 100), o('ruzovyslon.cz', `2026-${m}`, 1100 + i * 100),
      o('obchod-a.cz', `2025-${m}`, 2000), o('obchod-a.cz', `2026-${m}`, 1800),
      o('obchod-c.cz', `2025-${m}`, 100),
    ]),
    o('obchod-c.cz', '2026-01', 150), o('obchod-c.cz', '2026-03', 120),
    o('obchod-b.cz', '2025-01', 500),
    o('obchod-x.cz', '2023-05', 999),
    o('ruzovyslon.sk', '2026-03', 300, 'SK'),
  ]

  it('works out the change in percent, never against nothing', () => {
    expect(changePct(110, 100)).toBe(10)
    expect(changePct(90, 120)).toBe(-25)
    expect(changePct(1, 3)).toBe(-66.7)
    expect([changePct(null, 100), changePct(100, null), changePct(100, 0)]).toEqual([null, null, null])
  })

  it('compares the latest month and January to date with a year earlier, shop by shop', () => {
    const t = orderTable(points, 'CZ', own)
    expect([t.month, t.yearAgo, t.ytdMonths]).toEqual(['2026-03', '2025-03', 3])
    // ours first, then the others by the latest month
    expect(t.rows.map((r) => r.shop)).toEqual(['ruzovyslon.cz', 'obchod-a.cz', 'obchod-c.cz', 'obchod-b.cz'])
    expect(t.group).toBeNull()
    const ours = t.rows.find((r) => r.own)!
    expect([ours.latest, ours.yearAgo, ours.change]).toEqual([1300, 1200, 8.3])
    expect([ours.ytd, ours.ytdBefore, ours.ytdChange, ours.ytdMonths]).toEqual([3600, 3300, 9.1, 3])
    // a gap: January to date only counts the months both years have
    const c = t.rows.find((r) => r.shop === 'obchod-c.cz')!
    expect([c.ytd, c.ytdBefore, c.ytdChange, c.ytdMonths]).toEqual([270, 200, 35, 2])
    // no longer tracked: no numbers, but when it was last seen
    const b = t.rows.find((r) => r.shop === 'obchod-b.cz')!
    expect([b.latest, b.change, b.ytdChange, b.last]).toEqual([null, null, null, '2025-01'])
    // the competitors' total leaves us out and adds up only shops with both months
    expect(t.rivals).toMatchObject({ shops: 2, latest: 1800 + 120, yearAgo: 2000 + 100, ytd: 5400 + 270, ytdBefore: 6000 + 200 })
    expect(t.rivals!.change).toBe(changePct(1920, 2100))
  })

  it('has nothing to compare in a market without data', () => {
    expect(orderTable(points, 'HU', own)).toEqual({ month: null, yearAgo: null, ytdMonths: 0, rows: [], group: null, rivals: null })
    expect(orderMarkets(points)).toEqual(['CZ', 'SK'])
  })

  it('draws our shop as the hero and the biggest others, as counts or as the change against a year earlier', () => {
    const c = orderChart(points, 'CZ', own)
    expect(c.hero?.key).toBe('ruzovyslon.cz')
    expect(c.others.map((s) => s.key)).toEqual(['obchod-a.cz', 'obchod-x.cz', 'obchod-c.cz', 'obchod-b.cz'])
    expect(c.months[0]).toBe('2023-05')
    expect(c.months[c.months.length - 1]).toBe('2026-03')
    const y = orderChart(points, 'CZ', own, 'yoy')
    // only months with a year-earlier number to compare are drawn
    expect(y.months).toEqual(['2026-01', '2026-02', '2026-03'])
    expect(y.hero?.values).toEqual([10, 9.1, 8.3])
    expect(y.others.find((s) => s.key === 'obchod-c.cz')?.values).toEqual([50, null, 20])
    expect(y.others.map((s) => s.key)).not.toContain('obchod-b.cz')
  })

  describe('our group', () => {
    const ours = (shop: string) => /^(ruzovyslon|flagranti|kondomshop)\./.test(shop)
    // flagranti has no number in January, kondomshop only starts in December
    const group: OrderPoint[] = [
      ...['2025-11', '2025-12', '2026-01', '2026-02'].flatMap((m, i) => [o('ruzovyslon.cz', m, 100 + i * 10), o('obchod-a.cz', m, 80)]),
      o('flagranti.cz', '2025-11', 50), o('flagranti.cz', '2025-12', 50), o('flagranti.cz', '2026-02', 60),
      o('kondomshop.cz', '2025-12', 5), o('kondomshop.cz', '2026-01', 7), o('kondomshop.cz', '2026-02', 9),
      o('ruzovyslon.sk', '2026-02', 40, 'SK'), o('obchod-s.sk', '2026-02', 30, 'SK'),
    ]
    const sum = (points: OrderPoint[], market: string) => points.filter((p) => p.shop === OUR_GROUP && p.market === market).map((p) => [p.month, p.orders])

    it('adds up our shops per month, each from its first number, and leaves a month with a missing one empty', () => {
      const all = withOurGroup(group, ours)
      expect(sum(all, 'CZ')).toEqual([['2025-11', 150], ['2025-12', 165], ['2026-02', 199]])
      // one shop of ours in a country is no group
      expect(sum(all, 'SK')).toEqual([])
      const single = group.filter((p) => p.market === 'SK')
      expect(withOurGroup(single, ours)).toBe(single)
    })

    it('makes the group the hero and keeps our single shops out of the chart and out of the competitors', () => {
      const all = withOurGroup(group, ours)
      const c = orderChart(all, 'CZ', ours)
      expect(c.hero?.key).toBe(OUR_GROUP)
      expect(c.others.map((s) => s.key)).toEqual(['obchod-a.cz'])
      const t = orderTable(all, 'CZ', ours)
      expect(t.group).toMatchObject({ shop: OUR_GROUP, own: true, latest: 199, yearAgo: null })
      expect(t.rows.map((r) => r.shop)).toEqual(['ruzovyslon.cz', 'flagranti.cz', 'kondomshop.cz', 'obchod-a.cz'])
      expect(t.rows.map((r) => r.shop)).not.toContain(OUR_GROUP)
      expect(t.rivals).toBeNull() // nothing a year earlier to compare
    })
  })
})
