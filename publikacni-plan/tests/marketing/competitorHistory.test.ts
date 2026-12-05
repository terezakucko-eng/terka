import { describe, expect, it } from 'vitest'
import { HISTORY_SHEETS, loadCompetitorHistory, ORDER_TABS, PROMO_TABS, sheetUrl, SOV_NOTES_TAB, SOV_TABS, type HistoryReader } from '../../src/marketing/data/competitorHistory'
import { demoHistoryReader } from '../../src/marketing/data/competitorHistoryDemo'
import { SheetError } from '../../src/marketing/data/sheets'
import { discountDepth, isOwnBrand, manualPromos, marketOf, orderCount, orderMonth, parseOrderTab, parsePromoGrid, parseShareOfVoice, readPromoDate } from '../../src/marketing/lib/competitorHistory'

// Every name, date and number in this file is made up; only the layouts copy the real sheets.

const OPTS = { tab: 'týdně', channel: 'Web', source: 'Tabulka, list „týdně“' }

/** Three blocks side by side under merged titles, the way the weekly tab is laid out. */
const WEEKLY: string[][] = [
  ['', 'Bannery na úvodní stránce', '', '', '', '', 'SOCIÁLNÍ SÍTĚ (zatím jen Instagram)', ''],
  ['Datum', 'konkurent-a.cz', 'konkurent-b.sk', 'ruzovyslon.cz', '', 'Datum', 'konkurent-a.cz', 'konkurent-b.sk'],
  ['20. 12. 2023', 'vánoční slevy až -50 %', '-', 'viz plán', '', '20. 12. 2023', 'soutěž o dárek', ''],
  ['27. 12.', 'výprodej\n až 70 %  na vše', 'doprava zdarma', '', '', '', '', ''],
  ['3. 1. 2023', 'novoroční sleva 20%', '', '', '', 'Od 3. 1. 2024', '', 'tipy na dárky'],
  ['', '', '', '', '', '', '', ''],
  ['někdy v lednu', 'něco bez data', '', '', '', '', '', ''],
  ['17. 1. 2024 - 23. 1.', '', '1+1 zdarma', '', '', '', '?', ''],
]

describe('discount depth in free text', () => {
  it('takes the deepest percentage the text names', () => {
    expect(discountDepth('výprodej až -50 %')).toBe(50)
    expect(discountDepth('sleva 20%, výprodej až 65 %')).toBe(65)
    expect(discountDepth('5-10% sleva na vše')).toBe(10)
    expect(discountDepth('kupón 12,5 % na další nákup')).toBe(12.5)
  })
  it('does not take other numbers for a discount', () => {
    expect(discountDepth('doprava zdarma nad 999 Kč')).toBeNull()
    expect(discountDepth('2 + 1 zdarma')).toBeNull()
    expect(discountDepth('100% bavlna, 100 % spokojenost')).toBeNull()
    expect(discountDepth('sleva 0 %')).toBeNull()
    expect(discountDepth('')).toBeNull()
  })
})

describe('dates as people typed them', () => {
  it('reads the usual spellings', () => {
    expect(readPromoDate('27. 9. 2023', null)?.from).toBe('2023-09-27')
    expect(readPromoDate('7.3.2024', null)?.from).toBe('2024-03-07')
    expect(readPromoDate('5..4.2024', null)?.from).toBe('2024-04-05')
    expect(readPromoDate('Od 29. 11. 2023', null)?.from).toBe('2023-11-29')
    expect(readPromoDate('Týden od 6. 12. 2023', null)?.from).toBe('2023-12-06')
    expect(readPromoDate('2024-02-14', null)?.from).toBe('2024-02-14')
  })
  it('reads a range, also when the year is written only once', () => {
    expect(readPromoDate('24. 11. 2023 - 28. 11.', null)).toMatchObject({ from: '2023-11-24', to: '2023-11-28', yearGuessed: false })
    expect(readPromoDate('27. 12. – 2. 1. 2024', null)).toMatchObject({ from: '2023-12-27', to: '2024-01-02' })
    expect(readPromoDate('27. 12. - 2. 1.', '2023-12-20')).toMatchObject({ from: '2023-12-27', to: '2024-01-02', yearGuessed: true })
  })
  it('borrows a missing year from the row next to it', () => {
    expect(readPromoDate('29. 3.', '2024-03-21')).toMatchObject({ from: '2024-03-29', yearGuessed: true, yearFixed: false })
    expect(readPromoDate('24. 5', '2024-05-16')?.from).toBe('2024-05-24')
    expect(readPromoDate('3. 1.', '2023-12-27')?.from).toBe('2024-01-03')
    expect(readPromoDate('29. 3.', null)).toBeNull()
  })
  it('puts right a January row that still carries last year', () => {
    expect(readPromoDate('3. 1. 2023', '2023-12-27')).toMatchObject({ from: '2024-01-03', yearFixed: true, yearGuessed: false })
    // A real jump back in time is left alone.
    expect(readPromoDate('3. 6. 2023', '2023-12-27')).toMatchObject({ from: '2023-06-03', yearFixed: false })
  })
  it('gives up on text that is not a date', () => {
    expect(readPromoDate('někdy v létě', '2024-06-01')).toBeNull()
    expect(readPromoDate('32. 13. 2024', null)).toBeNull()
    expect(readPromoDate('', '2024-06-01')).toBeNull()
    expect(readPromoDate(undefined, '2024-06-01')).toBeNull()
  })
})

