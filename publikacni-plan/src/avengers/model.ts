/**
 * Avengers: where the plan is not being met. Reads the sheets of the "Google Ads – Performance Avengers" spreadsheet
 * and works out, per market and per channel, how much revenue is missing and why.
 *
 * Revenue = visits × conversion rate × average order value. The gap to plan is split into three effects, one after
 * the other, so the three always add up to exactly the gap:
 *   visits  = (visits − planned visits) × planned CR × planned AOV
 *   CR      = visits × (CR − planned CR) × planned AOV
 *   AOV     = visits × CR × (AOV − planned AOV)
 */

export const SPREADSHEET_ID = '1rHMCXFygdJFRbG0Zoxw4mz9RUB_-h5__J-BcQk28eMg'

export type Grid = string[][]

export const MARKETS = ['RS CZ', 'RS SK', 'SE HU', 'SE RO', 'SE BG', 'SE HR', 'SE SI', 'KS CZ', 'KS SK'] as const
const MARKETS_AND_TOTAL = [...MARKETS, 'TOTAL']

export const CAUSES = ['návštěvy', 'konverze', 'hodnota objednávky'] as const

// ---------- which sheets, which cells ----------

const CZ_MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec']

/** '2026_12' – how the spreadsheet names its monthly sheets. */
export const monthKey = (d: Date = new Date()): string => `${d.getFullYear()}_${String(d.getMonth() + 1).padStart(2, '0')}`

/** 'prosinec 2026' */
export function monthLabel(key: string): string {
  const [y, m] = key.split('_')
  return `${CZ_MONTHS[Number(m) - 1] ?? m} ${y}`
}

/** The current month and the two before it, newest first. */
export function recentMonths(now: Date = new Date(), count = 3): string[] {
  return Array.from({ length: count }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)))
}

/** The ranges to read, in the order `parse` expects them. */
export function ranges(month: string): string[] {
  return [
    `'${month} Přehled trhů'!A2:F8`,
    `'${month} Přehled trhů'!H3:N6`,
    `'${month} Přehled trhů'!A1:P36`,
    `'Křivky – metriky'!A1:W240`,
    `'${month} Kanály výpočet'!A1:Y330`,
    `'${month} Kanály vstupy'!A3:Z300`,
    `'Uzavřené měsíce – data'!A1:Q130`,
  ]
}

// ---------- reading the sheets ----------

/** A sheet is in the wrong month or shaped differently than expected; the message says what to look at. */
export class AvengersError extends Error {}

/** Czech number text to a number; percentages stay in percent. Anything else is "no value". */
export function num(s: unknown): number | null {
  if (s == null || s === '') return null
  if (typeof s === 'number') return Number.isFinite(s) ? s : null
  const t = String(s).replace(/[\s  ]/g, '').replace(/Kč|%/g, '').replace(/^\+/, '').replace('−', '-').replace(',', '.')
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null
}

const text = (v: unknown): string => (v == null ? '' : String(v)).trim()

export interface Stav { datum: string; den: number | null; dnu: number | null; zbyva: number | null; metoda: string; shrnuti: string }

export function parseStav(grid: Grid): Stav {
  const rows = grid.filter((r) => r && r[0]).map((r) => ({
    klic: String(r[0]).replace(/:\s*$/, ''), hodnota: text(r[1]), shrnuti: text(r[3]),
  }))
  const g = (k: string) => rows.find((r) => r.klic === k) ?? { hodnota: '', shrnuti: '' }
  const datum = g('Data k datu').hodnota
  const m = /^(\d+)\./.exec(datum)
  return {
    datum,
    den: Number(g('Den v měsíci').hodnota) || (m ? Number(m[1]) : null),
    dnu: Number(g('Dní v měsíci').hodnota) || null,
    zbyva: Number(g('Zbývá dní').hodnota) || null,
    metoda: g('Metoda runrate').hodnota,
    shrnuti: g('Metoda runrate').shrnuti,
  }
}

export interface Scenar { nazev: string; trzba: number | null; plneni: number | null; mp1: number | null; mp1_plneni: number | null }

