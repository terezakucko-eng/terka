import { describe, expect, it, vi } from 'vitest'
import { AKCE_HEADERS, planExampleSeed, PUBLIKACE_HEADERS } from '../src/data/planExample'
import { memorySource, shortenLinks, writeIds } from '../src/data/planSheet'
import { costLines } from '../src/lib/itemDetail'
import { DEFAULT_LISTS } from '../src/lib/model'
import { akceFor, findColumn, longLinks, parseLists, parsePlan, PLAN_RANGES, sheetDate, sheetUrl, toTable, withLinks } from '../src/lib/sheetPlan'
import { MemorySheets } from '../src/data/memorySheets'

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
    expect(lists.akceTypes).toEqual(DEFAULT_LISTS.akceTypes)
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
    expect(DEFAULT_LISTS.channelGroups.map((g) => g.name)).toEqual(['Newsletter a SMS', 'Web a e-shop', 'Instagram', 'Výkon a partneři', 'Offline'])
    expect(DEFAULT_LISTS.channelGroups.flatMap((g) => g.channels).sort()).toEqual([...DEFAULT_LISTS.channels].sort())
  })

  it('put a channel typed into the plan but missing from the list into its default group or Ostatní', () => {
    const seed = planExampleSeed('2026-12-10')
    seed.Publikace.push(row(PUBLIKACE_HEADERS, { Od: '12. 12. 2026', Název: 'Nový formát', Kanál: 'Kino', 'Další kanály': 'Vlastní kanál' }))
    seed.Seznamy = [['Kanály'], ['Newsletter'], ['SMS']]
    const { lists } = parsePlan({ publikace: seed.Publikace, akce: seed.Akce, seznamy: seed.Seznamy })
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
    const lines = costLines(p.akce[0].costs)
    expect(lines.total).toBe(65000)
    expect(lines.parts.map(([label]) => label)).toEqual(['Brand', 'Performance', 'Celkem'])
    expect(lines.detail).toBe('Z toho vedlejší 8 000 Kč. Za co: PPC')
    expect(costLines(undefined).parts.map(([, v]) => v)).toEqual(['–', '–', '–'])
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

  it('gives rows without an ID, or with a copied one, a stable new ID to write', () => {
    const rows: Record<string, string>[] = [
      { Od: '3. 12. 2026', Název: 'První', ID: 'P-1' },
      { Od: '4. 12. 2026', Název: 'Kopie', ID: 'P-1' },
      { Od: '5. 12. 2026', Název: 'Nový' },
    ]
    const a = plan([], rows), b = plan([], rows)
    expect(a.publikace.map((p) => p.id)).toEqual(b.publikace.map((p) => p.id))
    expect(new Set(a.publikace.map((p) => p.id)).size).toBe(3)
    expect(a.fills.map((f) => [f.row, f.was])).toEqual([[3, 'P-1'], [4, '']])
  })

  it('knows the first free row of each tab', () => {
    const p = plan([{ Od: '1. 12. 2026', Název: 'A', ID: 'A-1' }], [{ Od: '1. 12. 2026', Název: 'P', ID: 'P-1' }, { Název: '' }, { Od: '2. 12. 2026', Název: 'Q', ID: 'P-2' }])
    expect(p.nextRow).toEqual({ Publikace: 5, Akce: 3 })
  })
})

describe('writing IDs back', () => {
  const read = async (sheets: MemorySheets) => {
    const [publikace, akce, seznamy] = await memorySource(sheets).batchGet(PLAN_RANGES)
    return { grids: { publikace, akce, seznamy }, data: parsePlan({ publikace, akce, seznamy }) }
  }

  it('fills only the rows that still hold what was read', async () => {
    const sheets = new MemorySheets({
      Publikace: [PUBLIKACE_HEADERS, row(PUBLIKACE_HEADERS, { Od: '3. 12. 2026', Název: 'Nový' }), row(PUBLIKACE_HEADERS, { Od: '4. 12. 2026', Název: 'Druhý' })],
      Akce: [AKCE_HEADERS],
      Seznamy: LISTS,
    })
    const { grids, data } = await read(sheets)
    // Meanwhile somebody renamed the second row: it keeps its empty ID until the next reading.
    sheets.sheets.get('Publikace')![2][2] = 'Druhý, přejmenovaný'
    expect(await writeIds(memorySource(sheets), data, { Publikace: grids.publikace[0], Akce: grids.akce[0] })).toBe(1)
    const again = await read(sheets)
    expect(again.data.publikace[0].id).toBe(data.publikace[0].id)
    expect(again.data.fills.map((f) => f.row)).toEqual([3])
  })

  it('writes nothing when the columns moved since the reading', async () => {
    const sheets = new MemorySheets({ Publikace: [PUBLIKACE_HEADERS, row(PUBLIKACE_HEADERS, { Od: '3. 12. 2026', Název: 'Nový' })], Akce: [AKCE_HEADERS], Seznamy: LISTS })
    const { grids, data } = await read(sheets)
    sheets.sheets.set('Publikace', sheets.sheets.get('Publikace')!.map((r) => [...r.slice(1), r[0]]))
    expect(await writeIds(memorySource(sheets), data, { Publikace: grids.publikace[0], Akce: grids.akce[0] })).toBe(0)
  })
})

