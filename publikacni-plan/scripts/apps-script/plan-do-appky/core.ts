/**
 * What the Apps Script "Plán do appky" does with the spreadsheet, without Apps Script itself, so it can be tested.
 * It reads exactly what the app reads (src/data/planSheet.ts → loadPlan) and tidies the sheet the same way: rows
 * without an ID get one, link cells with a whole address get the column's name with the address behind it.
 * The app's own versions are async (browser); these are the same steps one after another (Apps Script).
 */
import { uniq } from '../../../src/lib/model'
import { type RelayPlan } from '../../../src/lib/relay'
import {
  columnRange, idCheckRanges, idWrites, LINK_RANGES, longLinks, parsePlan, PLAN_RANGES, type PlanData, shortLinkRequest, stillLong, type Tab, TABS, withLinks,
} from '../../../src/lib/sheetPlan'

/** The Google Sheets calls the script makes; each answers right away. */
export interface SheetsCalls {
  batchGet(ranges: string[]): string[][][]
  hyperlinks(ranges: string[]): (string | null)[][][]
  sheetIds(): Record<string, number>
  update(range: string, values: (string | null)[][]): void
  batchUpdate(requests: object[]): void
}

/** The plan as the app would read it. Without the addresses behind short texts the plan still goes, like in the app. */
export function readPlan(api: SheetsCalls): RelayPlan {
  const [publikace = [], akce = [], seznamy = []] = api.batchGet(PLAN_RANGES)
  let links: RelayPlan['links'] = [null, null]
  try {
    const got = api.hyperlinks(LINK_RANGES)
    links = [got[0] ?? null, got[1] ?? null]
  } catch { /* the next reading tries again */ }
  return { publikace, akce, seznamy, links, gids: api.sheetIds() }
}

/** Same as `writeIds` in the app: each row is checked again right before it gets its ID. */
export function writeIds(api: SheetsCalls, data: PlanData, headers: Record<Tab, string[]>): number {
  let written = 0
  for (const tab of [TABS.akce, TABS.publikace]) {
    const fills = data.fills.filter((f) => f.tab === tab)
    const ranges = fills.length ? idCheckRanges(tab, headers[tab]) : null
    if (!ranges) continue
    const [ids, names] = api.batchGet(ranges)
    const write = idWrites(tab, headers[tab], ids, names, fills)
    if (!write) continue
    api.update(write.range, write.values)
    written += write.values.filter(([v]) => v !== null).length
  }
  return written
}

/** Same as `shortenLinks` in the app: only cells that still hold the same address change. */
export function shortenLinks(api: SheetsCalls, grids: Record<Tab, string[][]>, gids: Record<string, number>): number {
  const requests: object[] = []
  for (const tab of [TABS.akce, TABS.publikace]) {
    const gid = gids[tab]
    const long = gid == null ? [] : longLinks(tab, grids[tab])
    if (!long.length) continue
    const cols = uniq(long.map((l) => l.col))
    const columns = api.batchGet(cols.map((c) => columnRange(tab, c)))
    requests.push(...stillLong(long, cols, columns).map((l) => shortLinkRequest(gid, l)))
  }
  if (requests.length) api.batchUpdate(requests)
  return requests.length
}

/** IDs written and links shortened in the spreadsheet. */
export function tidy(api: SheetsCalls, plan: RelayPlan): number {
  const publikace = withLinks(plan.publikace, plan.links[0]), akce = withLinks(plan.akce, plan.links[1])
  const data = parsePlan({ publikace, akce, seznamy: plan.seznamy })
  const ids = writeIds(api, data, { Publikace: publikace[0] ?? [], Akce: akce[0] ?? [] })
  return ids + shortenLinks(api, { Publikace: plan.publikace, Akce: plan.akce }, plan.gids)
}

/** Reads the plan, tidies the sheet and, if anything changed there, reads it again. */
export function collect(api: SheetsCalls): { plan: RelayPlan; tidied: number } {
  const first = readPlan(api)
  const tidied = tidy(api, first)
  return { plan: tidied ? readPlan(api) : first, tidied }
}

/** Rows with something in them (the header row not counted), for the script's log: counts only, never names. */
export const rowCount = (grid: string[][]): number => grid.slice(1).filter((r) => r.some((c) => c.trim())).length