export const parseScenare = (grid: Grid): Scenar[] =>
  grid.filter((r) => r && r[0]).map((r) => ({ nazev: String(r[0]), trzba: num(r[3]), plneni: num(r[4]), mp1: num(r[5]), mp1_plneni: num(r[6]) }))

export interface PrehledRow {
  rozsah: 'mesic' | 'mtd'; trh: string
  trzba: number | null; trzba_t: number | null; ppc: number | null; ppc_t: number | null
  ost: number | null; ost_t: number | null; mp1: number | null; mp1_t: number | null
}

/** Two tables below each other: the whole month (run-rate estimate) and the days since the 1st (MTD). */
export function parsePrehled(grid: Grid): PrehledRow[] {
  let rozsah: 'mesic' | 'mtd' | '' = ''
  const rows: PrehledRow[] = []
  for (const r of grid) {
    const a = text(r?.[0])
    if (a.startsWith('CELÝ MĚSÍC')) { rozsah = 'mesic'; continue }
    if (a.startsWith('OD 1. DNE')) { rozsah = 'mtd'; continue }
    if (rozsah && MARKETS_AND_TOTAL.includes(a)) {
      rows.push({ rozsah, trh: a, trzba: num(r[1]), trzba_t: num(r[2]), ppc: num(r[5]), ppc_t: num(r[6]), ost: num(r[9]), ost_t: num(r[10]), mp1: num(r[13]), mp1_t: num(r[14]) })
    }
  }
  return rows
}

export type Metrika = 'trzba' | 'gm' | 'vis' | 'ord' | 'cr' | 'aov'
export interface KrivkaRow { metrika: Metrika; trh: string; den: string; cil: number | null; skutecnost: number | null }

const BLOCKS: [string, Metrika][] = [
  ['TRŽBA', 'trzba'], ['HRUBÁ MARŽE', 'gm'], ['NÁVŠTĚVY', 'vis'], ['OBJEDNÁVKY', 'ord'], ['KONVERZNÍ POMĚR', 'cr'], ['PRŮMĚRNÁ OBJEDNÁVKA', 'aov'],
]

/**
 * Six blocks below each other (revenue, gross margin, visits, orders, CR, AOV), each with a plan and an actual per
 * day and market. The sheet shows one month at a time, switched inside the spreadsheet; its heading names it.
 */
export function parseKrivky(grid: Grid, month: string): KrivkaRow[] {
  const head = text(grid[0]?.[3])
  const label = monthLabel(month)
  if (head && !head.includes(label)) {
    throw new AvengersError(`List „Křivky – metriky“ je v tabulce přepnutý na jiný měsíc než ${label} („${head.slice(0, 40)}“). Přepni ho v tabulce, nebo vyber v appce měsíc, který tabulka ukazuje.`)
  }
  let metrika: Metrika | '' = ''
  const rows: KrivkaRow[] = []
  for (const r of grid) {
    const a = text(r?.[0])
    const block = BLOCKS.find((b) => a.startsWith(b[0]))
    if (block) { metrika = block[1]; continue }
    if (!metrika) continue
    let den: string
    if (/^\d+$/.test(a)) den = a
    else if (a.startsWith('Od 1. dne')) den = 'MTD'
    else if (a.startsWith('Celý měsíc')) den = 'MESIC'
    else continue
    MARKETS_AND_TOTAL.forEach((trh, i) => {
      const cil = num(r[1 + 2 * i])
      const skutecnost = num(r[2 + 2 * i])
      if (cil == null && skutecnost == null) return
      rows.push({ metrika: metrika as Metrika, trh, den, cil, skutecnost })
    })
  }
  return rows
}

export interface KanalRaw {
  trh: string; kanal: string; druh: 'kanal' | 'skupina' | 'celkem'; typ: string
  plan: number | null; rr: number | null; mtd: number | null
  sp_plan: number | null; sp_rr: number | null; sp_mtd: number | null; mp1_plan: number | null; mp1_rr: number | null
}

