import { describe, expect, it } from 'vitest'
import { examplePlan } from '../src/data/planExample'
import { docId, importFromSheet } from '../src/lib/importSheet'
import { campaignChannels, CAMPAIGN_GROUP, DEFAULT_LISTS, isCampaign, MAX_NAME, isSignificantDay, SIGNIFICANT_DAY } from '../src/lib/model'
import { akceFor, DEFAULT_AKCE_TYPES, findColumn, parseLists, parsePlan, sheetDate, toTable, withLinks } from '../src/lib/sheetPlan'

/** Columns of the plan's spreadsheet, in the order the sheet has them. The app finds columns by header, not by position. */
const PUBLIKACE_HEADERS = ['Od', 'Do', 'Název', 'Kanál', 'Další kanály', 'Růžový Slon', 'Kondomshop', 'Flagranti', 'Akce', 'Popis', 'Připraveno',
  'Basecamp', 'Soupis produktů', 'Rodný list', 'Grafika', 'Nastavení SMS', 'Prodejny', 'ID']
const AKCE_HEADERS = ['Od', 'Do', 'Název', 'Typ', 'Růžový Slon', 'Kondomshop', 'Flagranti', 'Dárek / benefit', 'Informace',
  'Náklady Brand (Kč)', 'Náklady Performance (Kč)', 'Z toho vedlejší (Kč)', 'Za co (náklady)',
  'Basecamp', 'Soupis produktů', 'Rodný list', 'Grafika', 'Nastavení SMS', 'Prodejny', 'ID']

/** A row of a tab, filled by header; everything else empty. */
const row = (headers: string[], cells: Record<string, string>) => headers.map((h) => cells[h] ?? '')

const LISTS = [['Typy akcí', 'Kanály', 'Prodejny', 'Značky a země'], ['Hlavní kampaň', 'Newsletter', 'Havířov', 'Růžový Slon CZ'], ['Vendor', 'SMS', '', 'Růžový Slon SK'], ['', '', '', 'Kondomshop CZ']]

function plan(akce: Record<string, string>[], publikace: Record<string, string>[], seznamy = LISTS) {
  return parsePlan({
    akce: [AKCE_HEADERS, ...akce.map((c) => row(AKCE_HEADERS, c))],
    publikace: [PUBLIKACE_HEADERS, ...publikace.map((c) => row(PUBLIKACE_HEADERS, c))],
    seznamy,
  })
}

describe('dates in the sheet', () => {
  it('reads the dates as Czech Sheets shows or people type them', () => {
    expect(sheetDate('1. 12. 2026')).toBe('2026-12-01')
    expect(sheetDate('1.12.2026')).toBe('2026-12-01')
    expect(sheetDate('2026-12-01')).toBe('2026-12-01')
    expect(sheetDate('46357')).toBe('2026-12-01')
    expect(sheetDate('prosinec')).toBeNull()
    expect(sheetDate('')).toBeNull()
  })
})

describe('columns', () => {
  it('are found by header, also with a note in brackets, in any order', () => {
    expect(findColumn(['ID', 'Název', 'Od'], ['Od'])).toBe(2)
    expect(findColumn(['Náklady Brand (Kč)'], ['Náklady Brand'])).toBe(0)
    expect(findColumn(['Odkaz'], ['Od'])).toBe(-1)
  })

  it('leave out empty rows and rows with only an unticked checkbox', () => {
    const t = toTable([['Od', 'Název', 'Připraveno'], ['', '', 'FALSE'], ['1. 12. 2026', 'A', 'FALSE'], [], ['', '', 'NEPRAVDA']])
    expect(t.rows.map((r) => r.row)).toEqual([3])
  })
})

