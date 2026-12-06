import { parseDate } from './dates'
import { colLetter, norm, parseNumber, sheetRef, splitList } from './parse'
import { type ISODate, diffDays, fromISO } from './dates'
import { type Akce, type Costs, DEFAULT_LISTS, domainsByBrand, emptyLinks, groupChannels, groupOf, isWebLink, type Links, type Lists, type Publikace, uniq } from './model'

/**
 * The plan lives in a Google spreadsheet: one row per publication, one row per plan item, and a small tab with the
 * choices offered in its drop-downs. This file turns the cells into the app's records. Columns are found by their
 * header, so people may move, add or hide columns in the sheet.
 */
export const TABS = { publikace: 'Publikace', akce: 'Akce', seznamy: 'Seznamy' } as const
export type Tab = typeof TABS.publikace | typeof TABS.akce

/** Header texts. Alternatives are accepted, so a renamed column keeps working. */
const COL = {
  from: ['Od'],
  to: ['Do'],
  name: ['Název'],
  channel: ['Kanál', 'Kanály'],
  moreChannels: ['Další kanály'],
  akce: ['Akce'],
  description: ['Popis'],
  ready: ['Připraveno'],
  type: ['Typ', 'Typ akce'],
  benefit: ['Dárek / benefit', 'Dárek', 'Benefit'],
  info: ['Informace', 'Informace o akci'],
  brandCost: ['Náklady Brand'],
  performanceCost: ['Náklady Performance'],
  indirectCost: ['Z toho vedlejší', 'Vedlejší náklady'],
  costNote: ['Za co'],
  stores: ['Prodejny'],
  id: ['ID'],
} as const

const LINK_COLS: Record<keyof Links, string[]> = {
  basecamp: ['Basecamp'],
  products: ['Soupis produktů'],
  birthSheet: ['Rodný list', 'Rodný list kampaně'],
  graphics: ['Grafika', 'Grafika (Google disk)'],
  sms: ['Nastavení SMS', 'SMS'],
}

/** The headers that must be there, or nothing in the tab can be read. */
const REQUIRED: Record<Tab, (keyof typeof COL)[]> = { Publikace: ['from', 'name'], Akce: ['from', 'name'] }

export interface Problem {
  tab: Tab
  /** Sheet row; 0 when the whole tab is affected (a missing column). */
  row: number
  name: string
  text: string
  /** True when the row is not in the calendar at all; false when it is, only not quite as typed. */
  hidden: boolean
}

/** An ID the app writes into a row that has none (or shares one with another row). */
export interface IdFill {
  tab: Tab
  row: number
  id: string
  /** Name of the row when it was read, to find the row again before writing. */
  name: string
  /** What the ID cell held: empty, or the ID that another row has too. */
  was: string
}

export interface PlanData {
  publikace: Publikace[]
  akce: Akce[]
  lists: Lists
  /** Rows that are not shown, or not shown as typed, and what to fix. */
  problems: Problem[]
  fills: IdFill[]
  /** First free row of each tab, for "add a row". */
  nextRow: Record<Tab, number>
}

/** A header row and the records below it, addressed by header. */
export interface SheetTable {
  headers: string[]
  rows: { row: number; cells: string[] }[]
}

/** The tab as read (header in row 1). Rows with nothing typed in them are left out; an unticked checkbox counts as nothing. */
export function toTable(grid: string[][]): SheetTable {
  const headers = (grid[0] ?? []).map((h) => String(h ?? ''))
  const rows: SheetTable['rows'] = []
  grid.slice(1).forEach((cells, i) => {
    const values = cells.map((c) => String(c ?? ''))
    if (values.some((c) => c.trim() !== '' && !/^(false|nepravda)$/i.test(c.trim()))) rows.push({ row: i + 2, cells: values })
  })
  return { headers, rows }
}

/** Columns of the Akce tab with money: costs and what they are for. */
const COST_KEYS = ['brandCost', 'performanceCost', 'indirectCost', 'costNote'] as const

/** Where the money columns are; only the people on the finance list see them in the copy the script sends. */
export const costColumns = (headers: string[]): number[] => COST_KEYS.map((k) => findColumn(headers, COL[k])).filter((c) => c >= 0)

