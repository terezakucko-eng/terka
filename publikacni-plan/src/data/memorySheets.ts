import { type Cell } from '../lib/parse'

/**
 * A small spreadsheet kept in memory. It answers like Google Sheets does (typed values in, displayed text out),
 * which makes it both the test double for reading the plan and the example plan the preview shows without a connection.
 */
export class MemorySheets {
  readonly sheets = new Map<string, Cell[][]>()
  calls = 0

  constructor(seed: Record<string, Cell[][]> = {}) {
    for (const [name, rows] of Object.entries(seed)) this.sheets.set(name, rows.map((r) => [...r]))
  }

  private parse(range: string): { grid: Cell[][]; c1: number; r1: number; c2: number; r2: number } {
    const m = /^(?:'((?:[^']|'')+)'|([^!]+))!([A-Z]+)(\d+)?:([A-Z]+)(\d+)?$/.exec(range)
    if (!m) throw new Error(`Bad range: ${range}`)
    const name = (m[1] ?? m[2]).replace(/''/g, "'")
    if (!this.sheets.has(name)) this.sheets.set(name, [])
    const col = (s: string) => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
    return { grid: this.sheets.get(name)!, c1: col(m[3]), r1: Number(m[4] ?? 1) - 1, c2: col(m[5]), r2: m[6] ? Number(m[6]) - 1 : 99999 }
  }

  async getValues(range: string): Promise<string[][]> {
    this.calls++
    const { grid, c1, r1, c2, r2 } = this.parse(range)
    const rows: string[][] = []
    for (let r = r1; r <= Math.min(r2, grid.length - 1); r++) {
      const row = (grid[r] ?? []).slice(c1, c2 + 1).map(show)
      while (row.length && row[row.length - 1] === '') row.pop()
      rows.push(row)
    }
    while (rows.length && rows[rows.length - 1].length === 0) rows.pop()
    return rows
  }

  async updateValues(range: string, values: Cell[][]): Promise<void> {
    this.calls++
    const { grid, c1, r1 } = this.parse(range)
    values.forEach((row, i) => {
      while (grid.length <= r1 + i) grid.push([])
      row.forEach((cell, j) => {
        if (cell === null || cell === undefined) return
        const target = grid[r1 + i]
        while (target.length <= c1 + j) target.push('')
        target[c1 + j] = enter(cell)
      })
    })
  }
}

/** What the sheet keeps when something is typed in: numbers become numbers, a leading apostrophe forces text. */
function enter(cell: Cell): Cell {
  if (typeof cell !== 'string') return cell
  if (cell.startsWith("'")) return cell.slice(1)
  if (/^-?\d+([.,]\d+)?$/.test(cell)) return Number(cell.replace(',', '.'))
  return cell
}

/** What the sheet displays: Czech number formatting, nothing for zero. */
function show(cell: Cell): string {
  if (cell == null) return ''
  if (typeof cell === 'number') {
    if (cell === 0) return ''
    return new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 }).format(cell)
  }
  if (typeof cell === 'boolean') return cell ? 'TRUE' : 'FALSE'
  return cell
}