describe('lists', () => {
  it('come from the Seznamy tab, with defaults for what is missing', () => {
    const lists = parseLists([['Kanály', 'Něco jiného'], ['Newsletter', 'x'], ['SMS', ''], ['SMS', '']])
    expect(lists.channels).toEqual(['Newsletter', 'SMS'])
    expect(lists.akceTypes).toEqual(DEFAULT_AKCE_TYPES)
    expect(parseLists([]).domains).toEqual(DEFAULT_LISTS.domains)
  })

  it('group channels by the column next to them, then by the defaults, the rest under Ostatní', () => {
    const lists = parseLists([
      ['Kanály', 'Skupina kanálu', 'Prodejny'],
      ['Newsletter', '', 'Havířov'],
      ['TikTok', 'Sociální sítě', ''],
      ['IG - post', 'sociální sítě', ''],
      ['Rádio', '', ''],
      ['Nový kanál', '', ''],
      ['SMS', '', ''],
    ])
    expect(lists.channelGroups).toEqual([
      { name: 'Newsletter a SMS', channels: ['Newsletter', 'SMS'] },
      // The sheet's group wins over the default one; its spelling is taken from the first row that names it.
      { name: 'Sociální sítě', channels: ['TikTok', 'IG - post'] },
      { name: 'Offline', channels: ['Rádio'] },
      { name: 'Ostatní', channels: ['Nový kanál'] },
    ])
    expect(lists.stores).toEqual(['Havířov'])
  })

  it('know a group for every default channel, and every channel is in exactly one group', () => {
    expect(DEFAULT_LISTS.channelGroups.map((g) => g.name)).toEqual(['Newsletter a SMS', 'Web a e-shop', 'Instagram', 'Výkon a partneři', 'Offline', CAMPAIGN_GROUP])
    expect(DEFAULT_LISTS.channelGroups.flatMap((g) => g.channels).sort()).toEqual([...DEFAULT_LISTS.channels].sort())
  })

  it('put a channel typed into the plan but missing from the list into its default group or Ostatní', () => {
    const { lists } = plan([], [{ Od: '12. 12. 2026', Název: 'Nový formát', Kanál: 'Kino', 'Další kanály': 'Vlastní kanál' }], [['Kanály'], ['Newsletter'], ['SMS']])
    const of = (c: string) => lists.channelGroups.find((g) => g.channels.includes(c))?.name
    expect(of('Kino')).toBe('Offline')
    expect(of('Vlastní kanál')).toBe('Ostatní')
    expect(lists.channelGroups.flatMap((g) => g.channels).sort()).toEqual([...lists.channels].sort())
  })
})