/** For each market a block of channels with plan and estimate of revenue, spend and marketing profit. */
export function parseKanaly(grid: Grid): KanalRaw[] {
  let trh = ''
  const rows: KanalRaw[] = []
  for (const r of grid) {
    const a = text(r?.[0])
    const b = text(r?.[1])
    if (b === '— kanály') { trh = a; continue }
    if (!trh || !a || a === 'Kanál') continue
    let kanal = a
    let druh: KanalRaw['druh'] = 'kanal'
    if (a.startsWith('TOTAL ')) { kanal = 'TOTAL'; druh = 'celkem' } else if (a.startsWith('Σ')) druh = 'skupina'
    rows.push({ trh, kanal, druh, typ: b, plan: num(r[3]), rr: num(r[4]), mtd: num(r[6]), sp_plan: num(r[8]), sp_rr: num(r[9]), sp_mtd: num(r[11]), mp1_plan: num(r[14]), mp1_rr: num(r[15]) })
  }
  return rows
}

export interface VstupRow { trh: string; kanal: string; sessions: number | null; orders: number | null; t_sessions: number | null; t_orders: number | null; t_rev: number | null }

/** Estimated visits and orders per channel since the 1st, and the monthly plan for them (columns V to Z). */
export function parseVstupy(grid: Grid): VstupRow[] {
  const rows: VstupRow[] = []
  for (const r of grid) {
    const a = text(r?.[0])
    const b = text(r?.[1])
    if (!(MARKETS as readonly string[]).includes(a) || !b) continue
    rows.push({ trh: a, kanal: b, sessions: num(r[21]), orders: num(r[22]), t_sessions: num(r[23]), t_orders: num(r[24]), t_rev: num(r[25]) })
  }
  return rows
}

export interface HistorieRow {
  mesic: string; stav: string; trh: string
  trzba: number | null; trzba_t: number | null; plneni: number | null; ppc: number | null; ppc_t: number | null; ppc_plneni: number | null
  gm: number | null; gm_t: number | null; mp1: number | null; mp1_plan: number | null; mp1_rozdil: number | null; pno: number | null; pno_t: number | null
}

export function parseHistorie(grid: Grid): HistorieRow[] {
  const rows: HistorieRow[] = []
  for (const r of grid) {
    const m = text(r?.[0])
    if (!m || m === 'Měsíc' || !/\d{4}$/.test(m)) continue
    rows.push({
      mesic: m, stav: text(r[1]), trh: text(r[2]),
      trzba: num(r[3]), trzba_t: num(r[4]), plneni: num(r[5]), ppc: num(r[6]), ppc_t: num(r[7]), ppc_plneni: num(r[8]),
      gm: num(r[9]), gm_t: num(r[10]), mp1: num(r[11]), mp1_plan: num(r[12]), mp1_rozdil: num(r[13]), pno: num(r[14]), pno_t: num(r[15]),
    })
  }
  return rows
}

export interface Sheets {
  stav: Stav; scenare: Scenar[]; prehled: PrehledRow[]; krivky: KrivkaRow[]; kanalyRaw: KanalRaw[]; vstupy: VstupRow[]; historie: HistorieRow[]
}

/** The seven grids in the order of `ranges()`. */
export function parseAll(grids: Grid[], month: string): Sheets {
  return {
    stav: parseStav(grids[0] ?? []), scenare: parseScenare(grids[1] ?? []), prehled: parsePrehled(grids[2] ?? []),
    krivky: parseKrivky(grids[3] ?? [], month), kanalyRaw: parseKanaly(grids[4] ?? []), vstupy: parseVstupy(grids[5] ?? []), historie: parseHistorie(grids[6] ?? []),
  }
}

// ---------- the calculations ----------

const pct = (a: number | null | undefined, b: number | null | undefined): number | null => (a == null || b == null || !(b > 0) ? null : (a / b) * 100)
const n0 = (x: number | null | undefined): number => (x == null ? 0 : x)