export function findColumn(headers: string[], names: readonly string[]): number {
  const wanted = names.map(norm)
  const exact = headers.findIndex((h) => wanted.includes(norm(h)))
  if (exact >= 0) return exact
  // '(Kč)' and similar notes after the name are fine: 'Náklady Brand (Kč)'.
  return headers.findIndex((h) => wanted.some((w) => norm(h).startsWith(`${w} (`)))
}

const YES = /^(true|pravda|ano|a|yes|x|1|✓|✔)$/i
const ALL = /^(vše|vse|všechny|vsechny|všechny země|all|ano|x|✓|✔)$/i

/** A date as typed or shown by the sheet; null when it is not one. */
export function sheetDate(raw: string): ISODate | null {
  const s = raw.trim()
  if (!s) return null
  // '1.12.2026' without spaces, as people type it.
  return parseDate(s) ?? parseDate(s.replace(/\.(?=\d)/g, '. '))
}

/** Picks the list's spelling of a value typed in any case; unknown values stay as typed. */
function canonical(values: string[], known: string[]): string[] {
  const byNorm = new Map(known.map((k) => [norm(k), k]))
  return uniq(values.map((v) => byNorm.get(norm(v)) ?? v))
}

/** Stable short code from text, for IDs of rows that have none yet. */
export function shortHash(text: string): string {
  let h1 = 0x811c9dc5, h2 = 0x01000193
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 16777619)
    h2 = Math.imul(h2 ^ c, 2246822519)
  }
  return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)).toUpperCase().slice(0, 10)
}

/**
 * Lists of the drop-downs: one column per list, found by header. A missing or empty column falls back to the defaults.
 * „Skupina kanálu“ goes with „Kanály“ row by row: the group of the channel on the same row.
 */
export function parseLists(grid: string[][]): Lists {
  const headers = grid[0] ?? []
  const cell = (r: string[], c: number) => (c < 0 ? '' : String(r[c] ?? '').trim())
  const column = (names: string[], fallback: string[]) => {
    const c = findColumn(headers, names)
    const values = c < 0 ? [] : uniq(grid.slice(1).map((r) => cell(r, c)).filter(Boolean))
    return values.length ? values : fallback
  }
  const channels = column(['Kanály'], DEFAULT_LISTS.channels)
  const channelCol = findColumn(headers, ['Kanály'])
  const groupCol = findColumn(headers, ['Skupina kanálu', 'Skupiny kanálů', 'Skupina'])
  const named = new Map(grid.slice(1).flatMap((r) => (cell(r, channelCol) && cell(r, groupCol) ? [[cell(r, channelCol), cell(r, groupCol)] as const] : [])))
  return {
    akceTypes: column(['Typy akcí', 'Typy akce'], DEFAULT_LISTS.akceTypes),
    channels,
    channelGroups: groupChannels(channels, named),
    stores: column(['Prodejny'], DEFAULT_LISTS.stores),
    domains: column(['Značky a země', 'Domény'], DEFAULT_LISTS.domains),
  }
}

interface Reader {
  get(key: keyof typeof COL): string
  link(key: keyof Links): string
  domains(): string[]
}

function reader(table: SheetTable, cells: string[], lists: Lists): Reader {
  const at = (c: number) => (c < 0 ? '' : String(cells[c] ?? '').trim())
  const cols = new Map<string, number>()
  const col = (key: string, names: readonly string[]) => {
    if (!cols.has(key)) cols.set(key, findColumn(table.headers, names))
    return cols.get(key)!
  }
  return {
    get: (key) => at(col(key, COL[key])),
    link: (key) => at(col(`link:${key}`, LINK_COLS[key])),
    // One column per brand, headed by the brand's name: country codes ('CZ, SK') or 'vše' for every country of the brand.
    domains: () => domainsByBrand(lists.domains).flatMap(([brand, ofBrand]) => {
      const raw = at(col(`brand:${brand}`, [brand]))
      if (!raw) return []
      if (ALL.test(raw)) return ofBrand
      return splitList(raw).map((code) => ofBrand.find((d) => norm(d) === norm(`${brand} ${code}`)) ?? `${brand} ${code.toUpperCase()}`)
    }),
  }
}

interface Dated {
  row: number
  name: string
  dateFrom: ISODate
  dateTo: ISODate
}

