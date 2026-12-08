import { fMil, fP } from './format'
import { type KanalRow, MARKETS } from './model'
import { overviewName } from './sections'

// Recommendations read from the numbers of the sheet: for each channel of each market, at most one thing to do,
// ordered by the money at stake. Fixed rules, so the same numbers always give the same advice; they point at where
// to look, they do not know what happened in the campaigns.

export type AdviceKind = 'none' | 'add' | 'pno' | 'vis' | 'cr' | 'aov' | 'gap' | 'win'

/**
 * What the month is to reach. Revenue: missing revenue comes first, budget may be added even at a somewhat higher
 * PNO, and an expensive channel short of revenue is not told to cut. Marketing profit: PNO is held to its target.
 */
export type Goal = 'trzba' | 'mp1'

export interface Advice {
  trh: string
  kanal: string
  kind: AdviceKind
  /** A chance to earn more rather than a problem. */
  good: boolean
  title: string
  /** What the numbers say. */
  fact: string
  /** What to do about it. */
  todo: string
  /** Revenue or marketing profit at stake, in Kč; the list is ordered by it. */
  impact: number
  /** The amount in words, e.g. "chybí 2,1 mil. Kč". */
  amount: string
  /** Order before the amount: with the revenue goal, missing revenue (0) before chances (1) and PNO (2). */
  tier: number
}

// Spend drawn below this share of its target counts as held back, above OVER as overdrawn (as the spend colours).
const UNDER = 90
const OVER = 110
/** Revenue below this share of target is worth a recommendation. */
const SHORT = 95
/** Revenue at least this share of target, at a clearly lower PNO, is a channel worth growing. */
const WIN = 110
/** A channel with a runrate below this share of its target has (almost) no revenue. */
const NEAR_ZERO = 0.05
/** PNO this many times its target is expensive; this many times below it is cheap. */
const PNO_HIGH = 1.15
const PNO_LOW = 0.85
/** With the revenue goal, budget may still be added up to this many times the PNO target. */
const PNO_STRETCH = 1.3
/** More budget does not grow revenue one to one; above target, the chance counts at most this share of the runrate. */
const HEADROOM = 0.25
/** Smaller amounts are left out: at least this many crowns and this share of the market's target. */
const MIN_KC = 5000
const MIN_SHARE = 0.005

type Group = 'compare' | 'brand' | 'direct' | 'organic' | 'crm' | 'affil' | 'paid' | 'other'

const COMPARE = ['Heureka', 'Zbozi', 'Srovname', 'Arukereso']
const ORGANIC = ['Google organic', 'Seznam organic', 'Organic other']

export function group(r: Pick<KanalRow, 'kanal' | 'typ'>): Group {
  const name = overviewName(r.kanal)
  const typ = r.typ.trim().toLowerCase()
  if (COMPARE.includes(name)) return 'compare'
  if (name === 'Newsletter' || name === 'SMS') return 'crm'
  if (name === 'Direct') return 'direct'
  if (name === 'Brand organic' || typ === 'brand') return 'brand'
  if (ORGANIC.includes(name)) return 'organic'
  if (name === 'Affil') return 'affil'
  if (typ === 'paid') return 'paid'
  return 'other'
}

/**
 * Channels bought by the click, where more budget brings more visits. Not brand (people search for the brand or
 * not, budget does not change it), not affiliate (paid by commission) and not CRM.
 */
const byClick = (r: KanalRow, g: Group): boolean => g === 'compare' || (g === 'paid' && /^(Google ads|Seznam sklik|Facebook)/i.test(r.kanal))

const VIS_TODO: Record<Group, string> = {
  compare: 'Zkontrolovat feed (vyřazené a nespárované produkty), ceny nejprodávanějších produktů proti konkurenci a nabídku CPC.',
  brand: 'Méně lidí hledá značku. Podpořit povědomí o značce (sociální sítě, PR, newsletter) a zkontrolovat, jestli na značku neinzeruje konkurence.',
  direct: 'Méně lidí chodí napřímo. Obvykle to odráží slabší povědomí o značce a méně kampaní mimo web.',
  organic: 'Zkontrolovat pozice hlavních kategorií a produktů ve vyhledávání (Search Console) a jestli v sezóně neklesá poptávka.',
  crm: 'Ověřit, že rozesílky odcházejí podle plánu, a podívat se, kolik lidí je otevírá a proklikává.',
  affil: 'Méně lidí od partnerů: ověřit, jestli hlavní partneři propagují jako obvykle a mají aktuální nabídku.',
  paid: 'Ověřit, že kampaně běží a mají dost rozpočtu.',
  other: 'Podívat se, co se pod kanálem skrývá a co se proti plánu změnilo.',
}