/** Visits, conversion and order value effect on revenue, in this order; they add up to actual − plan. */
export function effects(d: { visA: number; ordA: number; revA: number; visT: number; ordT: number; revT: number }): [number, number, number] {
  const crA = d.ordA / d.visA
  const crT = d.ordT / d.visT
  const aovA = d.revA / d.ordA
  const aovT = d.revT / d.ordT
  return [(d.visA - d.visT) * crT * aovT, d.visA * (crA - crT) * aovT, d.visA * crA * (aovA - aovT)]
}

export type Cause = (typeof CAUSES)[number] | ''

function worstCause(ef: [number, number, number]): Cause {
  const i = ef.indexOf(Math.min(...ef))
  return ef[i] < 0 ? CAUSES[i] : ''
}

export interface TrhRow {
  trh: string
  rev: number | null; rev_t: number | null; plneni_mtd: number | null; rozdil_mtd: number | null
  vis: number | null; vis_t: number | null; vis_pct: number | null
  ord: number | null; ord_t: number | null; ord_pct: number | null
  cr: number | null; cr_t: number | null; cr_pct: number | null
  aov: number | null; aov_t: number | null; aov_pct: number | null
  gm: number | null; gm_t: number | null; gm_pct: number | null
  ef_vis: number | null; ef_cr: number | null; ef_aov: number | null; pricina: string
  rr_trzba: number | null; rr_trzba_t: number | null; rr_plneni: number | null; rr_rozdil: number | null
  ppc_rr: number | null; ppc_target: number | null; ppc_cerp: number | null
  ost_rr: number | null; ost_target: number | null; ost_cerp: number | null
  mp1_rr: number | null; mp1_target: number | null; mp1_rozdil: number | null; mp1_plneni: number | null
}

interface Comp {
  revA: number | null; revT: number | null; visA: number | null; visT: number | null
  ordA: number | null; ordT: number | null; gmA: number | null; gmT: number | null
}

/**
 * Per market and in total: revenue since the 1st against plan split into visits, conversion and order value,
 * plus the run-rate estimate of the whole month, spend and marketing profit. TOTAL is the sum of the nine markets.
 */
