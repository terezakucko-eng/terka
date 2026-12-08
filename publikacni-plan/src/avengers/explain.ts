import { fKc, fN, fP, fS } from './format'
import type { TrhRow } from './model'

/**
 * Plain-language reading of the revenue gap. Revenue is "people on the site × how many of them buy × how much one
 * of them spends"; the gap to plan is split into those three parts (visits, conversion, order value). This file
 * turns the numbers into sentences a person who never heard the words "conversion" or "AOV" can follow.
 */

export type CauseKey = 'vis' | 'cr' | 'aov'

export const CAUSE_KEY: Record<string, CauseKey> = { 'návštěvy': 'vis', konverze: 'cr', 'hodnota objednávky': 'aov' }

/** `term` is the word used in the sheet and elsewhere in the app; `col` is the short column heading. */
export const CAUSE_TITLE: Record<CauseKey, { term: string; ask: string; col: string; short: string; bad: string }> = {
  vis: { term: 'návštěvy', ask: 'Kolik lidí přišlo na web', col: 'Lidí na webu', short: 'návštěvnost', bad: 'málo lidí na webu' },
  cr: { term: 'konverzní poměr', ask: 'Kolik z nich nakoupilo', col: 'Kolik z nich nakoupí', short: 'podíl nakupujících', bad: 'málo lidí, kteří nakoupí' },
  aov: { term: 'hodnota objednávky', ask: 'Za kolik nakoupili', col: 'Za kolik nakoupí', short: 'hodnota objednávky', bad: 'nízká hodnota objednávky (lidé nakupují za míň)' },
}

export interface Cause {
  key: CauseKey
  term: string
  ask: string
  effect: number
  /** Whether this part takes revenue away from the plan, adds to it, or does not matter. */
  verdict: 'bere' | 'přidává' | 'nic'
  /** One sentence with the plan and the actual value of this part. */
  fact: string
}

const same = (x: number, y: number, eps = 0.5) => Math.abs(x - y) < eps
const rounded = (v: number) => Math.round(v)

function fact(key: CauseKey, t: TrhRow): string {
  if (key === 'vis') {
    if (t.vis == null || t.vis_t == null) return 'Chybí plán nebo skutečnost návštěv.'
    if (same(t.vis, t.vis_t)) return `Na web přišlo ${fN(t.vis)} lidí, přesně podle plánu.`
    const d = Math.abs(rounded(t.vis - t.vis_t))
    return `Na web přišlo ${fN(t.vis)} lidí, plán počítal s ${fN(t.vis_t)}. To je o ${fN(d)} ${t.vis < t.vis_t ? 'méně' : 'více'}.`
  }
  if (key === 'cr') {
    if (t.cr == null || t.cr_t == null) return 'Chybí plán nebo skutečnost konverze.'
    if (same(t.cr, t.cr_t, 0.005)) return `Nakoupilo ${fP(t.cr, 2)} návštěvníků, přesně podle plánu.`
    return `Nakoupilo ${fP(t.cr, 2)} návštěvníků (tedy asi ${Math.round(t.cr)} ze 100), plán počítal s ${fP(t.cr_t, 2)}. Nakupuje ${t.cr < t.cr_t ? 'méně' : 'více'} lidí, než se čekalo.`
  }
  if (t.aov == null || t.aov_t == null) return 'Chybí plán nebo skutečnost hodnoty objednávky.'
  if (same(t.aov, t.aov_t)) return `Jedna objednávka má průměrně ${fKc(t.aov)}, přesně podle plánu.`
  return `Jedna objednávka má průměrně ${fKc(t.aov)}, plán počítal s ${fKc(t.aov_t)}. Lidé nakupují za ${t.aov < t.aov_t ? 'méně' : 'více'}, než se čekalo.`
}

