import { describe, expect, it } from 'vitest'
import { exportPlan, forLog } from '../scripts/export/src/export'
import { AKCE_HEAD, akceRows, type Outcome, type PlanDoc, PUBLIKACE_HEAD, publikaceRows, stamp, statusRows } from '../scripts/export/src/rows'
import { grid, overwriteTabs, type SheetsCall, SheetsError, spreadsheetId } from '../scripts/export/src/sheets'

const tereza = { uid: 'u1', name: 'Tereza', email: 'tereza@ruzovyslon.cz' }

const akce: PlanDoc[] = [
  { id: 'a2', data: { name: 'Vánoce', type: 'Hlavní kampaň', dateFrom: '2026-12-01', dateTo: '2026-12-24', domains: ['Růžový Slon CZ', 'Růžový Slon SK'], stores: [], benefit: 'Sleva 20 %', info: '', links: {} } },
  {
    id: 'a1',
    data: {
      name: 'Black Friday', type: 'Hlavní kampaň', dateFrom: '2026-11-20', dateTo: '2026-11-30', domains: ['Růžový Slon CZ'], stores: ['Havířov', 'Praha – Quadrio'],
      benefit: '=1+1', info: 'Dvě vlny', links: { basecamp: 'https://example.test/bc', graphics: ' https://example.test/disk ', sms: '' },
      createdBy: tereza, createdAt: Date.UTC(2026, 6, 1, 10, 30), updatedBy: { email: 'jana@ruzovyslon.cz' }, updatedAt: Date.UTC(2026, 11, 4, 12, 0),
      // money never belongs to the plan item, but if it ever appeared there, the export must not carry it
      costs: 150000, revenue: 900000,
    },
  },
]

const publikace: PlanDoc[] = [
  { id: 'p3', data: { name: 'Newsletter', dateFrom: '2026-11-21', dateTo: '2026-11-21', channels: ['Newsletter'], domains: ['Růžový Slon CZ'], akceId: 'smazana', ready: false } },
  { id: 'p2', data: { name: 'Banner', dateFrom: '2026-11-20', dateTo: '2026-11-30', channels: ['HP Banner', 'IG - post'], domains: ['Růžový Slon CZ', 'Růžový Slon SK'], stores: ['Havířov'], akceId: 'a1', description: 'Řádek 1\nŘádek 2', ready: true, links: { products: 'https://example.test/produkty' }, updatedBy: tereza, updatedAt: Date.UTC(2026, 10, 19, 7, 5) } },
  { id: 'p1', data: { name: 'Akce bez data' } },
]

describe('rows of the export', () => {
  it('writes the plan items as text, sorted by the start date', () => {
    const rows = akceRows(akce)
    expect(rows[0]).toEqual(AKCE_HEAD)
    expect(rows.map((r) => r[0])).toEqual(['ID', 'a1', 'a2'])
    expect(rows[1]).toEqual([
      'a1', 'Black Friday', 'Hlavní kampaň', '2026-11-20', '2026-11-30', 'Růžový Slon CZ', 'Havířov, Praha – Quadrio', '=1+1', 'Dvě vlny',
      'Basecamp: https://example.test/bc\nGrafika (Google disk): https://example.test/disk',
      'Tereza', '2026-07-01 12:30', 'jana@ruzovyslon.cz', '2026-12-04 13:00',
      'https://publikacni-plan.web.app/?m=2026-11&open=a:a1',
    ])
    expect(rows.flat().every((cell) => typeof cell === 'string')).toBe(true)
    expect(rows.every((r) => r.length === AKCE_HEAD.length)).toBe(true)
  })

  it('leaves money out even when a plan item carries it', () => {
    expect(akceRows(akce).flat().join(' ')).not.toMatch(/150000|900000/)
  })

  it('writes publications with their plan item, readiness and a link into the app', () => {
    const rows = publikaceRows(publikace, akce)
    expect(rows[0]).toEqual(PUBLIKACE_HEAD)
    // an item without a date sorts first instead of breaking the export
    expect(rows.map((r) => r[0])).toEqual(['ID', 'p1', 'p2', 'p3'])
    expect(rows[2]).toEqual([
      'p2', 'Banner', '2026-11-20', '2026-11-30', 'HP Banner, IG - post', 'Růžový Slon CZ, Růžový Slon SK', 'Havířov', 'a1', 'Black Friday', 'Řádek 1\nŘádek 2',
      'ano', 'Soupis produktů: https://example.test/produkty', 'Tereza', '2026-11-19 08:05', 'https://publikacni-plan.web.app/?m=2026-11&open=p:p2',
    ])
    // the plan item was deleted: its id stays, the name is empty
    expect(rows[3].slice(7, 11)).toEqual(['smazana', '', '', 'ne'])
    expect(rows[1]).toEqual(['p1', 'Akce bez data', '', '', '', '', '', '', '', '', 'ne', '', '', '', 'https://publikacni-plan.web.app/?open=p:p1'])
  })

  it('keeps items of one day in the same order every time', () => {
    const same = (id: string, name: string): PlanDoc => ({ id, data: { name, dateFrom: '2027-01-05', dateTo: '2027-01-05' } })
    const a = akceRows([same('z', 'Čaj'), same('b', 'Cibule'), same('a', 'Cibule')]).map((r) => r[0])
    const b = akceRows([same('a', 'Cibule'), same('z', 'Čaj'), same('b', 'Cibule')]).map((r) => r[0])
    expect(a).toEqual(['ID', 'a', 'b', 'z'])
    expect(b).toEqual(a)
  })

  it('cuts a text that would not fit into one cell', () => {
    const long = akceRows([{ id: 'a', data: { name: 'x', info: 'á'.repeat(60_000) } }])[1][8]
    expect(long.length).toBeLessThanOrEqual(50_000)
    expect(long.endsWith('…')).toBe(true)
  })

  it('formats times in Prague time and ignores what is not a time', () => {
    expect(stamp(Date.UTC(2026, 0, 31, 23, 30))).toBe('2026-02-01 00:30')
    expect(stamp(undefined)).toBe('')
    expect(stamp('2026-01-01')).toBe('')
  })

  it('describes the run on the status sheet', () => {
    const base: Outcome = { at: Date.UTC(2026, 11, 4, 12, 0), ok: true, akce: 2, publikace: 3, error: '', trigger: 'schedule', by: '', dataAt: Date.UTC(2026, 11, 4, 12, 0) }
    const ok = Object.fromEntries(statusRows(base).slice(1))
    expect(ok['Poslední export']).toBe('2026-12-04 13:00')
    expect(ok['Výsledek']).toBe('v pořádku')
    expect(ok['Počet akcí']).toBe('2')
    expect(ok['Počet publikací']).toBe('3')
    expect(ok['Chyby']).toBe('žádné')
    const failed = Object.fromEntries(statusRows({ ...base, ok: false, error: 'Čtení plánu se nepovedlo', trigger: 'manual', by: 'Tereza', dataAt: null }).slice(1))
    expect(failed['Výsledek']).toBe('chyba')
    expect(failed['Chyby']).toBe('Čtení plánu se nepovedlo')
    expect(failed['Spuštění']).toBe('ručně na GitHubu (Tereza)')
    expect(failed['Data v listech jsou z']).toBe('zatím žádný úspěšný export')
  })
})