export function computeTrhy(prehled: PrehledRow[], krivky: KrivkaRow[]): TrhRow[] {
  const pick = (m: Metrika, t: string) => krivky.find((x) => x.metrika === m && x.trh === t && x.den === 'MTD')
  const pre = (t: string, s: 'mesic' | 'mtd') => prehled.find((x) => x.trh === t && x.rozsah === s)
  const comp = (t: string): Comp => {
    const vis = pick('vis', t)
    const cr = pick('cr', t)
    const crT = cr?.cil == null ? null : cr.cil / 100
    return {
      revA: pick('trzba', t)?.skutecnost ?? null, revT: pick('trzba', t)?.cil ?? null,
      visA: vis?.skutecnost ?? null, visT: vis?.cil ?? null,
      ordA: pick('ord', t)?.skutecnost ?? null, ordT: vis?.cil != null && crT != null ? vis.cil * crT : null,
      gmA: pick('gm', t)?.skutecnost ?? null, gmT: pick('gm', t)?.cil ?? null,
    }
  }
  const comps = MARKETS.map(comp)
  const sum = (k: keyof Comp) => comps.reduce((s, c) => s + n0(c[k]), 0)
  const total: Comp = { revA: sum('revA'), revT: sum('revT'), visA: sum('visA'), visT: sum('visT'), ordA: sum('ordA'), ordT: sum('ordT'), gmA: sum('gmA'), gmT: sum('gmT') }

  const build = (t: string, c: Comp): TrhRow => {
    const rr = pre(t, 'mesic')
    const pos = (x: number | null): x is number => x != null && x > 0
    const crA = pos(c.visA) ? n0(c.ordA) / c.visA : null
    const crT = pos(c.visT) ? n0(c.ordT) / c.visT : null
    const aovA = pos(c.ordA) ? n0(c.revA) / c.ordA : null
    const aovT = pos(c.ordT) ? n0(c.revT) / c.ordT : null
    const full = pos(c.visA) && pos(c.ordA) && pos(c.visT) && pos(c.ordT) && pos(c.revA) && pos(c.revT)
    const ef: [number | null, number | null, number | null] = full
      ? effects({ visA: c.visA!, ordA: c.ordA!, revA: c.revA!, visT: c.visT!, ordT: c.ordT!, revT: c.revT! })
      : [null, null, null]
    const rozdil = c.revA != null && c.revT != null ? c.revA - c.revT : null
    let pricina = ''
    if (rozdil != null && rozdil >= 0) {
      const rp = pct(rr?.trzba, rr?.trzba_t)
      pricina = rp != null && rp < 100 ? 'splněn od 1. dne, odhad měsíce ne' : 'plán splněn'
    } else if (full) pricina = worstCause(ef as [number, number, number])
    else if (rozdil != null) pricina = 'chybí data'
    return {
      trh: t,
      rev: c.revA, rev_t: c.revT, plneni_mtd: pct(c.revA, c.revT), rozdil_mtd: rozdil,
      vis: c.visA, vis_t: c.visT, vis_pct: pct(c.visA, c.visT),
      ord: c.ordA, ord_t: c.ordT, ord_pct: pct(c.ordA, c.ordT),
      cr: crA == null ? null : crA * 100, cr_t: crT == null ? null : crT * 100, cr_pct: crA == null || !(crT && crT > 0) ? null : (crA / crT) * 100,
      aov: aovA, aov_t: aovT, aov_pct: aovA == null || !(aovT && aovT > 0) ? null : (aovA / aovT) * 100,
      gm: c.gmA, gm_t: c.gmT, gm_pct: pct(c.gmA, c.gmT),
      ef_vis: ef[0], ef_cr: ef[1], ef_aov: ef[2], pricina,
      rr_trzba: rr?.trzba ?? null, rr_trzba_t: rr?.trzba_t ?? null, rr_plneni: pct(rr?.trzba, rr?.trzba_t),
      rr_rozdil: rr?.trzba != null && rr.trzba_t != null ? rr.trzba - rr.trzba_t : null,
      ppc_rr: rr?.ppc ?? null, ppc_target: rr?.ppc_t ?? null, ppc_cerp: pct(rr?.ppc, rr?.ppc_t),
      ost_rr: rr?.ost ?? null, ost_target: rr?.ost_t ?? null, ost_cerp: pct(rr?.ost, rr?.ost_t),
      mp1_rr: rr?.mp1 ?? null, mp1_target: rr?.mp1_t ?? null,
      mp1_rozdil: rr?.mp1 != null && rr.mp1_t != null ? rr.mp1 - rr.mp1_t : null, mp1_plneni: pct(rr?.mp1, rr?.mp1_t),
    }
  }
  return MARKETS.map((t, i) => build(t, comps[i])).concat([build('TOTAL', total)])
}

export interface KanalRow {
  trh: string; kanal: string; druh: KanalRaw['druh']; typ: string
  plan: number; rr: number; rozdil: number; plneni: number | null
  sp_plan: number; sp_rr: number; sp_cerp: number | null
  mp1_plan: number; mp1_rr: number; mp1_rozdil: number
  pno_plan: number | null; pno_real: number | null
  vis_pct: number | null; cr_pct: number | null; aov_pct: number | null
  ef_vis: number | null; ef_cr: number | null; ef_aov: number | null; pricina: string
}

interface Drv { visA: number; ordA: number; revA: number; visT: number; ordT: number; revT: number }
interface Acc {
  plan: number; rr: number; sp_plan: number; sp_rr: number; mp1_plan: number; mp1_rr: number
  drv: Drv | null; ef: [number, number, number]
}

/**
 * Per market and channel (market "VŠE" is the sum of the markets): the estimated revenue at the end of the month
 * against plan. The cause comes from the channel's estimated visits and orders, scaled from the days so far to the
 * whole month by the ratio of the month estimate to revenue so far. Channels without both have no cause.
 */