/** The three parts of the gap in the fixed order visits, conversion, order value; null when the data cannot be split. */
export function causes(t: TrhRow | undefined): Cause[] | null {
  if (!t || t.ef_vis == null || t.ef_cr == null || t.ef_aov == null) return null
  const effects: Record<CauseKey, number> = { vis: t.ef_vis, cr: t.ef_cr, aov: t.ef_aov }
  return (['vis', 'cr', 'aov'] as CauseKey[]).map((key) => {
    const effect = effects[key]
    return {
      key, term: CAUSE_TITLE[key].term, ask: CAUSE_TITLE[key].ask, effect,
      verdict: rounded(effect) < 0 ? 'bere' : rounded(effect) > 0 ? 'přidává' : 'nic',
      fact: fact(key, t),
    }
  })
}

/** What to show in the "main reason" column of one market. */
export function mainReason(t: TrhRow): { text: string; kind: 'bad' | 'ok' | 'none' } {
  const key = CAUSE_KEY[t.pricina]
  // the explanation in brackets is for the cards; a list of markets only needs the short name of the reason
  if (key) return { text: CAUSE_TITLE[key].bad.replace(/ \(.*\)$/, '').replace(/^./, (c) => c.toUpperCase()), kind: 'bad' }
  if (t.pricina === 'plán splněn') return { text: 'Plán se plní', kind: 'ok' }
  if (t.pricina === 'splněn od 1. dne, odhad měsíce ne') return { text: 'Od 1. dne se plní, odhad celého měsíce ne', kind: 'ok' }
  if (t.pricina === 'chybí data') return { text: 'Chybí data na rozklad', kind: 'none' }
  return { text: t.pricina || '–', kind: 'none' }
}

/** Text pieces; an object is shown in bold. */
export type Seg = string | { b: string }

/**
 * The answer first, in two or three sentences: how big is the gap, what causes it, which market is the worst.
 * Returns no paragraphs when the plan is met or the data is missing.
 */
export function summary(total: TrhRow | undefined, markets: TrhRow[]): Seg[][] {
  if (!total || total.rozdil_mtd == null) return []
  const net = total.rozdil_mtd
  const cs = causes(total)
  if (net >= 0) {
    return [[`Od 1. dne je tržba nad plánem o `, { b: fKc(net) }, `. Plán se plní.`]]
  }
  const out: Seg[][] = []
  const first: Seg[] = [`Od 1. dne chybí do plánu `, { b: fKc(-net) }]
  if (total.plneni_mtd != null) first.push(` (tržba je na ${fP(total.plneni_mtd, 0)} plánu)`)
  first.push('.')
  out.push(first)
  if (cs) {
    const takes = cs.filter((c) => c.verdict === 'bere').sort((a, b) => a.effect - b.effect)
    const gives = cs.filter((c) => c.verdict === 'přidává').sort((a, b) => b.effect - a.effect)
    if (takes.length) {
      const main = takes[0]
      const p: Seg[] = [`Nejvíc za to může `, { b: CAUSE_TITLE[main.key].bad }, ` (${fS(main.effect)}).`]
      if (takes.length > 1) p.push(` Menší díl má ${takes.slice(1).map((c) => `${CAUSE_TITLE[c.key].bad} (${fS(c.effect)})`).join(' a ')}.`)
      if (gives.length) p.push(` Naopak plán zlepšuje ${gives.map((c) => `${CAUSE_TITLE[c.key].short} (${fS(c.effect)})`).join(' a ')}.`)
      out.push(p)
    }
  }
  const worst = [...markets].filter((m) => m.trh !== 'TOTAL' && m.rozdil_mtd != null).sort((a, b) => (a.rozdil_mtd ?? 0) - (b.rozdil_mtd ?? 0))[0]
  if (worst && (worst.rozdil_mtd ?? 0) < 0) {
    const share = Math.round(((worst.rozdil_mtd ?? 0) / net) * 100)
    out.push([`Nejvíc plánu chybí na trhu `, { b: worst.trh }, ` (${fS(worst.rozdil_mtd)}`, share >= 10 && share <= 100 ? `, to je ${share} % celého rozdílu` : '', `).`])
  }
  return out
}
