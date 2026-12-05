import { CHANNEL_SECTIONS, channelRank, channelSection } from '../lib/metrics'
import { type KanalRow } from './model'

// The channels of one market in the four sections of the daily market overview (paid nonbrand, brand and direct,
// unpaid nonbrand, CRM), so that a channel sits in the same place on every screen of the app.

/** Avengers names some channels differently from the overview; this is the overview's name. */
export function overviewName(kanal: string): string {
  const k = kanal.replace(/\s*\([^)]*\)\s*$/, '')
  if (/^(Google|Seznam) organic brand$/i.test(k)) return 'Brand organic'
  const nonbrand = /^(Google|Seznam) organic nonbrand$/i.exec(k)
  return nonbrand ? `${nonbrand[1]} organic` : k
}

// The kind of a channel in the Avengers sheet, for channels the overview does not name.
const GROUP_OF_KIND: Record<string, string> = { paid: 'Paid', brand: 'Brand & Direct', direct: 'Brand & Direct', crm: 'CRM' }

export const kanalSection = (r: Pick<KanalRow, 'kanal' | 'typ'>): string => channelSection(overviewName(r.kanal), GROUP_OF_KIND[r.typ.trim().toLowerCase()] ?? '')

export interface KanalSection {
  name: string
  /** The section added up; instead of a cause it names the channel that misses plan the most. */
  sum: KanalRow
  rows: KanalRow[]
}

/** A channel with nothing planned and nothing spent or earned is left out. */
const shown = (r: KanalRow): boolean => r.plan !== 0 || r.rr !== 0 || r.sp_plan !== 0 || r.sp_rr !== 0

function addUp(trh: string, name: string, rows: KanalRow[]): KanalRow {
  const sum = (f: (r: KanalRow) => number): number => rows.reduce((a, r) => a + f(r), 0)
  const plan = sum((r) => r.plan), rr = sum((r) => r.rr), sp_plan = sum((r) => r.sp_plan), sp_rr = sum((r) => r.sp_rr)
  const mp1_plan = sum((r) => r.mp1_plan), mp1_rr = sum((r) => r.mp1_rr)
  const rozdil = rr - plan
  const worst = rows.reduce((a, r) => (r.rozdil < a.rozdil ? r : a))
  return {
    trh, kanal: name, druh: 'skupina', typ: '',
    plan, rr, rozdil, plneni: plan > 0 ? (rr / plan) * 100 : null,
    sp_plan, sp_rr, sp_cerp: sp_plan > 0 ? (sp_rr / sp_plan) * 100 : null,
    mp1_plan, mp1_rr, mp1_rozdil: mp1_rr - mp1_plan,
    pno_plan: plan > 0 ? (sp_plan / plan) * 100 : null, pno_real: rr > 0 ? (sp_rr / rr) * 100 : null,
    vis_pct: null, cr_pct: null, aov_pct: null,
    ef_vis: null, ef_cr: null, ef_aov: null,
    pricina: rozdil >= 0 ? (plan > 0 ? 'plán splněn' : '') : worst.rozdil < 0 ? `nejvíc chybí ${worst.kanal}` : '',
  }
}

/**
 * The channels of a market ('VŠE' for all of them) by section, in the overview's order, and the market's total row
 * from the sheet. The sheet's own Σ rows are not used: the sections are added up from the channels they show.
 */
export function kanalSections(all: KanalRow[], trh: string): { sections: KanalSection[]; total: KanalRow | null } {
  const rows = all.filter((r) => r.trh === trh && r.druh === 'kanal' && shown(r))
  const sections = CHANNEL_SECTIONS.map((name) => ({
    name,
    rows: rows.filter((r) => kanalSection(r) === name)
      .sort((a, b) => channelRank(overviewName(a.kanal)) - channelRank(overviewName(b.kanal)) || a.kanal.localeCompare(b.kanal, 'cs')),
  })).filter((s) => s.rows.length).map((s) => ({ ...s, sum: addUp(trh, s.name, s.rows) }))
  return { sections, total: all.find((r) => r.trh === trh && r.druh === 'celkem') ?? null }
}
