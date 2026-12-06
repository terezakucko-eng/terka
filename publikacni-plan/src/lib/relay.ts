import { costColumns } from './sheetPlan'

/**
 * The plan as the Apps Script "Plán do appky" sends it from the spreadsheet to Firestore, so the app can show it
 * without asking Google for the Sheets permission. The script reads the same ranges the app reads itself, fills
 * missing IDs and shortens links like the app does, and stores the answer in two Firestore documents: the plan for
 * the whole team without money, and the Akce tab with its money columns for the people on the finance list (the
 * same people who see plan_finance, see firestore.rules).
 * Script: scripts/apps-script/plan-do-appky/ (built into plan-do-appky.gs). App side: src/data/planRelay.ts.
 */

/** The spreadsheet that holds the plan. Its address is not a secret; who may open it is decided by Google sharing. */
export const PLAN_SHEET_ID = '1yxZsKDEdiimM7EjpYKb6mjRwLlYYR2P0MDaStclsSRU'

/** Firebase project of the app; the script writes there. */
export const FIREBASE_PROJECT = 'publikacni-plan'

/** Firestore document with the plan without money (collection/document). */
export const RELAY_PATH = 'plan_sheet/current'

/** Firestore document with the Akce tab including its money columns; only the finance list may read it. */
export const RELAY_COSTS_PATH = 'plan_sheet/naklady'

/** Version of what is in the document; the app ignores a document of another version. */
export const RELAY_FORMAT = 1

/** What the script reads from the spreadsheet: values as displayed, link addresses and tab numbers. */
export interface RelayPlan {
  publikace: string[][]
  akce: string[][]
  seznamy: string[][]
  /** Addresses behind short texts in Publikace and Akce, row by row; null where they could not be read. */
  links: [(string | null)[][] | null, (string | null)[][] | null]
  /** Tab titles and their numbers (the gid in a link that opens a tab). */
  gids: Record<string, number>
}

/** The Akce tab as it is, money columns included, with the addresses behind its texts. */
export interface RelayCosts {
  akce: string[][]
  links: (string | null)[][] | null
}

const drop = <T>(grid: T[][], cols: number[]): T[][] => grid.map((r) => r.filter((_, i) => !cols.includes(i)))

/** The plan for the whole team (Akce without the money columns) and the Akce tab for the finance list. */
export function splitCosts(plan: RelayPlan): { open: RelayPlan; costs: RelayCosts } {
  const cols = costColumns(plan.akce[0] ?? [])
  return {
    open: { ...plan, akce: drop(plan.akce, cols), links: [plan.links[0], plan.links[1] && drop(plan.links[1], cols)] },
    costs: { akce: plan.akce, links: plan.links[1] },
  }
}

/** The plan with the Akce tab of the finance list in place of the one without money (when this person may see it). */
export const withCosts = (plan: RelayPlan, costs: RelayCosts | null): RelayPlan =>
  costs ? { ...plan, akce: costs.akce, links: [plan.links[0], costs.links] } : plan

/**
 * The script looks at the spreadsheet after every change and at least every 5 minutes. A document older than this
 * means the script stopped, and the app reads the spreadsheet itself again.
 */
export const RELAY_STALE_MS = 20 * 60 * 1000

/** True if the script looked at the spreadsheet recently (a time far in the future is not trusted either). */
export const relayFresh = (checkedAt: number | null, now = Date.now()): boolean =>
  checkedAt !== null && Number.isFinite(checkedAt) && now - checkedAt < RELAY_STALE_MS && checkedAt - now < 5 * 60 * 1000

const isGrid = (v: unknown): v is string[][] => Array.isArray(v) && v.every((r) => Array.isArray(r) && r.every((c) => typeof c === 'string'))
const isLinks = (v: unknown): v is (string | null)[][] | null =>
  v === null || (Array.isArray(v) && v.every((r) => Array.isArray(r) && r.every((c) => c === null || typeof c === 'string')))

/** The Akce tab with money from its document's JSON, or null if it is not one. */
export function relayCostsOf(value: unknown): RelayCosts | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (v.format !== RELAY_FORMAT || !isGrid(v.akce)) return null
  return { akce: v.akce, links: isLinks(v.links ?? null) ? (v.links ?? null) as RelayCosts['links'] : null }
}

/** The plan from the document's JSON, or null if it is not one (another version, or damaged). */
export function relayPlanOf(value: unknown): RelayPlan | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (v.format !== RELAY_FORMAT || !isGrid(v.publikace) || !isGrid(v.akce) || !isGrid(v.seznamy)) return null
  const links = Array.isArray(v.links) && v.links.length === 2 && isLinks(v.links[0]) && isLinks(v.links[1]) ? v.links as RelayPlan['links'] : [null, null] as RelayPlan['links']
  const gids: Record<string, number> = {}
  if (v.gids && typeof v.gids === 'object') {
    for (const [k, n] of Object.entries(v.gids as Record<string, unknown>)) if (typeof n === 'number' && Number.isInteger(n)) gids[k] = n
  }
  return { publikace: v.publikace, akce: v.akce, seznamy: v.seznamy, links, gids }
}
