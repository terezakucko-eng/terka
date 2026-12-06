import { useEffect, useSyncExternalStore } from 'react'
import { isDemo } from '../config'
import { dropSheetsToken, onSheetsToken, sheetsToken } from '../google/sheetsAuth'
import { type Cell, restSheets, SheetsError } from '../google/sheetsRest'
import { uniq } from '../lib/model'
import {
  columnRange, idCheckRanges, idWrites, LINK_RANGES, longLinks, parsePlan, PLAN_RANGES, type PlanData, shortLinkRequest, sheetUrl, stillLong, type Tab, TABS,
  withLinks,
} from '../lib/sheetPlan'
import { MemorySheets } from '../marketing/data/mockApi'
import { planExampleSeed } from './planExample'

/** The spreadsheet that holds the plan. Its address is not a secret; who may open it is decided by Google sharing. */
export const PLAN_SHEET_ID = '1yxZsKDEdiimM7EjpYKb6mjRwLlYYR2P0MDaStclsSRU'

/**
 * What the app needs from the spreadsheet: read several ranges at once, write a range, and the tab numbers for links.
 * The preview's sheet in memory has no links under texts, so it does without the last two.
 */
export interface PlanSource {
  batchGet(ranges: string[]): Promise<string[][][]>
  update(range: string, values: Cell[][]): Promise<void>
  sheetIds?(): Promise<Record<string, number>>
  hyperlinks?(ranges: string[]): Promise<(string | null)[][][]>
  batchUpdate?(requests: object[]): Promise<void>
}

export function memorySource(sheets: MemorySheets): PlanSource {
  return {
    batchGet: (ranges) => Promise.all(ranges.map((r) => sheets.getValues(r))),
    update: (range, values) => sheets.updateValues(range, values),
  }
}

let source: PlanSource | null = null
const getSource = (): PlanSource => (source ??= isDemo ? memorySource(new MemorySheets(planExampleSeed())) : restSheets(PLAN_SHEET_ID, sheetsToken))

export interface PlanState {
  data: PlanData | null
  /** When the plan was last read successfully. */
  at: number | null
  error: string | null
  loading: boolean
  /** Tab numbers of the spreadsheet (for links that open a tab); empty until known. */
  gids: Record<string, number>
}

let state: PlanState = { data: null, at: null, error: null, loading: false, gids: {} }
let raw = ''
const listeners = new Set<() => void>()
const set = (patch: Partial<PlanState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}

/**
 * The spreadsheet, or one of its tabs on a row (the first free row when adding). Without the tab numbers the link
 * opens the spreadsheet as it was left. The preview has no real sheet to open.
 */
export function planUrl(tab?: Tab, row?: number): string | undefined {
  if (isDemo) return undefined
  return sheetUrl(PLAN_SHEET_ID, tab ? state.gids[tab] : undefined, row)
}

/** Once Google refused a write (the person may only view the sheet), IDs and links are not tried again in this visit. */
let writeRefused = false

/**
 * Writes the IDs of rows that have none, so a link to an item keeps working after the rows are sorted. Each row is
 * checked again right before: only rows that still hold the same name and ID cell get one.
 */
export async function writeIds(src: PlanSource, data: PlanData, headers: Record<Tab, string[]>): Promise<number> {
  let written = 0
  for (const tab of [TABS.akce, TABS.publikace]) {
    const fills = data.fills.filter((f) => f.tab === tab)
    const ranges = fills.length ? idCheckRanges(tab, headers[tab]) : null
    if (!ranges) continue
    const [ids, names] = await src.batchGet(ranges)
    const write = idWrites(tab, headers[tab], ids, names, fills)
    if (!write) continue
    await src.update(write.range, write.values)
    written += write.values.filter(([v]) => v !== null).length
  }
  return written
}

/**
 * Link cells that show a whole address get the column's name instead, with the address behind it, so the sheet
 * stays narrow. Each cell is checked again right before: only cells that still hold the same address change.
 */
