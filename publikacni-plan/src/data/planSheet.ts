import { sheetsToken } from '../google/sheetsAuth'
import { restSheets } from '../google/sheetsRest'
import { importFromSheet, type SheetImport } from '../lib/importSheet'
import { LINK_RANGES, parsePlan, PLAN_RANGES, withLinks } from '../lib/sheetPlan'

/**
 * The Google spreadsheet „Publikační plán“, where the plan was kept from 6 Dec 2026 until it moved back into the app.
 * It stays as an archive; the app reads it only for the one-time move (Nastavení → Přenést plán z tabulky).
 */
export const PLAN_SHEET_ID = '1yxZsKDEdiimM7EjpYKb6mjRwLlYYR2P0MDaStclsSRU'

export const PLAN_SHEET_URL = `https://docs.google.com/spreadsheets/d/${PLAN_SHEET_ID}/edit`

/**
 * Reads the three tabs with the person's Google Sheets permission. Link cells that show a short text are read with
 * the address behind it; if those addresses cannot be read the move stops, so no link is lost.
 */
export async function readSheetPlan(): Promise<SheetImport> {
  const src = restSheets(PLAN_SHEET_ID, sheetsToken)
  const [[publikace, akce, seznamy], links] = await Promise.all([src.batchGet(PLAN_RANGES), src.hyperlinks(LINK_RANGES)])
  return importFromSheet(parsePlan({ publikace: withLinks(publikace, links[0]), akce: withLinks(akce, links[1]), seznamy }))
}
