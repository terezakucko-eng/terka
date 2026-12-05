import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { isDemo } from '../config'
import { onSheetsToken, sheetsToken } from '../google/sheetsAuth'
import { type CalendarOverlay, holidayCountries, marketingBars, NO_OVERLAY, type PlanData, readPlanData, rivalBars, shownHolidays } from '../lib/calendarLayers'
import { type ISODate } from '../lib/dates'
import { type Filters } from '../lib/filters'
import { type Layers } from '../lib/layers'
import { exampleSeed, MemorySheets } from '../marketing/data/mockApi'
import { SheetError, type SheetsApi } from '../marketing/data/sheets'
import { marketingApi, SPREADSHEET_ID } from '../marketing/MarketingView'

/**
 * The marketing plan's spreadsheet as the calendar layers see it. `disconnected` = the person has not let the app
 * use their Google Sheets in this visit; connecting is done in the Marketingový plán tab, never from here.
 */
export type SheetLayers =
  | { status: 'off' | 'disconnected' | 'loading' }
  | { status: 'error'; message: string; retry: () => void }
  | { status: 'ready'; data: PlanData }

/** A reading this fresh is shown again without asking the sheet. */
const FRESH_MS = 5 * 60 * 1000

let api: SheetsApi | null = null
let cache: { data: PlanData; at: number } | null = null

/** The preview shows the same example plan as its Marketingový plán tab. */
const source = (): SheetsApi => (api ??= isDemo ? new MemorySheets(exampleSeed()) : marketingApi(SPREADSHEET_ID, sheetsToken))

/** Reads the sheet only while `enabled` (a layer that needs it is on) and never opens a Google sign-in. */
export function useSheetLayers(enabled: boolean): SheetLayers {
  const connected = useSyncExternalStore(onSheetsToken, () => isDemo || sheetsToken() !== null)
  const [result, setResult] = useState<{ data: PlanData | null; error: string | null }>(() => ({ data: cache?.data ?? null, error: null }))
  const [attempt, setAttempt] = useState(0)
  const wanted = enabled && connected

  useEffect(() => {
    if (!wanted || (cache && Date.now() - cache.at < FRESH_MS)) return
    let alive = true
    readPlanData(source()).then(
      (data) => {
        cache = { data, at: Date.now() }
        if (alive) setResult({ data, error: null })
      },
      (e: unknown) => {
        // An expired permission shows as "not connected". What was read before stays on screen.
        if (!alive || (e instanceof SheetError && e.code === 'needs_reauth')) return
        setResult((r) => (r.data ? r : { data: null, error: e instanceof SheetError ? e.message : 'Něco se nepovedlo. Zkus to znovu.' }))
      },
    )
    return () => {
      alive = false
    }
  }, [wanted, attempt])

  const retry = useCallback(() => {
    setResult((r) => ({ ...r, error: null }))
    setAttempt((n) => n + 1)
  }, [])

  if (!enabled) return { status: 'off' }
  if (result.data) return { status: 'ready', data: result.data }
  if (!connected) return { status: 'disconnected' }
  if (result.error) return { status: 'error', message: result.error, retry }
  return { status: 'loading' }
}

/**
 * Everything the read-only layers add to the calendar, under the calendar's own filters. `active` is false on
 * screens without a calendar, so nothing is read there. Budgets go in only for people with the finance access.
 */
export function useCalendarOverlay(layers: Layers, active: boolean, filters: Filters, domains: string[], money: boolean, today: ISODate): { overlay: CalendarOverlay; sheet: SheetLayers } {
  const sheet = useSheetLayers(active && (layers.marketing || layers.konkurence))
  const data = sheet.status === 'ready' ? sheet.data : null
  const overlay = useMemo<CalendarOverlay>(() => {
    if (!active) return NO_OVERLAY
    return {
      holidays: layers.svatky ? (year) => shownHolidays(year, filters, domains) : null,
      holidayCountries: layers.svatky ? holidayCountries(filters, domains) : [],
      marketing: layers.marketing ? (data ? marketingBars(data, filters, today, money) : []) : null,
      rivals: layers.konkurence ? (data ? rivalBars(data, filters) : []) : null,
    }
  }, [active, layers, filters, domains, data, today, money])
  return { overlay, sheet }
}