function visTodo(r: KanalRow, g: Group): string {
  if (byClick(r, g) && r.sp_plan > 0 && r.sp_cerp != null) {
    if (r.sp_cerp < UNDER) return 'Kampaně neutratí ani rozpočet: zkontrolovat, jestli je nebrzdí cílové ROAS nebo CPA, omezení rozpočtu nebo vyřazené produkty ve feedu.'
    const spent = r.sp_cerp > OVER ? 'Kampaně utrácí víc, než plán počítá, a přesto přivádějí méně lidí' : 'Kampaně utrácí podle plánu, ale přivádějí méně lidí'
    return `${spent}: zkontrolovat ceny za proklik a podíl zobrazení${g === 'compare' ? ', u srovnávače i feed a ceny proti konkurenci' : ''}.`
  }
  return VIS_TODO[g]
}

function crTodo(g: Group): string {
  if (g === 'compare') return 'Lidé ze srovnávače nakupují méně, většinou kvůli cenám nebo dostupnosti. Zkontrolovat ceny nejprodávanějších produktů proti konkurenci a skladovost.'
  if (g === 'crm') return 'Rozesílka přivádí lidi, ale méně nakupují: zkontrolovat nabídku a slevu v rozesílce a kam odkazuje.'
  const all = 'Lidé chodí, ale nakupuje jich méně. Zkontrolovat vstupní stránky, dostupnost zboží a ceny proti konkurenci'
  return g === 'paid' || g === 'brand' ? `${all}, u kampaní i to, jestli necílí na méně relevantní dotazy.` : `${all}.`
}

const AOV_TODO = 'Podpořit větší košík (doprava zdarma od částky, sady, doporučené zboží) a zkontrolovat, jestli se neprodává hlavně zlevněné zboží.'

const pno = (v: number | null) => fP(v, 1)

/** The main cause of a missing revenue in a sentence, or '' when there is none. */
function causeText(r: KanalRow): string {
  if (r.rozdil >= 0) return ''
  if (r.pricina === 'návštěvy') return ` Hlavní příčina: návštěvy jsou na ${fP(r.vis_pct, 0)} plánu.`
  if (r.pricina === 'konverze') return ` Hlavní příčina: konverze je na ${fP(r.cr_pct, 0)} plánu.`
  if (r.pricina === 'hodnota objednávky') return ` Hlavní příčina: hodnota objednávky je na ${fP(r.aov_pct, 0)} plánu.`
  return ''
}