describe('the plan from the sheet', () => {
  it('reads a publication with its brands, channels, plan item and links', () => {
    const p = plan(
      [{ Od: '1. 12. 2026', Do: '24. 12. 2026', Název: 'Vánoce', Typ: 'Hlavní kampaň', 'Růžový Slon': 'vše', ID: 'A-1' }],
      [{ Od: '3. 12. 2026', Název: 'Newsletter Vánoce', Kanál: 'newsletter', 'Další kanály': 'SMS, IG - post', 'Růžový Slon': 'cz', Kondomshop: 'CZ', Akce: 'vánoce', Připraveno: 'TRUE', Grafika: 'https://example.com/g', Prodejny: 'havířov', ID: 'P-1' }],
    )
    expect(p.problems).toEqual([])
    expect(p.akce[0]).toMatchObject({ id: 'A-1', row: 2, type: 'Hlavní kampaň', domains: ['Růžový Slon CZ', 'Růžový Slon SK'] })
    expect(p.publikace[0]).toMatchObject({
      id: 'P-1', row: 2, dateFrom: '2026-12-03', dateTo: '2026-12-03',
      channels: ['Newsletter', 'SMS', 'IG - post'], domains: ['Růžový Slon CZ', 'Kondomshop CZ'], stores: ['Havířov'],
      akceId: 'A-1', ready: true,
    })
    expect(p.publikace[0].links.graphics).toBe('https://example.com/g')
    // A channel that is not in the list is still offered in the filters.
    expect(p.lists.channels).toEqual(['Newsletter', 'SMS', 'IG - post'])
  })

  it('reads the costs of a campaign', () => {
    const p = plan([{ Od: '1. 12. 2026', Název: 'Vánoce', 'Náklady Brand (Kč)': '40 000', 'Náklady Performance (Kč)': '25000', 'Z toho vedlejší (Kč)': '8 000 Kč', 'Za co (náklady)': 'PPC', ID: 'A-1' }], [])
    expect(p.akce[0].costs).toEqual({ brand: 40000, performance: 25000, indirect: 8000, note: 'PPC' })
    // The copy without money columns has no costs at all, not zero costs.
    expect(parsePlan({ akce: [['Od', 'Název'], ['1. 12. 2026', 'Vánoce']], publikace: [PUBLIKACE_HEADERS], seznamy: LISTS }).akce[0].costs).toBeUndefined()
  })

  it('lists the rows it cannot show, with the reason, and shows the rest', () => {
    const p = plan([], [
      { Od: '3. 12. 2026', Název: 'Dobrý řádek', ID: 'P-1' },
      { Název: 'Bez data', ID: 'P-2' },
      { Od: 'zítra', Název: 'Špatné datum', ID: 'P-3' },
      { Od: '5. 12. 2026', Do: '4. 12. 2026', Název: 'Obráceně', ID: 'P-4' },
      { Od: '5. 12. 2026', Popis: 'bez názvu' },
      { Od: '6. 12. 2026', Název: 'Neznámá akce', Akce: 'Velikonoce', ID: 'P-5' },
    ])
    expect(p.publikace.map((x) => x.name)).toEqual(['Dobrý řádek', 'Neznámá akce'])
    expect(p.problems.map((x) => [x.row, x.text, x.hidden])).toEqual([
      [3, 'chybí datum Od', true],
      [4, '„zítra“ ve sloupci Od není datum', true],
      [5, 'datum Do je dřív než Od', true],
      [6, 'chybí název', true],
      [7, 'akce „Velikonoce“ v listu Akce není, publikace se ukazuje bez ní', false],
    ])
  })

  it('says which column is missing instead of reading nothing silently', () => {
    const p = parsePlan({ akce: [['Název'], ['A']], publikace: [PUBLIKACE_HEADERS], seznamy: LISTS })
    expect(p.problems).toEqual([{ tab: 'Akce', row: 0, name: '', text: 'v listu chybí sloupec „Od“', hidden: true }])
  })

  it('links a publication to the plan item of the same name closest in time', () => {
    const akce = plan([
      { Od: '20. 11. 2025', Do: '30. 11. 2025', Název: 'Black Friday', ID: 'A-2025' },
      { Od: '20. 11. 2026', Do: '30. 11. 2026', Název: 'Black Friday', ID: 'A-2026' },
    ], []).akce
    expect(akceFor('black friday', { dateFrom: '2026-11-18', dateTo: '2026-11-18' }, akce)?.id).toBe('A-2026')
    expect(akceFor('Black Friday', { dateFrom: '2025-11-25', dateTo: '2025-11-25' }, akce)?.id).toBe('A-2025')
    expect(akceFor('Valentýn', { dateFrom: '2026-02-14', dateTo: '2026-02-14' }, akce)).toBeNull()
  })

  it('gives rows without an ID, or with a copied one, a stable new ID', () => {
    const rows: Record<string, string>[] = [
      { Od: '3. 12. 2026', Název: 'První', ID: 'P-1' },
      { Od: '4. 12. 2026', Název: 'Kopie', ID: 'P-1' },
      { Od: '5. 12. 2026', Název: 'Nový' },
    ]
    const a = plan([], rows), b = plan([], rows)
    expect(a.publikace.map((p) => p.id)).toEqual(b.publikace.map((p) => p.id))
    expect(new Set(a.publikace.map((p) => p.id)).size).toBe(3)
    expect(a.publikace[0].id).toBe('P-1')
  })
})