interface Sent {
  method: string
  path: string
  body: any // eslint-disable-line @typescript-eslint/no-explicit-any
}

/** A spreadsheet that remembers what it was asked; `fail` breaks the chosen call. */
function fakeSheets(tabs: { sheetId: number; title: string }[] = [], fail?: (s: Sent) => Error | null) {
  const sent: Sent[] = []
  const call: SheetsCall = async (method, path, body) => {
    const s = { method, path, body }
    sent.push(s)
    const problem = fail?.(s)
    if (problem) throw problem
    return method === 'GET' ? { sheets: tabs.map((properties) => ({ properties })) } : {}
  }
  const written = () => sent.filter((s) => s.path === '/values:batchUpdate').map((s) => s.body.data[0].range as string)
  return { call, sent, written }
}

describe('writing the spreadsheet', () => {
  it('pads the rows into a full grid of at least two rows', () => {
    expect(grid([['a', 'b', 'c'], ['x']])).toEqual([['a', 'b', 'c'], ['x', '', '']])
    expect(grid([['a', 'b']])).toEqual([['a', 'b'], ['', '']])
  })

  it('cuts an existing tab to the new data, adds a missing one and writes plain text', async () => {
    const sheets = fakeSheets([{ sheetId: 0, title: 'List 1' }, { sheetId: 1, title: 'Akce' }])
    await overwriteTabs(sheets.call, [{ title: 'Akce', rows: [['ID', 'Název'], ['a1', '2026-12-01']] }, { title: 'Stav exportu', rows: [['Údaj', 'Hodnota']] }])
    const [meta, structure, ...values] = sheets.sent
    expect(meta.method).toBe('GET')
    expect(structure.path).toBe(':batchUpdate')
    const requests = structure.body.requests
    expect(requests[0]).toEqual({ updateSheetProperties: { properties: { sheetId: 1, gridProperties: { rowCount: 2, columnCount: 2, frozenRowCount: 1 } }, fields: 'gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount' } })
    // ids 0 and 1 are taken, the new tab gets the next free one; no tab is ever deleted
    expect(requests[2]).toEqual({ addSheet: { properties: { sheetId: 2, title: 'Stav exportu', gridProperties: { rowCount: 2, columnCount: 2, frozenRowCount: 1 } } } })
    expect(JSON.stringify(requests)).not.toMatch(/deleteSheet/)
    expect(values.map((v) => v.body.valueInputOption)).toEqual(['RAW', 'RAW'])
    expect(values[0].body.data).toEqual([{ range: "'Akce'!A1", majorDimension: 'ROWS', values: [['ID', 'Název'], ['a1', '2026-12-01']] }])
    expect(values[1].body.data[0]).toEqual({ range: "'Stav exportu'!A1", majorDimension: 'ROWS', values: [['Údaj', 'Hodnota'], ['', '']] })
  })

  it('sends a long tab in parts that follow each other', async () => {
    const sheets = fakeSheets()
    const rows = [['ID'], ...Array.from({ length: 2300 }, (_, i) => [`p${i}`])]
    await overwriteTabs(sheets.call, [{ title: 'Publikace', rows }])
    expect(sheets.written()).toEqual(["'Publikace'!A1", "'Publikace'!A1001", "'Publikace'!A2001"])
    const sentRows = sheets.sent.filter((s) => s.path === '/values:batchUpdate').flatMap((s) => s.body.data[0].values as string[][])
    expect(sentRows).toEqual(rows)
  })

  it('reads the spreadsheet id from a link or takes it as it is', () => {
    const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-abcd'
    expect(spreadsheetId(`https://docs.google.com/spreadsheets/d/${id}/edit?gid=0#gid=0`)).toBe(id)
    expect(spreadsheetId(` ${id} `)).toBe(id)
    expect(spreadsheetId('https://example.test/neco')).toBe('')
    expect(spreadsheetId(undefined)).toBe('')
  })
})