describe('where a competitor sells and who is ours', () => {
  it('reads the market from the domain', () => {
    expect(marketOf('konkurent-a.cz')).toBe('CZ')
    expect(marketOf('konkurent-c.cz  Značka C')).toBe('CZ')
    expect(marketOf('www.konkurent-d.sk/akce')).toBe('SK')
    expect(marketOf('obchod.com')).toBe('')
    expect(marketOf('Značka bez domény')).toBe('')
  })
  it('knows our own brands', () => {
    const brands = ['Růžový slon', 'Kondomshop']
    expect(isOwnBrand('ruzovyslon.cz', brands)).toBe(true)
    expect(isOwnBrand('Růžový slon', brands)).toBe(true)
    expect(isOwnBrand('kondomshop.sk', brands)).toBe(true)
    expect(isOwnBrand('konkurent-a.cz', brands)).toBe(false)
    expect(isOwnBrand('cokoli', ['', 'ab'])).toBe(false)
  })
})

describe('the tracking sheet grid', () => {
  const { promos, report } = parsePromoGrid(WEEKLY, OPTS)

  it('reads every block and counts what it could not read', () => {
    expect(report).toEqual({ tab: 'týdně', found: true, rows: 7, promos: 8, noDate: 1, yearGuessed: 1, yearFixed: 1 })
  })
  it('takes the merged title above a block as the channel', () => {
    expect([...new Set(promos.map((p) => p.channel))]).toEqual(['Bannery na úvodní stránce', 'Sociální sítě'])
  })
  it('turns each filled cell into one record', () => {
    const first = promos[0]
    expect(first).toEqual({
      from: '2023-12-20', to: '2023-12-20', competitor: 'konkurent-a.cz', market: 'CZ', channel: 'Bannery na úvodní stránce', what: 'vánoční slevy až -50 %',
      discount: 50, origin: 'history', source: 'Tabulka, list „týdně“', link: '',
    })
    // A dash, a question mark and an empty cell say nothing.
    expect(promos.filter((p) => p.from === '2023-12-20').map((p) => p.competitor)).toEqual(['konkurent-a.cz', 'ruzovyslon.cz', 'konkurent-a.cz'])
    expect(promos.find((p) => p.what.startsWith('výprodej'))).toMatchObject({ from: '2023-12-27', what: 'výprodej až 70 % na vše', discount: 70 })
    expect(promos.find((p) => p.what === 'novoroční sleva 20%')?.from).toBe('2024-01-03')
    expect(promos.find((p) => p.what === '1+1 zdarma')).toMatchObject({ competitor: 'konkurent-b.sk', market: 'SK', from: '2024-01-17', to: '2024-01-23', discount: null })
    expect(promos.find((p) => p.what === 'tipy na dárky')).toMatchObject({ from: '2024-01-03', channel: 'Sociální sítě' })
    expect(promos.some((p) => p.what === 'něco bez data')).toBe(false)
  })
  it('reads a plain monthly grid and falls back to the given channel', () => {
    const monthly = [
      ['Datum', 'konkurent-a.cz', 'konkurent-b.sk'],
      ['11.3.2019', 'jarní akce -15 %', ''],
      ['', '', ''],
      ['1.4.2019', '', 'x'],
      ['1.5.2019', 'dárek k nákupu', 'májová sleva 30%'],
    ]
    const out = parsePromoGrid(monthly, { tab: 'měsíčně', channel: 'Web, měsíční přehled', source: 's' })
    expect(out.report).toMatchObject({ found: true, rows: 3, promos: 3, noDate: 0, yearGuessed: 0, yearFixed: 0 })
    expect(out.promos.map((p) => [p.from, p.competitor, p.channel, p.discount])).toEqual([
      ['2019-03-11', 'konkurent-a.cz', 'Web, měsíční přehled', 15],
      ['2019-05-01', 'konkurent-a.cz', 'Web, měsíční přehled', null],
      ['2019-05-01', 'konkurent-b.sk', 'Web, měsíční přehled', 30],
    ])
  })
  it('says so when the sheet has changed shape', () => {
    expect(parsePromoGrid([['Kdy', 'konkurent-a.cz'], ['1.4.2019', 'akce']], OPTS).report).toMatchObject({ found: false, promos: 0 })
    expect(parsePromoGrid([['Datum', '', '']], OPTS).report.found).toBe(false)
    expect(parsePromoGrid([], OPTS).promos).toEqual([])
  })
})