describe('links under a short text', () => {
  const headers = ['Od', 'Název', 'Basecamp', 'Grafika', 'Popis']
  const grid = [headers, ['1. 12. 2026', 'Vánoce', 'Basecamp', 'https://example.com/g', 'viz https://example.com/x'], ['2. 12. 2026', 'Advent']]

  it('are read as their address, only in link columns', () => {
    const links = [[null], [null, 'https://example.com/nazev', 'https://example.com/b', 'https://example.com/g', 'https://example.com/x']]
    const out = withLinks(grid, links)
    expect(out[1]).toEqual(['1. 12. 2026', 'Vánoce', 'https://example.com/b', 'https://example.com/g', 'viz https://example.com/x'])
    expect(out[0]).toBe(grid[0])
    expect(out[2]).toBe(grid[2])
    expect(withLinks(grid, null)).toBe(grid)
  })

  it('end up in the calendar item like a typed address', () => {
    const p = parsePlan({
      akce: [AKCE_HEADERS],
      publikace: withLinks([PUBLIKACE_HEADERS, row(PUBLIKACE_HEADERS, { Od: '3. 12. 2026', Název: 'N', Basecamp: 'Basecamp', ID: 'P-1' })],
        [[], PUBLIKACE_HEADERS.map((h) => (h === 'Basecamp' ? 'https://example.com/bc' : null))]),
      seznamy: LISTS,
    })
    expect(p.publikace[0].links.basecamp).toBe('https://example.com/bc')
  })
})