/** Name and dates of a row, or what is wrong with them. */
function dated(tab: Tab, row: number, r: Reader, problems: Problem[]): Dated | null {
  const name = r.get('name')
  const fromRaw = r.get('from'), toRaw = r.get('to')
  const label = name || '(bez názvu)'
  const problem = (text: string) => {
    problems.push({ tab, row, name: label, text, hidden: true })
    return null
  }
  if (!name) return problem('chybí název')
  const dateFrom = sheetDate(fromRaw)
  if (!dateFrom) return problem(fromRaw ? `„${fromRaw}“ ve sloupci Od není datum` : 'chybí datum Od')
  const dateTo = toRaw ? sheetDate(toRaw) : dateFrom
  if (!dateTo) return problem(`„${toRaw}“ ve sloupci Do není datum`)
  if (dateTo < dateFrom) return problem('datum Do je dřív než Od')
  return { row, name, dateFrom, dateTo }
}

const links = (r: Reader): Links => {
  const l = emptyLinks()
  for (const key of Object.keys(l) as (keyof Links)[]) l[key] = r.link(key)
  return l
}

/** Rows without an ID, or with one another row already has, get a stable new one; the app writes it into the sheet. */
function idOf(tab: Tab, d: Dated, raw: string, seen: Set<string>, fills: IdFill[]): string {
  if (raw && !seen.has(raw)) {
    seen.add(raw)
    return raw
  }
  let id = `${tab === TABS.akce ? 'A' : 'P'}-${shortHash(`${tab}|${d.row}|${d.name}|${d.dateFrom}`)}`
  while (seen.has(id)) id += 'X'
  seen.add(id)
  fills.push({ tab, row: d.row, id, name: d.name, was: raw })
  return id
}

const amount = (raw: string): number => Math.max(0, Math.round(parseNumber(raw) ?? 0))

const missingColumns = (tab: Tab, table: SheetTable): Problem[] =>
  REQUIRED[tab].filter((k) => findColumn(table.headers, COL[k]) < 0).map((k) => ({ tab, row: 0, name: '', text: `v listu chybí sloupec „${COL[k][0]}“`, hidden: true }))

export function parseAkce(table: SheetTable, lists: Lists, problems: Problem[], fills: IdFill[]): Akce[] {
  const missing = missingColumns(TABS.akce, table)
  if (missing.length) {
    problems.push(...missing)
    return []
  }
  const seen = new Set<string>()
  const out: Akce[] = []
  // Without the money columns (the copy for people outside the finance list) costs are unknown, not zero.
  const hasCosts = costColumns(table.headers).length > 0
  for (const { row, cells } of table.rows) {
    const r = reader(table, cells, lists)
    const d = dated(TABS.akce, row, r, problems)
    if (!d) continue
    const costs: Costs | undefined = hasCosts
      ? { brand: amount(r.get('brandCost')), performance: amount(r.get('performanceCost')), indirect: amount(r.get('indirectCost')), note: r.get('costNote') }
      : undefined
    out.push({
      id: idOf(TABS.akce, d, r.get('id'), seen, fills),
      row,
      name: d.name,
      type: canonical([r.get('type') || 'Bez typu'], lists.akceTypes)[0],
      dateFrom: d.dateFrom,
      dateTo: d.dateTo,
      domains: r.domains(),
      stores: canonical(splitList(r.get('stores')), lists.stores),
      benefit: r.get('benefit'),
      info: r.get('info'),
      links: links(r),
      costs,
    })
  }
  return out
}

/** Days between two date ranges; 0 when they overlap. */
function gap(a: { dateFrom: ISODate; dateTo: ISODate }, b: { dateFrom: ISODate; dateTo: ISODate }): number {
  if (a.dateFrom <= b.dateTo && b.dateFrom <= a.dateTo) return 0
  return a.dateTo < b.dateFrom ? diffDays(a.dateTo, b.dateFrom) : diffDays(b.dateTo, a.dateFrom)
}

/** The plan item a publication names. Names repeat over the years (Black Friday), so the closest one in time wins. */
export function akceFor(name: string, pub: { dateFrom: ISODate; dateTo: ISODate }, akce: Akce[]): Akce | null {
  const same = akce.filter((a) => norm(a.name) === norm(name))
  if (!same.length) return null
  return same.reduce((best, a) => (gap(a, pub) < gap(best, pub) ? a : best))
}