export async function shortenLinks(src: PlanSource, grids: Record<Tab, string[][]>, gids: Record<string, number>): Promise<number> {
  if (!src.batchUpdate) return 0
  const requests: object[] = []
  for (const tab of [TABS.akce, TABS.publikace]) {
    const gid = gids[tab]
    const long = gid == null ? [] : longLinks(tab, grids[tab])
    if (!long.length) continue
    const cols = uniq(long.map((l) => l.col))
    const columns = await src.batchGet(cols.map((c) => columnRange(tab, c)))
    requests.push(...stillLong(long, cols, columns).map((l) => shortLinkRequest(gid, l)))
  }
  if (requests.length) await src.batchUpdate(requests)
  return requests.length
}

const message = (e: unknown) => (e instanceof SheetsError ? e.message : 'Plán se nepodařilo načíst z tabulky. Zkus to znovu.')

let running: Promise<void> | null = null

/** Reads the plan from the spreadsheet; one reading at a time. What was read before stays on screen if this one fails. */
export function loadPlan(): Promise<void> {
  if (running) return running
  set({ loading: true })
  running = (async () => {
    try {
      const src = getSource()
      const needIds = !Object.keys(state.gids).length && src.sheetIds
      const [[publikaceRaw, akceRaw, seznamy], links, gids] = await Promise.all([
        src.batchGet(PLAN_RANGES),
        // Without the addresses behind short texts the plan still shows, only those links are missing until the next reading.
        src.hyperlinks ? src.hyperlinks(LINK_RANGES).catch(() => null) : Promise.resolve(null),
        needIds ? src.sheetIds!().catch(() => state.gids) : Promise.resolve(state.gids),
      ])
      const publikace = withLinks(publikaceRaw, links?.[0]), akce = withLinks(akceRaw, links?.[1])
      const text = JSON.stringify([publikace, akce, seznamy])
      // Nothing changed in the sheet: the screens keep the same records and do not redraw.
      const data = text === raw && state.data ? state.data : parsePlan({ publikace, akce, seznamy })
      raw = text
      set({ data, gids, at: Date.now(), error: null, loading: false })
      if (!writeRefused) {
        const tidy = async () => {
          if (data.fills.length) await writeIds(src, data, { Publikace: publikace[0] ?? [], Akce: akce[0] ?? [] })
          await shortenLinks(src, { Publikace: publikaceRaw, Akce: akceRaw }, gids)
        }
        tidy().catch((e: unknown) => {
          if (e instanceof SheetsError && e.code === 'forbidden') writeRefused = true
        })
      }
    } catch (e) {
      // An expired permission is shown by the Sheets gate as "connect again", not as an error.
      if (e instanceof SheetsError && e.code === 'needs_reauth') {
        dropSheetsToken()
        set({ loading: false })
      } else set({ loading: false, error: message(e) })
    } finally {
      running = null
    }
  })()
  return running
}

/** A reading this fresh is not repeated when the screen opens. */
const FRESH_MS = 30_000
/** While the page is visible the plan is read again this often, so edits in the sheet show up by themselves. */
export const REFRESH_MS = 60_000
/** Coming back to the page reads the plan again if the last reading is older than this. */
const BACK_MS = 10_000

const olderThan = (ms: number) => state.at === null || Date.now() - state.at >= ms

/**
 * The plan as the spreadsheet has it, read again every minute while the page is visible and whenever the person
 * comes back to it. `active` is false on screens that do not show the plan.
 */
export function usePlan(active: boolean): PlanState & { refresh: () => void } {
  const snapshot = useSyncExternalStore(subscribe, () => state)
  const connected = useSyncExternalStore(onSheetsToken, () => isDemo || sheetsToken() !== null)
  useEffect(() => {
    if (!active || !connected) return
    if (olderThan(FRESH_MS)) void loadPlan()
    const visible = () => document.visibilityState === 'visible'
    const timer = setInterval(() => { if (visible() && olderThan(REFRESH_MS - 2000)) void loadPlan() }, REFRESH_MS)
    const back = () => { if (visible() && olderThan(BACK_MS)) void loadPlan() }
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('focus', back)
    }
  }, [active, connected])
  return { ...snapshot, refresh: () => void loadPlan() }
}