describe('one export', () => {
  const job = { read: async () => ({ akce, publikace }), account: 'robot@example.test', now: Date.UTC(2026, 11, 4, 12, 0), trigger: 'schedule' as const, by: '', dataAt: Date.UTC(2026, 11, 3, 12, 0) }

  it('overwrites the three tabs, the status last', async () => {
    const sheets = fakeSheets()
    const outcome = await exportPlan({ ...job, sheets: sheets.call })
    expect(outcome).toEqual({ at: job.now, ok: true, akce: 2, publikace: 3, error: '', trigger: 'schedule', by: '', dataAt: job.now })
    expect(sheets.written()).toEqual(["'Akce'!A1", "'Publikace'!A1", "'Stav exportu'!A1"])
  })

  it('keeps the data in the spreadsheet when the plan cannot be read, and says so on the status sheet', async () => {
    const sheets = fakeSheets([{ sheetId: 5, title: 'Akce' }])
    const outcome = await exportPlan({ ...job, sheets: sheets.call, read: async () => { throw new Error('síť') } })
    expect(outcome).toMatchObject({ ok: false, error: 'Čtení plánu se nepovedlo: síť', akce: 0, publikace: 0, dataAt: job.dataAt })
    expect(sheets.written()).toEqual(["'Stav exportu'!A1"])
    expect(JSON.stringify(sheets.sent)).not.toContain('"sheetId":5')
  })

  it('names the account to share with when the spreadsheet refuses the write', async () => {
    const sheets = fakeSheets([], (s) => (s.method === 'GET' ? new SheetsError(403, 'The caller does not have permission') : null))
    const outcome = await exportPlan({ ...job, sheets: sheets.call })
    expect(outcome.ok).toBe(false)
    expect(outcome.error).toBe('Tabulka zápis odmítla. Je sdílená jako editor s účtem robot@example.test?')
    expect(outcome.dataAt).toBe(job.dataAt)
  })

  it('passes on other failures of the spreadsheet as they are', async () => {
    const disabled = fakeSheets([], () => new SheetsError(403, 'Google Sheets API has not been used in project 1 before or it is disabled.'))
    expect((await exportPlan({ ...job, sheets: disabled.call })).error).toMatch(/^Zápis do tabulky se nepovedl: Google Sheets API has not been used/)
    const missing = fakeSheets([], () => new SheetsError(404, 'Requested entity was not found.'))
    expect((await exportPlan({ ...job, sheets: missing.call })).error).toMatch(/^Tabulka nebyla nalezena/)
    // the write broke halfway: the run is a failure and the data keep their older date
    const halfway = fakeSheets([], (s) => (s.path === '/values:batchUpdate' && s.body.data[0].range.startsWith("'Publikace'") ? new SheetsError(500, 'Internal error') : null))
    expect(await exportPlan({ ...job, sheets: halfway.call })).toMatchObject({ ok: false, error: 'Zápis do tabulky se nepovedl: Internal error', akce: 2, publikace: 3, dataAt: job.dataAt })
  })

  it('reports a missing spreadsheet setting without touching anything', async () => {
    let read = false
    const outcome = await exportPlan({ ...job, sheets: null, read: async () => { read = true; return { akce, publikace } } })
    expect(outcome).toMatchObject({ ok: false, error: 'Export nemá nastavenou tabulku.' })
    expect(read).toBe(false)
  })
})

describe('forLog', () => {
  it('keeps account names, links and document ids out of the public log', () => {
    expect(forLog('Tabulka zápis odmítla. Je sdílená jako editor s účtem robot@example.test?')).toBe('Tabulka zápis odmítla. Je sdílená jako editor s účtem <account>?')
    expect(forLog('Not found: https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd/edit')).toBe('Not found: <link>')
    expect(forLog('Requested entity 1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd was not found.')).toBe('Requested entity <id> was not found.')
    expect(forLog('Čtení plánu se nepovedlo: 7 PERMISSION_DENIED')).toBe('Čtení plánu se nepovedlo: 7 PERMISSION_DENIED')
  })
})