export function parsePublikace(table: SheetTable, lists: Lists, akce: Akce[], problems: Problem[], fills: IdFill[]): Publikace[] {
  const missing = missingColumns(TABS.publikace, table)
  if (missing.length) {
    problems.push(...missing)
    return []
  }
  const seen = new Set<string>()
  const out: Publikace[] = []
  for (const { row, cells } of table.rows) {
    const r = reader(table, cells, lists)
    const d = dated(TABS.publikace, row, r, problems)
    if (!d) continue
    const akceName = r.get('akce')
    const parent = akceName ? akceFor(akceName, d, akce) : null
    if (akceName && !parent) problems.push({ tab: TABS.publikace, row, name: d.name, text: `akce „${akceName}“ v listu Akce není, publikace se ukazuje bez ní`, hidden: false })
    out.push({
      id: idOf(TABS.publikace, d, r.get('id'), seen, fills),
      row,
      name: d.name,
      dateFrom: d.dateFrom,
      dateTo: d.dateTo,
      channels: canonical([...splitList(r.get('channel')), ...splitList(r.get('moreChannels'))], lists.channels),
      domains: r.domains(),
      stores: canonical(splitList(r.get('stores')), lists.stores),
      akceId: parent?.id ?? null,
      description: r.get('description'),
      links: links(r),
      ready: YES.test(r.get('ready')),
    })
  }
  return out
}

/** Values used in the plan but missing from a list are added at its end, so the filters offer them too. */
function withUsed(list: string[], used: string[]): string[] {
  const known = new Set(list.map(norm))
  return [...list, ...uniq(used.filter((u) => !known.has(norm(u)))).sort((a, b) => a.localeCompare(b, 'cs'))]
}

const nextRow = (t: SheetTable) => Math.max(1, ...t.rows.map((r) => r.row)) + 1

/** The whole plan from the three tabs as read (displayed values, header in row 1). */
export function parsePlan(grids: { publikace: string[][]; akce: string[][]; seznamy: string[][] }): PlanData {
  const base = parseLists(grids.seznamy)
  const problems: Problem[] = []
  const fills: IdFill[] = []
  const akceTable = toTable(grids.akce)
  const pubTable = toTable(grids.publikace)
  const akce = parseAkce(akceTable, base, problems, fills)
  const publikace = parsePublikace(pubTable, base, akce, problems, fills)
  const items = [...akce, ...publikace]
  const channels = withUsed(base.channels, publikace.flatMap((p) => p.channels))
  const lists: Lists = {
    akceTypes: withUsed(base.akceTypes, akce.map((a) => a.type)),
    channels,
    // A channel typed into the plan but missing from the list gets its default group, or Ostatní.
    channelGroups: groupChannels(channels, groupOf(base.channelGroups)),
    stores: withUsed(base.stores, items.flatMap((i) => i.stores)),
    domains: withUsed(base.domains, items.flatMap((i) => i.domains)),
  }
  return { publikace, akce, lists, problems, fills, nextRow: { Publikace: nextRow(pubTable), Akce: nextRow(akceTable) } }
}

/** Address of the plan's spreadsheet; with a tab and a row it opens right on that row. */
export function sheetUrl(spreadsheetId: string, gid?: number, row?: number): string {
  const base = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`
  if (gid == null) return base
  return `${base}#gid=${gid}${row ? `&range=A${row}` : ''}`
}

/** Ranges that are read in one call. */
export const PLAN_RANGES = [`${sheetRef(TABS.publikace)}!A1:AZ`, `${sheetRef(TABS.akce)}!A1:AZ`, `${sheetRef(TABS.seznamy)}!A1:Z`]

/**
 * Where the IDs go and which of them may still be written. Rows may have been sorted or edited since the read, so
 * a row gets its ID only if it still has the same name and the same ID cell as when it was read.
 */
export function idWrites(tab: Tab, headers: string[], ids: string[][], names: string[][], fills: IdFill[]): { range: string; values: (string | null)[][] } | null {
  const idCol = findColumn(headers, COL.id), nameCol = findColumn(headers, COL.name)
  if (idCol < 0 || nameCol < 0) return null
  if (findColumn([ids[0]?.[0] ?? ''], COL.id) < 0 || findColumn([names[0]?.[0] ?? ''], COL.name) < 0) return null
  const ok = fills.filter((f) => f.tab === tab && norm(names[f.row - 1]?.[0]) === norm(f.name) && String(ids[f.row - 1]?.[0] ?? '').trim() === f.was)
  if (!ok.length) return null
  const byRow = new Map(ok.map((f) => [f.row, f.id]))
  const first = Math.min(...byRow.keys()), last = Math.max(...byRow.keys())
  const letter = colLetter(idCol)
  return {
    range: `${sheetRef(tab)}!${letter}${first}:${letter}${last}`,
    values: Array.from({ length: last - first + 1 }, (_, i) => [byRow.get(first + i) ?? null]),
  }
}