describe('rows written in the plan', () => {
  it('come out in the same shape as the history', () => {
    const [p, q] = manualPromos([
      { id: 'K1', from: '2026-11-20', to: '2026-11-30', competitor: ' konkurent-a.cz ', country: 'cz', channel: 'Newsletter', what: 'Black Friday', mechanics: 'slevy až 60 %', link: 'https://example.com/a', source: 'newsletter', confidence: 'vysoká' },
      { id: 'K2', from: '2026-12-01', to: '2026-12-01', competitor: 'konkurent-b.sk', country: '', channel: '', what: 'doprava zdarma', mechanics: '', link: '', source: 'ručně', confidence: '' },
    ])
    expect(p).toEqual({
      from: '2026-11-20', to: '2026-11-30', competitor: 'konkurent-a.cz', market: 'CZ', channel: 'Newsletter', what: 'Black Friday · slevy až 60 %', discount: 60,
      origin: 'manual', source: 'Ručně v plánu (newsletter, jistota vysoká)', link: 'https://example.com/a',
    })
    expect(q).toMatchObject({ market: 'SK', what: 'doprava zdarma', discount: null, source: 'Ručně v plánu' })
  })
})

describe('the share-of-voice tab', () => {
  const SOV: string[][] = [
    ['Měsíc', 'Rok', 'Náš obchod (index)', 'Konkurent A (index)', 'Konkurent X (index, mimo SoV)', 'Součet indexů', 'Náš obchod SoV', 'Konkurent A SoV'],
    ['2024-01', '2024', '70', '30', '5', '100', '70,0%', '30,0%'],
    ['2024-02', '2024', '66', '34', '5', '100', '66 %', '34'],
    ['', '', '', '', '', '', '', ''],
    ['2024-02', '2024', '1', '1', '', '2', '50%', '50%'],
    ['březen', '2024', '1', '1', '', '2', '50%', '50%'],
    ['2024-04', '2024', '', '', '', '0', '#DIV/0!', '#DIV/0!'],
    ['2024-05', '2024', '60', '', '', '60', '100,0%', ''],
    ['6/2024', '2024', '40', '60', '', '100', '40,0%', '60,0%'],
  ]
  const { points, report } = parseShareOfVoice(SOV, { tab: 'ČR', market: 'CZ' })

  it('reads months and shares, and counts the rows it left out', () => {
    expect(report).toEqual({ tab: 'ČR', found: true, rows: 7, months: 4, skipped: 2, brands: 2 })
    expect(points).toHaveLength(8)
    expect(points[0]).toEqual({ month: '2024-01', market: 'CZ', brand: 'Náš obchod', share: 70 })
    expect(points.filter((p) => p.month === '2024-02').map((p) => p.share)).toEqual([66, 34])
    expect(points.filter((p) => p.month === '2024-06').map((p) => p.share)).toEqual([40, 60])
  })
  it('keeps a missing value missing', () => {
    expect(points.find((p) => p.month === '2024-05' && p.brand === 'Konkurent A')?.share).toBeNull()
    expect(points.some((p) => p.month === '2024-04')).toBe(false)
    expect(points.some((p) => p.brand.includes('mimo'))).toBe(false)
  })
  it('says so when the tab has changed shape', () => {
    expect(parseShareOfVoice([['Měsíc', 'Náš obchod'], ['2024-01', '70%']], { tab: 'ČR', market: 'CZ' }).report.found).toBe(false)
    expect(parseShareOfVoice([['Období', 'Náš obchod SoV']], { tab: 'ČR', market: 'CZ' }).report.found).toBe(false)
  })
})

