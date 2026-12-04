/** Export of the plan into a Google spreadsheet: where it goes and how the last run went (plan_export/state). */

export interface ExportRun {
  at: number
  ok: boolean
  akce: number
  publikace: number
  error: string
  trigger: 'schedule' | 'manual'
  /** Who started the run by hand (the GitHub account); empty for the scheduled run. */
  by: string
}

export interface ExportState {
  /** Address of the spreadsheet; '' until one is set. */
  sheet: string
  last: ExportRun | null
}

export const NO_EXPORT: ExportState = { sheet: '', last: null }

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0)

export function normalizeRun(raw: unknown): ExportRun | null {
  const r = (raw ?? {}) as Record<string, unknown>
  if (typeof r.at !== 'number' || !Number.isFinite(r.at)) return null
  return {
    at: r.at,
    ok: r.ok === true,
    akce: count(r.akce),
    publikace: count(r.publikace),
    error: typeof r.error === 'string' ? r.error : '',
    trigger: r.trigger === 'manual' ? 'manual' : 'schedule',
    by: typeof r.by === 'string' ? r.by : '',
  }
}

/** The setting holds a link or a bare id; only an address of Google Sheets is offered as a link. */
export function sheetLink(value: unknown): string {
  if (typeof value !== 'string') return ''
  const v = value.trim()
  if (/^https:\/\/docs\.google\.com\/spreadsheets\/d\/[A-Za-z0-9_-]{20,}(\/\S*)?$/.test(v)) return v
  return /^[A-Za-z0-9_-]{20,}$/.test(v) ? `https://docs.google.com/spreadsheets/d/${v}/edit` : ''
}

export function normalizeExportState(raw: unknown): ExportState {
  const r = (raw ?? {}) as Record<string, unknown>
  return { sheet: sheetLink(r.sheet), last: normalizeRun(r.last) }
}

const plural = (n: number, one: string, few: string, many: string) => `${n.toLocaleString('cs-CZ')} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`

/** "211 akcí a 1 430 publikací" */
export const exportCounts = (run: Pick<ExportRun, 'akce' | 'publikace'>): string =>
  `${plural(run.akce, 'akce', 'akce', 'akcí')} a ${plural(run.publikace, 'publikace', 'publikace', 'publikací')}`