/** Ranges of the ID and name columns of a tab, to check the rows again right before writing IDs. */
export function idCheckRanges(tab: Tab, headers: string[]): [string, string] | null {
  const idCol = findColumn(headers, COL.id), nameCol = findColumn(headers, COL.name)
  if (idCol < 0 || nameCol < 0) return null
  const col = (c: number) => `${sheetRef(tab)}!${colLetter(c)}1:${colLetter(c)}`
  return [col(idCol), col(nameCol)]
}

/** The tabs whose link columns are read with the addresses behind their texts (same ranges as their values). */
export const LINK_RANGES = PLAN_RANGES.slice(0, 2)

/** Columns of a tab that hold links, by header. */
function linkColumns(headers: string[]): { col: number; header: string }[] {
  return Object.values(LINK_COLS).flatMap((names) => {
    const col = findColumn(headers, names)
    return col < 0 ? [] : [{ col, header: String(headers[col]).trim() }]
  })
}

/**
 * A link cell may show a short text (its column's name) with the address behind it. The parser needs the address,
 * so in link columns the text is swapped for the address behind it. Other columns keep their text.
 */
export function withLinks(grid: string[][], links?: (string | null)[][] | null): string[][] {
  if (!links || !grid.length) return grid
  const cols = linkColumns(grid[0])
  if (!cols.length) return grid
  return grid.map((row, r) => {
    if (r === 0) return row
    let out = row
    for (const { col } of cols) {
      const url = links[r]?.[col]?.trim()
      if (!url || !isWebLink(url) || url === String(row[col] ?? '').trim()) continue
      if (out === row) out = [...row]
      while (out.length <= col) out.push('')
      out[col] = url
    }
    return out
  })
}

/** A link cell that shows a whole address; the app puts the column's name there instead, with the address behind it. */
export interface LongLink {
  tab: Tab
  row: number
  col: number
  url: string
  label: string
}

/** Link cells of a tab (as read, before `withLinks`) that hold nothing but a web address. */
export function longLinks(tab: Tab, grid: string[][]): LongLink[] {
  const cols = linkColumns(grid[0] ?? [])
  return grid.slice(1).flatMap((row, i) => cols.flatMap(({ col, header }) => {
    const text = String(row[col] ?? '').trim()
    return isWebLink(text) ? [{ tab, row: i + 2, col, url: text, label: header }] : []
  }))
}

/** Range of one column of a tab, from its header down. */
export const columnRange = (tab: Tab, col: number): string => `${sheetRef(tab)}!${colLetter(col)}1:${colLetter(col)}`

/**
 * The cells that may still be shortened: the column has the same header and the cell the same address as when they
 * were read. `columns` holds the columns read again right before writing, in the order of `cols`.
 */
export function stillLong(links: LongLink[], cols: number[], columns: string[][][]): LongLink[] {
  return links.filter((l) => {
    const column = columns[cols.indexOf(l.col)] ?? []
    return norm(column[0]?.[0]) === norm(l.label) && String(column[l.row - 1]?.[0] ?? '').trim() === l.url
  })
}

/** The spreadsheets.batchUpdate request that shows the column's name in the cell, with the address as its link. */
export const shortLinkRequest = (sheetId: number, l: LongLink): object => ({
  updateCells: {
    range: { sheetId, startRowIndex: l.row - 1, endRowIndex: l.row, startColumnIndex: l.col, endColumnIndex: l.col + 1 },
    rows: [{ values: [{ userEnteredValue: { stringValue: l.label }, textFormatRuns: [{ startIndex: 0, format: { link: { uri: l.url } } }] }] }],
    fields: 'userEnteredValue,textFormatRuns',
  },
})

/** For a date to show in a sheet cell, as Czech Google Sheets displays it. */
export const sheetDateText = (d: ISODate): string => {
  const x = fromISO(d)
  return `${x.getUTCDate()}. ${x.getUTCMonth() + 1}. ${x.getUTCFullYear()}`
}