describe('the move from the sheet into the app', () => {
  const sheet = () => plan(
    [
      { Od: '20. 11. 2026', Do: '30. 11. 2026', Název: 'Black Friday', Typ: 'Hlavní kampaň', 'Růžový Slon': 'vše', 'Dárek / benefit': 'Až 50 %', Informace: 'Týden slev.',
        'Náklady Brand (Kč)': '30 000', 'Náklady Performance (Kč)': '45000', Grafika: 'https://example.com/bf', ID: 'A-1' },
      { Od: '5. 12. 2026', Název: 'Den otevřených dveří', Typ: 'Významný den', ID: 'A-2' },
      { Od: '1. 3. 2027', Název: 'Soutěž o dárky', Typ: 'Soutěž', ID: 'P-1' },
      { Od: '2. 3. 2027', Název: 'Bez typu', ID: '' },
    ],
    [
      { Od: '21. 11. 2026', Název: 'Black Friday startuje', Kanál: 'Newsletter', 'Růžový Slon': 'CZ', Akce: 'Black Friday', Připraveno: 'TRUE', ID: 'P-1' },
      { Od: '3. 12. 2026', Název: 'Bez ID', Kanál: 'SMS' },
    ],
    [['Typy akcí', 'Kanály', 'Skupina kanálu'], ['Hlavní kampaň', 'Newsletter', ''], ['Významný den', 'SMS', ''], ['Soutěž', '', '']],
  )

  it('turns every plan item into a publication with its type as the channel, benefit and notes in the description, and its costs', () => {
    const { items } = importFromSheet(sheet())
    const bf = items.find((i) => i.id === 'A-1')!
    expect(bf.tab).toBe('Akce')
    expect(bf.data).toMatchObject({
      name: 'Black Friday', dateFrom: '2026-11-20', dateTo: '2026-11-30', channels: ['Hlavní kampaň'], ready: false,
      description: 'Dárek / benefit: Až 50 %\n\nTýden slev.',
    })
    expect(bf.data.domains).toContain('Růžový Slon SK')
    expect(bf.data.links.graphics).toBe('https://example.com/bf')
    expect(bf.costs).toEqual({ brand: 30000, performance: 45000, indirect: 0, note: '' })
    expect(items.find((i) => i.id === 'A-2')).toMatchObject({ costs: null, data: { channels: [SIGNIFICANT_DAY], description: '' } })
    // A row without a type gets no channel, rather than a made-up one.
    expect(items.find((i) => i.data.name === 'Bez typu')!.data.channels).toEqual([])
  })

  it('shortens a name the Firestore rules would refuse, so one long row does not stop the whole move', () => {
    const long = 'Dlouhý název '.repeat(40)
    const { items } = importFromSheet(plan([{ Od: '1. 12. 2026', Název: long, Typ: 'Hlavní kampaň', ID: 'A-9' }], [], [['Typy akcí'], ['Hlavní kampaň']]))
    expect(long.length).toBeGreaterThan(MAX_NAME)
    expect(items[0].data.name).toBe(long.trim().slice(0, MAX_NAME))
  })

  it('keeps the publications as they are, without the plan item they belonged to', () => {
    const { items } = importFromSheet(sheet())
    const p = items.find((i) => i.data.name === 'Black Friday startuje')!
    expect(p).toMatchObject({ tab: 'Publikace', costs: null })
    expect(p.data).toEqual({
      name: 'Black Friday startuje', dateFrom: '2026-11-21', dateTo: '2026-11-21', channels: ['Newsletter'], domains: ['Růžový Slon CZ'], stores: [],
      description: '', links: p.data.links, ready: true,
    })
    expect(p.data).not.toHaveProperty('akceId')
  })

  it('gives every row its own id, keeping the sheet\'s IDs where they are unique', () => {
    const { items } = importFromSheet(sheet())
    const ids = items.map((i) => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    // The plan item „Soutěž o dárky“ came first with P-1, so the publication with the same ID gets one of its own.
    expect(items.find((i) => i.data.name === 'Soutěž o dárky')!.id).toBe('P-1')
    expect(items.find((i) => i.data.name === 'Black Friday startuje')!.id).toBe('P-P-1')
    expect(ids.every((id) => id === docId(id))).toBe(true)
    // Sorted by date, like the calendar.
    expect(items.map((i) => i.data.dateFrom)).toEqual([...items.map((i) => i.data.dateFrom)].sort())
  })

  it('adds the types of plan items to the channels, in the Kampaně group unless the sheet groups them', () => {
    const { items, lists } = importFromSheet(sheet())
    expect(lists.channels).toEqual(['Newsletter', 'SMS', 'Hlavní kampaň', SIGNIFICANT_DAY, 'Soutěž'])
    expect(lists.channelGroups.find((g) => g.name === CAMPAIGN_GROUP)!.channels).toEqual(['Hlavní kampaň', SIGNIFICANT_DAY, 'Soutěž'])
    expect(lists.channelGroups.flatMap((g) => g.channels).sort()).toEqual([...lists.channels].sort())
    // So the campaigns of the sheet are ribbons in the calendar, and the significant day is not.
    const campaigns = campaignChannels(lists)
    expect(items.filter((i) => isCampaign(i.data, campaigns)).map((i) => i.data.name)).toEqual(['Black Friday', 'Soutěž o dárky'])
    expect(items.filter((i) => isSignificantDay(i.data)).map((i) => i.data.name)).toEqual(['Den otevřených dveří'])
  })

  it('makes ids Firestore accepts', () => {
    expect(docId(' A/1 ')).toBe('A-1')
    expect(docId('..')).toBe('')
    expect(docId('__id__')).toBe('')
    expect(docId('P-UK01')).toBe('P-UK01')
  })
})

describe('the example plan of the preview', () => {
  it('has campaigns with costs, a significant day and publications, around the day it is opened', () => {
    const { publikace, costs } = examplePlan('2026-12-10')
    const campaigns = campaignChannels(DEFAULT_LISTS)
    expect(publikace.filter((p) => isCampaign(p, campaigns)).length).toBe(5)
    expect(publikace.filter(isSignificantDay).map((p) => p.dateFrom)).toEqual(['2026-12-15'])
    expect([...costs.keys()].every((id) => publikace.some((p) => p.id === id))).toBe(true)
    expect(new Set(publikace.map((p) => p.id)).size).toBe(publikace.length)
    expect(publikace.every((p) => p.dateFrom <= p.dateTo && p.channels.every((c) => DEFAULT_LISTS.channels.includes(c)))).toBe(true)
  })
})