describe('the test-orders tab', () => {
  /** Laid out like the real monthly tab: shop, its count beside it, computed columns, year rows. */
  const TAB: string[][] = [
    ['', 'obchod-a.cz', 'Objednáno kusů', 'www.obchod-b.cz', 'Objednáno kusů', 'obchod-c.cz', '', 'ruzovyslon.cz', 'Objednáno kusů', 'rozdíl A mínus slon', 'Slon podíl trhu', 'obchod-a.cz', 'Objednáno kusů'],
    ['24.4.-24.5.2020', '', '', '', '', '', '', '', '', '', '', '500100', '9'],
    ['1.10.2020', '1000', '', '200', '', '', '', '5000', '', '', '', '', ''],
    ['2.11.2020', '1500', '500', '230', '30', '', '', '5600', '600', '-100', '40 %', '', ''],
    [],
    ['ROK 2020', '', '41', '', '2', '', '', '', '55'],
    ['31.12.2020', '2100', '12 600', '260', 'nová číselná řada', '7', '7', '6300', '700', '', '', '', ''],
    ['31.1', '2400', '300', '2021000123', '2021000123', '9', '2', '6900', '600', '', '', '', ''],
    ['31.1.2021', '2500', '100', '', '', '', '', '', '', '', '', '', ''],
    ['nevím kdy', '2600', '100'],
  ]
  const OPTS_O = { tab: 'Zkušeb.obj.XX-měs.', market: 'CZ' }

  it('reads the counts as numbers and leaves out text, zero and order numbers', () => {
    expect([orderCount('4712'), orderCount('19 196'), orderCount('2\u00a0791')]).toEqual([4712, 19196, 2791])
    expect([orderCount(''), orderCount('0'), orderCount('-4 789'), orderCount('nová číselná řada'), orderCount('2026001106'), orderCount('12,5')]).toEqual([null, null, null, null, null, null])
  })

  it('takes the month that just ended from the day the numbers were read', () => {
    expect(orderMonth('1.10.2020', null)).toEqual({ month: '2020-09', yearGuessed: false })
    expect(orderMonth('2.11.2020', null)?.month).toBe('2020-10')
    expect(orderMonth('31.1.2025', null)?.month).toBe('2025-01')
    expect(orderMonth('1.1.2025', null)?.month).toBe('2024-12')
    expect(orderMonth('24.4.-24.5.2020', null)?.month).toBe('2020-05')
    expect(orderMonth('31.7', '2026-06')).toEqual({ month: '2026-07', yearGuessed: true })
    expect(orderMonth('31.1', '2025-12')).toEqual({ month: '2026-01', yearGuessed: true })
    expect(orderMonth('31.7', null)).toBeNull()
    expect(orderMonth('ROK 2024', null)).toBeNull()
  })

  it('reads every shop column, skips year rows and computed columns, and keeps the fuller of two columns', () => {
    const { points, report } = parseOrderTab(TAB, OPTS_O)
    expect(report).toEqual({ tab: OPTS_O.tab, market: 'CZ', found: true, rows: 5, months: 3, shops: 4, skipped: 2, yearGuessed: 1, doubled: ['obchod-a.cz'], odd: 0 })
    const of = (shop: string) => points.filter((p) => p.shop === shop).map((p) => [p.month, p.orders])
    expect(of('obchod-a.cz')).toEqual([['2020-10', 500], ['2020-12', 12600], ['2021-01', 300]])
    expect(of('obchod-b.cz')).toEqual([['2020-10', 30]])
    expect(of('obchod-c.cz')).toEqual([['2020-12', 7], ['2021-01', 2]])
    expect(of('ruzovyslon.cz')).toEqual([['2020-10', 600], ['2020-12', 700], ['2021-01', 600]])
    expect(points.every((p) => p.market === 'CZ')).toBe(true)
  })

  it('leaves out a count far above what the shop usually has', () => {
    const tab = [['', 'obchod-a.cz', 'Objednáno kusů'], ...['31.1.2025', '28.2.2025', '31.3.2025', '30.4.2025', '31.5.2025'].map((d, i) => [d, '', String([200, 74957, 180, 260, 240][i])])]
    const { points, report } = parseOrderTab(tab, OPTS_O)
    expect(points.map((p) => p.orders)).toEqual([200, 180, 260, 240])
    expect(report.odd).toBe(1)
  })

  it('says so when the tab has changed shape', () => {
    expect(parseOrderTab([['Datum', 'obchod-a.cz'], ['1.1.2024', '5']], OPTS_O).report.found).toBe(false)
    expect(parseOrderTab([['', 'Objednáno kusů']], OPTS_O).report.found).toBe(false)
  })
})