export function computeKanaly(raw: KanalRaw[], vstupy: VstupRow[]): KanalRow[] {
  const index = new Map(vstupy.map((v) => [`${v.trh}|${v.kanal}`, v]))
  const fin = (trh: string, kanal: string, druh: KanalRaw['druh'], typ: string, s: Acc): KanalRow => {
    const rozdil = s.rr - s.plan
    let vp = null; let cp = null; let ap = null
    let ef: [number | null, number | null, number | null] = [null, null, null]
    let pricina = ''
    if (s.drv) {
      const d = s.drv
      vp = (d.visA / d.visT) * 100
      cp = (d.ordA / d.visA / (d.ordT / d.visT)) * 100
      ap = (d.revA / d.ordA / (d.revT / d.ordT)) * 100
      ef = s.ef
      pricina = rozdil >= 0 ? 'plán splněn' : worstCause(s.ef)
    } else if (druh === 'kanal') {
      if (s.plan > 0 && s.rr === 0) pricina = 'bez tržby'
      else if (rozdil >= 0 && s.plan > 0) pricina = 'plán splněn'
    }
    return {
      trh, kanal, druh, typ,
      plan: s.plan, rr: s.rr, rozdil, plneni: s.plan > 0 ? (s.rr / s.plan) * 100 : null,
      sp_plan: s.sp_plan, sp_rr: s.sp_rr, sp_cerp: s.sp_plan > 0 ? (s.sp_rr / s.sp_plan) * 100 : null,
      mp1_plan: s.mp1_plan, mp1_rr: s.mp1_rr, mp1_rozdil: s.mp1_rr - s.mp1_plan,
      pno_plan: s.plan > 0 ? (s.sp_plan / s.plan) * 100 : null, pno_real: s.rr > 0 ? (s.sp_rr / s.rr) * 100 : null,
      vis_pct: vp, cr_pct: cp, aov_pct: ap, ef_vis: ef[0], ef_cr: ef[1], ef_aov: ef[2], pricina,
    }
  }
  const out: KanalRow[] = []
  const sums = new Map<string, Acc & { druh: KanalRaw['druh']; typ: string }>()
  for (const r of raw) {
    const v = index.get(`${r.trh}|${r.kanal}`)
    let drv: Drv | null = null
    let ef: [number, number, number] | null = null
    if (r.druh === 'kanal' && v && (v.sessions ?? 0) > 0 && (v.orders ?? 0) > 0 && (v.t_sessions ?? 0) > 0 && (v.t_orders ?? 0) > 0 && (r.mtd ?? 0) > 0 && (r.rr ?? 0) > 0 && (r.plan ?? 0) > 0) {
      const k = r.rr! / r.mtd!
      drv = { visA: v.sessions! * k, ordA: v.orders! * k, revA: r.rr!, visT: v.t_sessions!, ordT: v.t_orders!, revT: r.plan! }
      ef = effects(drv)
    }
    const s: Acc = { plan: n0(r.plan), rr: n0(r.rr), sp_plan: n0(r.sp_plan), sp_rr: n0(r.sp_rr), mp1_plan: n0(r.mp1_plan), mp1_rr: n0(r.mp1_rr), drv, ef: ef ?? [0, 0, 0] }
    out.push(fin(r.trh, r.kanal, r.druh, r.typ, s))
    let t = sums.get(r.kanal)
    if (!t) { t = { druh: r.druh, typ: r.typ, plan: 0, rr: 0, sp_plan: 0, sp_rr: 0, mp1_plan: 0, mp1_rr: 0, drv: null, ef: [0, 0, 0] }; sums.set(r.kanal, t) }
    t.plan += s.plan; t.rr += s.rr; t.sp_plan += s.sp_plan; t.sp_rr += s.sp_rr; t.mp1_plan += s.mp1_plan; t.mp1_rr += s.mp1_rr
    if (drv && ef) {
      const d = t.drv ?? (t.drv = { visA: 0, ordA: 0, revA: 0, visT: 0, ordT: 0, revT: 0 })
      d.visA += drv.visA; d.ordA += drv.ordA; d.revA += drv.revA; d.visT += drv.visT; d.ordT += drv.ordT; d.revT += drv.revT
      t.ef = [t.ef[0] + ef[0], t.ef[1] + ef[1], t.ef[2] + ef[2]]
    }
  }
  for (const [kanal, t] of sums) out.push(fin('VŠE', kanal, t.druh, t.typ, t))
  return out
}
