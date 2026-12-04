/**
 * The little of the Google Sheets API the export needs: make sure the three tabs exist in the right
 * size, then overwrite them. Values go in as RAW strings, so Sheets never turns a text into a date,
 * a number or a formula.
 */

/** One call of the Sheets REST API; `path` is what follows the spreadsheet's address ("?fields=…", ":batchUpdate", "/values:batchUpdate"). */
export type SheetsCall = (method: 'GET' | 'POST', path: string, body?: unknown) => Promise<unknown>

export interface Tab {
  title: string
  rows: string[][]
}

/** Sheets refuses to freeze the only row of a sheet, and an emptied sheet must not keep an old second row. */
const MIN_ROWS = 2
/** Rows per write request; keeps one request well under the size the API accepts. */
const CHUNK = 1000

/** A field mask of an update lists every field in full; the "a(b,c)" shorthand works only when reading. */
const GRID_FIELDS = 'gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount'

const a1 = (title: string, row: number) => `'${title.replace(/'/g, "''")}'!A${row}`

/** Every row as long as the header, at least MIN_ROWS rows: what is written then covers the whole grid. */
export function grid(rows: string[][]): string[][] {
  const width = Math.max(1, ...rows.map((r) => r.length))
  const padded = rows.map((r) => [...r, ...Array<string>(width - r.length).fill('')])
  while (padded.length < MIN_ROWS) padded.push(Array<string>(width).fill(''))
  return padded
}

interface SheetProps {
  sheetId: number
  title: string
}

async function existingTabs(call: SheetsCall): Promise<SheetProps[]> {
  const meta = (await call('GET', '?fields=sheets.properties(sheetId,title)')) as { sheets?: { properties?: Partial<SheetProps> }[] }
  return (meta.sheets ?? []).map((s) => s.properties).filter((p): p is SheetProps => typeof p?.sheetId === 'number' && typeof p.title === 'string')
}

/**
 * Overwrites the given tabs in full, in the given order. The grid is cut to the size of the new data
 * first, so nothing of an older, longer export stays below or beside it. Other tabs are left alone.
 */
export async function overwriteTabs(call: SheetsCall, tabs: Tab[]): Promise<void> {
  const existing = await existingTabs(call)
  const taken = new Set(existing.map((s) => s.sheetId))
  const requests: unknown[] = []
  const ready = tabs.map((tab) => {
    const rows = grid(tab.rows)
    const gridProperties = { rowCount: rows.length, columnCount: rows[0].length, frozenRowCount: 1 }
    let sheetId = existing.find((s) => s.title === tab.title)?.sheetId
    if (sheetId === undefined) {
      sheetId = 1
      while (taken.has(sheetId)) sheetId++
      taken.add(sheetId)
      requests.push({ addSheet: { properties: { sheetId, title: tab.title, gridProperties } } })
    } else {
      requests.push({ updateSheetProperties: { properties: { sheetId, gridProperties }, fields: GRID_FIELDS } })
    }
    requests.push({ repeatCell: { range: { sheetId, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true } } }, fields: 'userEnteredFormat.textFormat.bold' } })
    return { title: tab.title, rows }
  })
  await call('POST', ':batchUpdate', { requests })

  for (const { title, rows } of ready) {
    for (let start = 0; start < rows.length; start += CHUNK) {
      await call('POST', '/values:batchUpdate', {
        valueInputOption: 'RAW',
        data: [{ range: a1(title, start + 1), majorDimension: 'ROWS', values: rows.slice(start, start + CHUNK) }],
      })
    }
  }
}

/** "https://docs.google.com/spreadsheets/d/<id>/edit…" or the bare id → the id; anything else → "". */
export function spreadsheetId(value: unknown): string {
  if (typeof value !== 'string') return ''
  const v = value.trim()
  const fromLink = /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(v)
  return fromLink ? fromLink[1] : /^[A-Za-z0-9_-]{20,}$/.test(v) ? v : ''
}

export class SheetsError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}