describe('loading both sheets', () => {
  it('reads the example history through the same parsers', async () => {
    const h = await loadCompetitorHistory(demoHistoryReader('2026-12-05'))
    expect(h.problems).toEqual([])
    expect(h.grids.map((g) => g.tab)).toEqual(PROMO_TABS.map((t) => t.tab))
    expect(h.grids.every((g) => g.found && g.promos > 0)).toBe(true)
    expect(h.grids.reduce((n, g) => n + g.noDate, 0)).toBe(1)
    expect(h.grids[1].yearGuessed).toBeGreaterThan(0)
    expect(h.promos.every((p) => p.origin === 'history' && /^\d{4}-\d{2}-\d{2}$/.test(p.from) && p.to >= p.from)).toBe(true)
    expect(h.promos.every((p) => p.from <= '2026-12-12')).toBe(true)
    expect(new Set(h.promos.map((p) => p.channel)).size).toBeGreaterThanOrEqual(3)
    expect(h.promos.some((p) => p.discount != null)).toBe(true)
    expect(h.sovTabs.map((t) => [t.tab, t.found])).toEqual(SOV_TABS.map((t) => [t.tab, true]))
    expect(h.sovTabs.every((t) => t.skipped === 0)).toBe(true)
    expect(new Set(h.sov.map((p) => p.market))).toEqual(new Set(['CZ', 'SK']))
    expect(h.sov.every((p) => p.share == null || (p.share >= 0 && p.share <= 100))).toBe(true)
    expect(h.sovNotes).toHaveLength(3)
    expect(h.orderTabs.map((t) => [t.tab, t.found, t.months, t.yearGuessed, t.skipped])).toEqual(ORDER_TABS.map((t) => [t.tab, true, 36, 1, 0]))
    expect(h.orderTabs.map((t) => t.shops)).toEqual([6, 5])
    expect(h.orders.every((p) => p.orders > 0 && p.month <= '2026-11')).toBe(true)
    // the month where one shop changed its numbering is missing, not zero
    expect(h.orders.filter((p) => p.shop === 'konkurent-b.cz')).toHaveLength(35)
  })

  it('only ever asks for the tabs it knows, in both sheets', async () => {
    const asked: string[] = []
    const read: HistoryReader = async (sheet, range) => { asked.push(`${sheet} ${range.split('!')[0]}`); return [] }
    await loadCompetitorHistory(read)
    expect(asked.sort()).toEqual([
      ...PROMO_TABS.map((t) => `tracking '${t.tab}'`), ...ORDER_TABS.map((t) => `tracking '${t.tab}'`), ...SOV_TABS.map((t) => `shareOfVoice '${t.tab}'`), `shareOfVoice '${SOV_NOTES_TAB}'`,
    ].sort())
  })

  it('keeps going when one sheet cannot be opened', async () => {
    const demo = demoHistoryReader('2026-12-05')
    const read: HistoryReader = async (sheet, range) => {
      if (sheet === 'tracking') throw new SheetError('forbidden', 'K téhle tabulce nemáš přístup.')
      return demo(sheet, range)
    }
    const h = await loadCompetitorHistory(read)
    expect(h.promos).toEqual([])
    expect(h.problems).toEqual([{ sheet: 'tracking', tabs: [...PROMO_TABS, ...ORDER_TABS].map((t) => t.tab), text: 'K téhle tabulce nemáš přístup.' }])
    expect(h.orders).toEqual([])
    expect(h.sov.length).toBeGreaterThan(0)
  })

  it('turns a changed shape and an unknown failure into notes', async () => {
    const read: HistoryReader = async (sheet, range) => {
      if (sheet === 'shareOfVoice') throw new Error('síť')
      return range.startsWith(`'${PROMO_TABS[0].tab}'`) ? [['Kdy', 'Kdo'], ['1. 1. 2024', 'akce']] : [['Datum', 'konkurent-a.cz'], ['1. 2. 2024', 'sleva 10 %']]
    }
    const h = await loadCompetitorHistory(read)
    expect(h.promos).toHaveLength(1)
    expect(h.problems.map((p) => [p.sheet, p.tabs])).toEqual([['shareOfVoice', SOV_TABS.map((t) => t.tab)], ['tracking', [PROMO_TABS[0].tab]], ['tracking', ORDER_TABS.map((t) => t.tab)]])
    expect(h.problems[0].text).toBe('Tabulku se nepodařilo načíst. Zkus to znovu.')
    expect(h.problems[1].text).toContain('vypadá jinak')
    expect(h.problems[2].text).toContain('Objednáno kusů')
    expect(h.sovNotes).toEqual([])
  })

  it('links to the sheets it reads', () => {
    expect(sheetUrl('tracking')).toBe(`https://docs.google.com/spreadsheets/d/${HISTORY_SHEETS.tracking.id}/edit`)
  })
})
