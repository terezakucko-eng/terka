import { parseOrderTab, parsePromoGrid, parseShareOfVoice, type GridReport, type OrderPoint, type OrderReport, type Promo, type SovPoint, type SovReport } from '../lib/competitorHistory'
import { sheetRef } from '../lib/parse'
import { SheetError } from './sheets'

/**
 * The two older spreadsheets behind the competitor report. The app only ever reads them, under the account of the
 * person who is signed in; they are not secrets, who may open them is decided by Google.
 */
export const HISTORY_SHEETS = {
  tracking: { id: '194jOrhYnTQA3vPqf-iHHL2F4H8_oBwTktq6Q7uw4n5I', label: 'Sledování konkurence (akce a ceny od roku 2020)', name: 'Sledování konkurence' },
  shareOfVoice: { id: '1cYBGJaFLl1HdniZfXl3CQpjX_eYgfBcRS_y-fqxXags', label: 'Podíl hlasu v Googlu 2024–2026', name: 'Podíl hlasu v Googlu' },
} as const

export type HistorySheet = keyof typeof HISTORY_SHEETS

export const sheetUrl = (sheet: HistorySheet): string => `https://docs.google.com/spreadsheets/d/${HISTORY_SHEETS[sheet].id}/edit`

/** A range of one of the two sheets as the sheet displays it. There is no way to write through this. */
export type HistoryReader = (sheet: HistorySheet, range: string) => Promise<string[][]>

/** Tabs of the tracking sheet that hold promotions, and the channel of a block that has no title of its own. */
export const PROMO_TABS = [
  { tab: 'mktg. akce-měs.', channel: 'Web, měsíční přehled', range: 'A1:AZ3000' },
  { tab: 'týdenní mktg akce', channel: 'Web, týdenní přehled', range: 'A1:AZ3000' },
] as const

/** Monthly test orders of the e-shops, one tab per country, in the tracking sheet. */
export const ORDER_TABS = [{ tab: 'Zkušeb.obj.CZ-měs.', market: 'CZ' }, { tab: 'Zkušeb.obj.SK-měs.', market: 'SK' }] as const

/** One tab per country in the share-of-voice sheet. */
export const SOV_TABS = [{ tab: 'ČR', market: 'CZ' }, { tab: 'SK', market: 'SK' }] as const

/** The sheet's own notes on how the share of voice was measured; shown as they are. */
export const SOV_NOTES_TAB = 'Metodika'

export interface HistoryProblem { sheet: HistorySheet; tabs: string[]; text: string }

export interface CompetitorHistory {
  promos: Promo[]
  sov: SovPoint[]
  sovNotes: string[]
  grids: GridReport[]
  sovTabs: SovReport[]
  orders: OrderPoint[]
  orderTabs: OrderReport[]
  /** Why a sheet or tab is missing from the report; everything else still works. */
  problems: HistoryProblem[]
}

const text = (rows: string[][]): string[][] => rows.map((r) => r.map((c) => String(c ?? '')))

/** Reads both sheets tab by tab. A tab that cannot be read or has changed shape becomes a note, never an error. */
export async function loadCompetitorHistory(read: HistoryReader): Promise<CompetitorHistory> {
  const out: CompetitorHistory = { promos: [], sov: [], sovNotes: [], grids: [], sovTabs: [], orders: [], orderTabs: [], problems: [] }
  const problem = (sheet: HistorySheet, tab: string, why: string) => {
    const same = out.problems.find((p) => p.sheet === sheet && p.text === why)
    if (same) same.tabs.push(tab)
    else out.problems.push({ sheet, tabs: [tab], text: why })
  }
  const tab = async (sheet: HistorySheet, name: string, range: string, optional = false): Promise<string[][] | null> => {
    try {
      return text(await read(sheet, `${sheetRef(name)}!${range}`))
    } catch (e) {
      if (!optional) problem(sheet, name, e instanceof SheetError ? e.message : 'Tabulku se nepodařilo načíst. Zkus to znovu.')
      return null
    }
  }

  const [grids, sovs, notes, orders] = await Promise.all([
    Promise.all(PROMO_TABS.map((t) => tab('tracking', t.tab, t.range))),
    Promise.all(SOV_TABS.map((t) => tab('shareOfVoice', t.tab, 'A1:AZ600'))),
    tab('shareOfVoice', SOV_NOTES_TAB, 'A1:A60', true),
    Promise.all(ORDER_TABS.map((t) => tab('tracking', t.tab, 'A1:CZ600'))),
  ])

  grids.forEach((matrix, i) => {
    if (!matrix) return
    const t = PROMO_TABS[i]
    const { promos, report } = parsePromoGrid(matrix, { tab: t.tab, channel: t.channel, source: `${HISTORY_SHEETS.tracking.name}, list „${t.tab}“` })
    out.grids.push(report)
    if (!report.found) problem('tracking', t.tab, 'List vypadá jinak než dřív: chybí v něm sloupec „Datum“ s konkurenty vedle něj, proto se z něj nic nenačetlo.')
    out.promos.push(...promos)
  })
  sovs.forEach((matrix, i) => {
    if (!matrix) return
    const t = SOV_TABS[i]
    const { points, report } = parseShareOfVoice(matrix, t)
    out.sovTabs.push(report)
    if (!report.found) problem('shareOfVoice', t.tab, 'List vypadá jinak než dřív: chybí v něm sloupec „Měsíc“ nebo sloupce končící na „SoV“, proto se z něj nic nenačetlo.')
    out.sov.push(...points)
  })
  out.sovNotes = (notes ?? []).map((r) => (r[0] ?? '').trim()).filter(Boolean)
  orders.forEach((matrix, i) => {
    if (!matrix) return
    const t = ORDER_TABS[i]
    const { points, report } = parseOrderTab(matrix, t)
    out.orderTabs.push(report)
    if (!report.found) problem('tracking', t.tab, 'List vypadá jinak než dřív: chybí v něm řádek s adresami e-shopů a sloupci „Objednáno kusů“, proto se z něj nic nenačetlo.')
    out.orders.push(...points)
  })
  return out
}