describe('the example plan of the preview', () => {
  it('reads like the real sheet, with one row to fix and one ID to fill', () => {
    const seed = planExampleSeed('2026-12-10')
    const p = parsePlan({ publikace: seed.Publikace, akce: seed.Akce, seznamy: seed.Seznamy })
    expect(p.akce.length).toBe(6)
    expect(p.publikace.length).toBe(12)
    expect(p.problems.map((x) => x.text)).toEqual(['chybí datum Od'])
    expect(p.fills.length).toBe(1)
    expect(p.publikace.every((x) => x.akceId)).toBe(true)
  })
})

describe('links to the sheet', () => {
  it('open a tab on a row', () => {
    expect(sheetUrl('abc')).toBe('https://docs.google.com/spreadsheets/d/abc/edit')
    expect(sheetUrl('abc', 7, 15)).toBe('https://docs.google.com/spreadsheets/d/abc/edit#gid=7&range=A15')
    expect(sheetUrl('abc', 7)).toBe('https://docs.google.com/spreadsheets/d/abc/edit#gid=7')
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

  it('a cell with a whole address is found, with its column name as the new text', () => {
    expect(longLinks('Publikace', grid)).toEqual([{ tab: 'Publikace', row: 2, col: 3, url: 'https://example.com/g', label: 'Grafika' }])
  })
})

describe('shortening long links in the sheet', () => {
  const sheet = () => new MemorySheets({
    Publikace: [PUBLIKACE_HEADERS, row(PUBLIKACE_HEADERS, { Od: '3. 12. 2026', Název: 'A', Basecamp: 'https://example.com/a', Grafika: 'https://example.com/g' }), row(PUBLIKACE_HEADERS, { Od: '4. 12. 2026', Název: 'B', Basecamp: 'https://example.com/b' })],
    Akce: [AKCE_HEADERS, row(AKCE_HEADERS, { Od: '1. 12. 2026', Název: 'Vánoce', Grafika: 'https://example.com/v' })],
    Seznamy: LISTS,
  })
  const grids = async (sheets: MemorySheets) => {
    const [Publikace, Akce] = await memorySource(sheets).batchGet(PLAN_RANGES)
    return { Publikace, Akce }
  }
  const cells = (requests: object[]) => requests.map((r) => {
    const u = (r as { updateCells: { range: { sheetId: number; startRowIndex: number; startColumnIndex: number }; rows: { values: { userEnteredValue: { stringValue: string }; textFormatRuns: { format: { link: { uri: string } } }[] }[] }[] } }).updateCells
    const v = u.rows[0].values[0]
    return [u.range.sheetId, u.range.startRowIndex + 1, u.range.startColumnIndex, v.userEnteredValue.stringValue, v.textFormatRuns[0].format.link.uri]
  })

  it('puts the column name in the cell with the address behind it, skipping a cell changed meanwhile', async () => {
    const sheets = sheet()
    const read = await grids(sheets)
    sheets.sheets.get('Publikace')![2][PUBLIKACE_HEADERS.indexOf('Basecamp')] = 'https://example.com/jina'
    const batchUpdate = vi.fn(async (requests: object[]) => { void requests })
    expect(await shortenLinks({ ...memorySource(sheets), batchUpdate }, read, { Publikace: 7, Akce: 8 })).toBe(3)
    const col = (h: string, headers: string[]) => headers.indexOf(h)
    expect(cells(batchUpdate.mock.calls[0][0])).toEqual([
      [8, 2, col('Grafika', AKCE_HEADERS), 'Grafika', 'https://example.com/v'],
      [7, 2, col('Basecamp', PUBLIKACE_HEADERS), 'Basecamp', 'https://example.com/a'],
      [7, 2, col('Grafika', PUBLIKACE_HEADERS), 'Grafika', 'https://example.com/g'],
    ])
  })

  it('leaves the sheet alone without the tab numbers, after columns moved, or with nothing to shorten', async () => {
    const sheets = sheet()
    const read = await grids(sheets)
    const batchUpdate = vi.fn(async () => {})
    expect(await shortenLinks({ ...memorySource(sheets), batchUpdate }, read, {})).toBe(0)
    sheets.sheets.set('Publikace', sheets.sheets.get('Publikace')!.map((r) => [...r.slice(1), r[0]]))
    sheets.sheets.set('Akce', sheets.sheets.get('Akce')!.map((r) => [...r.slice(1), r[0]]))
    expect(await shortenLinks({ ...memorySource(sheets), batchUpdate }, read, { Publikace: 7, Akce: 8 })).toBe(0)
    expect(await shortenLinks({ ...memorySource(sheets), batchUpdate }, { Publikace: [PUBLIKACE_HEADERS], Akce: [AKCE_HEADERS] }, { Publikace: 7, Akce: 8 })).toBe(0)
    expect(batchUpdate).not.toHaveBeenCalled()
  })
})