/** The one recommendation for a channel, or null when its numbers give no reason for one. */
export function channelAdvice(r: KanalRow, goal: Goal = 'trzba'): Advice | null {
  const revenue = goal === 'trzba'
  const base = { trh: r.trh, kanal: r.kanal, tier: 0 }
  const g = group(r)
  const head = `Runrate tržby je na ${fP(r.plneni, 0)} targetu.`
  const spend = r.sp_plan > 0 && r.sp_cerp != null && r.pno_plan != null && r.pno_plan > 0

  if (r.plan > 0 && r.rr < r.plan * NEAR_ZERO) {
    const noSpend = r.sp_plan > 0 && r.sp_rr === 0
    return {
      ...base, kind: 'none', good: false, title: r.rr === 0 ? 'Kanál bez tržby' : 'Kanál skoro bez tržby',
      fact: `Target je ${fMil(r.plan)}, runrate ${r.rr === 0 ? 'žádný' : `jen ${fMil(r.rr)}`}.${noSpend ? ' Spend je zatím nulový.' : ''}`,
      todo: g === 'crm'
        ? 'Ověřit, že jsou rozesílky na tento měsíc naplánované a odcházejí.'
        : noSpend
          ? 'Kampaně zatím nic neutratily: ověřit, že běží a mají rozpočet.'
          : 'Ověřit, že kampaně běží a že se tržba kanálu správně měří (UTM, napojení v reportingu).',
      impact: r.plan - r.rr, amount: `chybí ${fMil(r.plan - r.rr)}`,
    }
  }

  const pnoCap = revenue && r.rozdil < 0 ? PNO_STRETCH : 1
  if (spend && byClick(r, g) && r.sp_cerp! < UNDER && r.pno_real != null && r.pno_real > 0 && r.pno_real <= r.pno_plan! * pnoCap) {
    // Money left at a PNO that is fine for the goal: at today's PNO, the spend not drawn would bring this much revenue.
    const left = r.sp_plan - r.sp_rr
    const extra = left / (r.pno_real / 100)
    const fact = `${head} Spend je jen na ${fP(r.sp_cerp, 0)} targetu (zbývá ${fMil(left)}) a PNO ${pno(r.pno_real)} je ${r.pno_real <= r.pno_plan! ? 'pod targetem' : 'mírně nad targetem'} ${pno(r.pno_plan)}.`
    if (r.rozdil < 0) {
      return {
        ...base, kind: 'add', good: false, title: 'Přidat rozpočet', fact,
        todo: `Přidat rozpočet nebo uvolnit omezení kampaní (denní rozpočet, cílové ROAS). ${extra >= -r.rozdil
          ? 'Při dnešním PNO by nevyčerpaný spend stačil chybějící tržbu dorovnat.'
          : `Při dnešním PNO by nevyčerpaný spend přinesl asi ${fMil(extra)} tržby.`}`,
        impact: revenue ? -r.rozdil : Math.min(extra, -r.rozdil), amount: `chybí ${fMil(-r.rozdil)}`,
      }
    }
    const chance = Math.min(extra, r.rr * HEADROOM)
    return {
      ...base, tier: revenue ? 1 : 0, kind: 'add', good: true, title: 'Prostor přidat rozpočet', fact,
      todo: 'Kanál plní target levněji, než plán počítá, a rozpočet zbývá: zvážit navýšení nebo uvolnit omezení kampaní.',
      impact: chance, amount: `prostor až +${fMil(chance)}`,
    }
  }

  const expensive = spend && r.pno_real != null && r.pno_real > r.pno_plan! * PNO_HIGH && r.mp1_rozdil < 0
  // With the revenue goal, an expensive channel short of revenue is a revenue problem first (below).
  if (expensive && !(revenue && r.rozdil < 0)) {
    const over = r.sp_cerp! > OVER
    return {
      ...base, tier: revenue ? 2 : 0, kind: 'pno', good: false, title: over ? 'Přečerpaný rozpočet a drahá tržba' : 'Drahá tržba',
      fact: `Runrate tržby je na ${fP(r.plneni, 0)} targetu a spend na ${fP(r.sp_cerp, 0)}, takže PNO vychází ${pno(r.pno_real)} místo ${pno(r.pno_plan)}. Marketing profit 1 je o ${fMil(-r.mp1_rozdil)} pod targetem.${causeText(r)}`,
      todo: g === 'affil'
        ? 'Provize stojí víc, než plán počítá: projít podmínky a provize u největších partnerů.'
        : over
          ? 'Ubrat rozpočet, zpřísnit cílové ROAS nebo CPA a vypnout kampaně a produkty s nejhorším PNO.'
          : 'Zpřísnit cílové ROAS nebo CPA a projít kampaně a produkty s nejhorším PNO.',
      impact: -r.mp1_rozdil, amount: `MP1 ${fMil(r.mp1_rozdil)}`,
    }
  }

  if (r.rozdil < 0 && r.plneni != null && r.plneni < SHORT) {
    const missing = { impact: -r.rozdil, amount: `chybí ${fMil(-r.rozdil)}` }
    const keep = expensive ? ` PNO je ${pno(r.pno_real)} místo ${pno(r.pno_plan)}, ale cílem měsíce je tržba: rozpočet nekrátit, hledat příčinu.` : ''
    if (r.pricina === 'návštěvy') {
      return { ...base, ...missing, kind: 'vis', good: false, title: 'Málo návštěv', fact: `${head} Návštěvy jsou na ${fP(r.vis_pct, 0)} plánu.${keep}`, todo: visTodo(r, g) }
    }
    if (r.pricina === 'konverze') {
      return { ...base, ...missing, kind: 'cr', good: false, title: 'Nakupuje méně lidí', fact: `${head} Konverze je na ${fP(r.cr_pct, 0)} plánu.${keep}`, todo: crTodo(g) }
    }
    if (r.pricina === 'hodnota objednávky') {
      return { ...base, ...missing, kind: 'aov', good: false, title: 'Nakupují za míň', fact: `${head} Hodnota objednávky je na ${fP(r.aov_pct, 0)} plánu.${keep}`, todo: AOV_TODO }
    }
    return {
      ...base, ...missing, kind: 'gap', good: false, title: 'Tržba pod targetem', fact: `${head}${keep}`,
      todo: 'Příčinu nejde rozložit, kanálu v datech chybí návštěvy nebo objednávky. Podívat se do detailu kanálu v reportingu.',
    }
  }

  if (spend && byClick(r, g) && r.plneni != null && r.plneni >= WIN && r.sp_cerp! >= UNDER && r.pno_real != null && r.pno_real <= r.pno_plan! * PNO_LOW) {
    return {
      ...base, tier: revenue ? 1 : 0, kind: 'win', good: true, title: 'Daří se, je prostor přidat',
      fact: `${head} PNO ${pno(r.pno_real)} je hluboko pod targetem ${pno(r.pno_plan)}.`,
      todo: 'Zvážit navýšení rozpočtu: kanál vydělává levněji, než plán počítá.',
      impact: r.rozdil, amount: `+${fMil(r.rozdil)} nad target`,
    }
  }
  return null
}

/**
 * The recommendations for all markets, most money first. Amounts too small for their market are left out, so a
 * small market is not drowned by crowns and a big one is not cluttered by noise.
 */
export function advice(kanaly: KanalRow[], goal: Goal = 'trzba'): Advice[] {
  const markets = new Set<string>(MARKETS)
  const target = new Map<string, number>()
  for (const r of kanaly) if (r.druh === 'celkem') target.set(r.trh, r.plan)
  const out: Advice[] = []
  for (const r of kanaly) {
    if (r.druh !== 'kanal' || !markets.has(r.trh)) continue
    const a = channelAdvice(r, goal)
    if (!a || !(a.impact > 0)) continue
    if (a.impact >= Math.max(MIN_KC, (target.get(r.trh) ?? 0) * MIN_SHARE)) out.push(a)
  }
  return out.sort((a, b) => a.tier - b.tier || b.impact - a.impact)
}
