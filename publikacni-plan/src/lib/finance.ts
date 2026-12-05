import { addDays, formatRange, type ISODate } from './dates'
import { domainSummary } from './format'
import { type Akce, type Person, type Publikace, SIGNIFICANT_DAY } from './model'

/** Every cost says what it pays for: building the brand, or bringing visits and orders right now. */
export const COST_TAGS = ['Brand', 'Performance'] as const
export type CostTag = (typeof COST_TAGS)[number]

/**
 * Direct = what the campaign itself pays to reach people (media, fees, ad spend).
 * Indirect = what had to happen around it (production, graphics, translations, licences, travel).
 */
export const COST_KINDS = ['direct', 'indirect'] as const
export type CostKind = (typeof COST_KINDS)[number]
export const COST_KIND_LABEL: Record<CostKind, string> = { direct: 'Přímý', indirect: 'Vedlejší' }

/** One cost of a campaign, in whole CZK without VAT. */
export interface Cost {
  amount: number
  tag: CostTag
  /** Costs saved before the kinds existed count as direct. */
  kind: CostKind
  note: string
  /** Id of the invoice row the cost was taken from; costs typed by hand have none. */
  invoice?: string
}

/** What the team supplies once the campaign is over; null = not supplied yet. */
export interface Results {
  /** CZK without VAT */
  revenue: number | null
  orders: number | null
  sessions: number | null
  /** Views or reach of the campaign's content (reels, stories, video, TV…). */
  views: number | null
}

/**
 * Money side of one plan item (document plan_finance/<akceId>). It lives apart from the plan itself,
 * so only people with finance access can read it.
 */
export interface Finance {
  costs: Cost[]
  results: Results
  summary: string
  /** Link to the full evaluation (presentation, sheet). */
  link: string
  evaluated: boolean
  /** Nobody is going to evaluate this campaign: it stops asking for it. Never set together with `evaluated`. */
  skipped: boolean
  updatedAt?: number
  updatedBy?: Person
}

export const emptyResults = (): Results => ({ revenue: null, orders: null, sessions: null, views: null })

export const emptyFinance = (): Finance => ({ costs: [], results: emptyResults(), summary: '', link: '', evaluated: false, skipped: false })

const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null)

/** Stored data may be incomplete or older than this version: anything unusable falls back to empty. */
export function normalizeFinance(raw: unknown): Finance {
  const r = (raw ?? {}) as Record<string, unknown>
  const results = (r.results ?? {}) as Record<string, unknown>
  const costs = Array.isArray(r.costs) ? r.costs : []
  const finance: Finance = {
    costs: costs.flatMap((c): Cost[] => {
      const amount = count((c as Cost | null)?.amount)
      if (!amount) return []
      const { tag, kind, note, invoice } = c as Cost
      const cost: Cost = { amount, tag: COST_TAGS.includes(tag) ? tag : 'Performance', kind: kind === 'indirect' ? 'indirect' : 'direct', note: typeof note === 'string' ? note : '' }
      if (typeof invoice === 'string' && invoice) cost.invoice = invoice
      return [cost]
    }),
    results: { revenue: count(results.revenue), orders: count(results.orders), sessions: count(results.sessions), views: count(results.views) },
    summary: typeof r.summary === 'string' ? r.summary : '',
    link: typeof r.link === 'string' ? r.link : '',
    evaluated: r.evaluated === true,
    skipped: r.skipped === true && r.evaluated !== true,
  }
  if (typeof r.updatedAt === 'number') finance.updatedAt = r.updatedAt
  if (r.updatedBy) finance.updatedBy = r.updatedBy as Person
  return finance
}

/** What gets saved: rows without an amount are dropped, texts trimmed. */
export function cleanFinance(f: Finance): Finance {
  const { costs, results, summary, link, evaluated, skipped } = normalizeFinance(f)
  return { costs: costs.map((c) => ({ ...c, note: c.note.trim() })), results, summary: summary.trim(), link: link.trim(), evaluated, skipped }
}

export const isEmptyFinance = (f: Finance): boolean => JSON.stringify(cleanFinance(f)) === JSON.stringify(emptyFinance())

/** '250 000 Kč', '1 234,50' or '80000' → whole CZK; anything without digits → null. */
export function parseAmount(text: string): number | null {
  const s = text.replace(/[\s\u00a0]/g, '').replace(/kč$/i, '')
  const decimal = /^(\d+)[.,](\d{1,2})$/.exec(s)
  if (decimal) return Math.round(Number(`${decimal[1]}.${decimal[2]}`))
  const digits = s.replace(/\D/g, '')
  return digits ? Number(digits) : null
}

export interface CostTotals {
  Brand: number
  Performance: number
  direct: number
  indirect: number
  total: number
}

export function costTotals(costs: Cost[]): CostTotals {
  const sum = (match: (c: Cost) => boolean) => costs.reduce((s, c) => s + (match(c) ? c.amount : 0), 0)
  const totals = { Brand: sum((c) => c.tag === 'Brand'), Performance: sum((c) => c.tag === 'Performance'), direct: sum((c) => c.kind !== 'indirect'), indirect: sum((c) => c.kind === 'indirect') }
  return { ...totals, total: totals.Brand + totals.Performance }
}

const ratio = (a: number | null, b: number | null): number | null => (a !== null && b ? a / b : null)

export interface Kpis {
  costs: CostTotals
  /** Share of all costs in revenue (0.12 = 12 %). */
  pno: number | null
  /** Performance costs per visit: brand money is not judged by visits. */
  costPerSession: number | null
  /** Brand costs per view. */
  costPerView: number | null
  /** Average order value. */
  aov: number | null
  /** Orders per visit (0.02 = 2 %). */
  conversion: number | null
}

export function kpis(f: Finance): Kpis {
  const costs = costTotals(f.costs)
  const { revenue, orders, sessions, views } = f.results
  return {
    costs,
    pno: costs.total ? ratio(costs.total, revenue) : null,
    costPerSession: costs.Performance ? ratio(costs.Performance, sessions) : null,
    costPerView: costs.Brand ? ratio(costs.Brand, views) : null,
    aov: ratio(revenue, orders),
    conversion: ratio(orders, sessions),
  }
}

/** Year-on-year change as a share (0.1 = +10 %); null when there is nothing to compare with (no base, or a base that is not above zero). */
export const change = (now: number | null, before: number | null): number | null => (now !== null && before !== null && before > 0 ? now / before - 1 : null)

const NBSP = '\u00a0'
const group = (n: number, digits = 0): string => n.toLocaleString('cs-CZ', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const formatCount = (n: number | null): string => (n === null ? '–' : group(n))

/** Whole CZK; amounts under 100 Kč (cost per visit) keep two decimals. */
export const formatMoney = (n: number | null): string => (n === null ? '–' : `${group(n, Math.abs(n) < 100 && !Number.isInteger(n) ? 2 : 0)}${NBSP}Kč`)

export const formatPercent = (share: number | null, digits = 1): string => (share === null ? '–' : `${group(share * 100, digits)}${NBSP}%`)

export const formatChange = (share: number | null): string => (share === null ? '–' : `${share > 0 ? '+' : ''}${group(share * 100, 0)}${NBSP}%`)

// ---------- vyhodnocení ----------

/** Plan items worth evaluating: everything except significant days. */
export const isCampaign = (a: Pick<Akce, 'type'>): boolean => a.type !== SIGNIFICANT_DAY

export const hasEnded = (a: Pick<Akce, 'dateTo'>, today: ISODate): boolean => today > a.dateTo

/** How long after its end a campaign keeps asking for its evaluation on the main screen. */
export const EVALUATION_WINDOW_DAYS = 60

/** Campaigns that ended recently, have no evaluation yet and are meant to get one; the one that ended last first. */
export function pendingEvaluations(akce: Akce[], finance: Map<string, Finance>, today: ISODate, windowDays = EVALUATION_WINDOW_DAYS): Akce[] {
  const since = addDays(today, -windowDays)
  return akce
    .filter((a) => isCampaign(a) && hasEnded(a, today) && a.dateTo >= since && !finance.get(a.id)?.evaluated && !finance.get(a.id)?.skipped)
    .sort((a, b) => b.dateTo.localeCompare(a.dateTo))
}

export interface ChecklistGroup {
  title: string
  items: string[]
  /** How many publications of the campaign went out through this channel. */
  count?: number
}

const norm = (s: string): string => s.toLocaleLowerCase('cs').normalize('NFD').replace(/\p{Diacritic}/gu, '')

/** What to supply per channel; the first rule whose pattern matches a channel name applies to it. */
const CHANNEL_RULES: { title: string; match: RegExp; items: string[] }[] = [
  { title: 'Newsletter', match: /newsletter|e-?mail/, items: ['Za každou rozesílku: počet odeslaných, open rate, click rate a odhlášení', 'Tržby a objednávky z newsletterů (Ecomail nebo GA4)'] },
  { title: 'SMS', match: /sms/, items: ['Počet odeslaných SMS a cena rozesílky', 'Prokliky, objednávky a tržby ze SMS'] },
  { title: 'Influenceři', match: /influenc/, items: ['Cena spolupráce a co za ni bylo (počet stories, reels, postů)', 'Dosah a zhlédnutí, prokliky na web', 'Objednávky a tržby přes slevový kód influencera'] },
  { title: 'Instagram a sociální sítě', match: /\big\b|instagram|facebook|tiktok|social|reels|stories/, items: ['Dosah a zhlédnutí postů, reels a stories', 'Interakce: lajky, komentáře, sdílení, uložení', 'Prokliky na web a návštěvy ze sociálních sítí'] },
  { title: 'Banner na úvodní stránce', match: /banner/, items: ['Zobrazení a prokliky banneru (CTR) po zemích', 'Objednávky a tržby po prokliku z banneru'] },
  { title: 'Doprava zdarma', match: /doprava/, items: ['Počet objednávek s dopravou zdarma a kolik doprava stála', 'Průměrná hodnota objednávky proti běžnému týdnu'] },
  { title: 'Magazín', match: /magazin|clan|blog/, items: ['Návštěvy článků a čas na stránce', 'Prokliky z článků na produkty a objednávky po nich'] },
  { title: 'Affiliate a partneři', match: /affiliate|referer|partner/, items: ['Objednávky a tržby přes partnery', 'Vyplacené provize'] },
  { title: 'Placená reklama', match: /ppc|display|heureka|firmy|google|sklik|meta|zbozi/, items: ['Náklady na reklamu navíc kvůli kampani, po systémech', 'Zobrazení, kliky a návštěvy z reklamy', 'Objednávky, tržby a PNO placených kanálů'] },
  { title: 'Web', match: /web|a\/b|test/, items: ['Výsledek testu: varianty, konverzní poměr, jestli je rozdíl průkazný'] },
  { title: 'Eventy', match: /event/, items: ['Počet návštěvníků a získaných kontaktů', 'Náklady na event (pronájem, produkce, lidé)'] },
  { title: 'TV, rádio, billboardy a podcasty', match: /\btv\b|radio|billboard|podcast|ooh|kino/, items: ['Cena a zásah (GRP, poslechy, zhlédnutí, počet ploch)', 'Vývoj hledání značky a přímých návštěv během kampaně proti týdnům před ní'] },
]

const STORE_ITEMS = ['Tržby a počet účtenek prodejen za dobu kampaně', 'Stejná čísla za loňsko, pro srovnání']

export interface CampaignPublications<P> {
  pubs: P[]
  /** Nothing is linked to the campaign, so these are the publications that ran during it on its domains. */
  guessed: boolean
}

/**
 * Publications a campaign went out through: the ones linked to it, and when none is linked,
 * the unlinked ones that ran during it on the same domains.
 */
export function campaignPublications<P extends Pick<Publikace, 'akceId' | 'dateFrom' | 'dateTo' | 'domains'>>(
  akce: Pick<Akce, 'id' | 'dateFrom' | 'dateTo' | 'domains'>,
  publikace: P[],
): CampaignPublications<P> {
  const linked = publikace.filter((p) => p.akceId === akce.id)
  if (linked.length || !akce.dateFrom || !akce.dateTo) return { pubs: linked, guessed: false }
  const domains = new Set(akce.domains)
  const during = publikace.filter((p) =>
    !p.akceId && p.dateFrom <= akce.dateTo && p.dateTo >= akce.dateFrom
    && (domains.size === 0 || p.domains.length === 0 || p.domains.some((x) => domains.has(x))))
  return { pubs: during, guessed: during.length > 0 }
}

/**
 * The data to supply so a finished campaign can be evaluated: the basics every campaign needs,
 * then one group per channel its publications went out through.
 */
export function evaluationChecklist(akce: Pick<Akce, 'type' | 'stores' | 'benefit'>, pubs: Pick<Publikace, 'channels' | 'stores'>[]): ChecklistGroup[] {
  const groups: ChecklistGroup[] = [
    {
      title: 'E-shop',
      items: [
        'Tržby bez DPH a počet objednávek za dobu kampaně, po zemích',
        'Stejná čísla za loňskou kampaň nebo stejné dny loni (meziroční srovnání)',
        'Návštěvy (sessions) a konverzní poměr z GA4',
        'Průměrná hodnota objednávky a podíl nových zákazníků',
        'Prodeje produktů z kampaně: kusy, tržby a marže',
      ],
    },
    {
      title: 'Náklady',
      items: [
        'Média navíc kvůli kampani, produkce a grafika, zapsané nahoře v Nákladech se štítkem Brand nebo Performance',
        'Hodnota dárků a slev, které kampaň rozdala',
      ],
    },
  ]
  const channels = [...new Set(pubs.flatMap((p) => p.channels))]
  const ruleOf = (channel: string) => CHANNEL_RULES.find((r) => r.match.test(norm(channel)))
  const inStores = akce.stores.length > 0 || pubs.some((p) => p.stores.length > 0) || channels.some((c) => /prodejn/.test(norm(c)))
  for (const rule of CHANNEL_RULES) {
    const count = pubs.filter((p) => p.channels.some((c) => ruleOf(c) === rule)).length
    if (count > 0) groups.push({ title: rule.title, items: rule.items, count })
  }
  if (inStores) groups.push({ title: 'Prodejny', items: STORE_ITEMS })
  if (/kupon/.test(norm(akce.type)) || /kupon|kod/.test(norm(akce.benefit))) {
    groups.push({ title: 'Kupon', items: ['Počet uplatnění kódu a tržby s kódem', 'Průměrná sleva na objednávku'] })
  }
  if (/vendor/.test(norm(akce.type))) {
    groups.push({ title: 'Dodavatel', items: ['Prodané kusy a tržby značky dodavatele', 'Příspěvek dodavatele na kampaň'] })
  }
  return groups
}

/** 'Black Friday 2026' and 'BLACK FRIDAY 2025' are the same campaign in two years. */
export const campaignKey = (name: string): string => norm(name).replace(/\d{4}/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()

/** The same campaign a year earlier: same name without the year, ending in the previous calendar year. */
export function lastYearOf(akce: Akce, all: Akce[]): Akce | undefined {
  const key = campaignKey(akce.name)
  const year = Number(akce.dateTo.slice(0, 4)) - 1
  if (!key) return undefined
  return all.find((a) => a.id !== akce.id && isCampaign(a) && Number(a.dateTo.slice(0, 4)) === year && campaignKey(a.name) === key)
}

// ---------- čísla z denních dat ----------

/**
 * What the daily numbers say about a campaign: the whole e-shop in the campaign's markets over its days,
 * not what the campaign alone brought. The automatic refresh counts it (document plan_metrics/campaigns);
 * the app shows it until somebody types a result of their own. What people typed is never replaced.
 */
export interface AutoResults {
  /** The dates the campaign had when it was counted. */
  from: ISODate
  to: ISODate
  /** Last day counted; earlier than `to` while the campaign still runs. */
  through: ISODate
  markets: string[]
  /** Domains of the campaign that the daily numbers do not cover. */
  missing: string[]
  revenue: number
  orders: number | null
  sessions: number | null
  /** Revenue plan of the same days. */
  plan: number | null
  /** Revenue of the same weekdays a year earlier. */
  lastYear: number | null
}

const day = (v: unknown): ISODate | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : [])

/** Tolerant parse of the stored records, by campaign id; a malformed one is left out. */
export function normalizeAutoResults(raw: unknown): Map<string, AutoResults> {
  const out = new Map<string, AutoResults>()
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  for (const [id, value] of Object.entries(raw)) {
    const r = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>
    const [from, to, through, revenue, markets] = [day(r.from), day(r.to), day(r.through), count(r.revenue), names(r.markets)]
    if (!from || !to || !through || revenue === null || markets.length === 0) continue
    out.set(id, { from, to, through, markets, missing: names(r.missing), revenue, orders: count(r.orders), sessions: count(r.sessions), plan: count(r.plan), lastYear: count(r.lastYear) })
  }
  return out
}

type Counted = Pick<Akce, 'type' | 'dateFrom' | 'dateTo' | 'domains'>

/** The numbers belong to the campaign only while it has the dates and domains they were counted for. */
export function autoFits(r: AutoResults, akce: Counted): boolean {
  if (!isCampaign(akce) || r.from !== akce.dateFrom || r.to !== akce.dateTo) return false
  if (akce.domains.length === 0) return r.missing.length === 0
  const counted = new Set([...r.markets, ...r.missing])
  return counted.size === new Set(akce.domains).size && akce.domains.every((d) => counted.has(d))
}

/** Records of the campaigns they still fit, by campaign id. */
export function autoResultsFor(akce: (Counted & Pick<Akce, 'id'>)[], all: Map<string, AutoResults>): Map<string, AutoResults> {
  const out = new Map<string, AutoResults>()
  for (const a of akce) {
    const r = all.get(a.id)
    if (r && autoFits(r, a)) out.set(a.id, r)
  }
  return out
}

const AUTO_FIELDS = ['revenue', 'orders', 'sessions'] as const
export type AutoField = (typeof AUTO_FIELDS)[number]

/**
 * Which results come from the daily numbers. All of them or none: a typed revenue may mean something else
 * than the whole e-shop (only the campaign's products, say), and dividing it by the e-shop's orders would
 * give a nonsense average order. So once any of the three is typed, only typed numbers count.
 */
export function autoFields(f: Finance, auto: AutoResults | undefined): AutoField[] {
  if (!auto || AUTO_FIELDS.some((k) => f.results[k] !== null)) return []
  return AUTO_FIELDS.filter((k) => auto[k] !== null)
}

/** Results to show and count with: what people typed, or while they typed none of the three, the daily numbers. */
export function withAuto(f: Finance, auto: AutoResults | undefined): Finance {
  const fields = autoFields(f, auto)
  if (!auto || fields.length === 0) return f
  return { ...f, results: { ...f.results, ...Object.fromEntries(fields.map((k) => [k, auto[k]])) } }
}

const AUTO_LABEL: Record<AutoField, string> = { revenue: 'tržby', orders: 'objednávky', sessions: 'návštěvy' }

/**
 * The paragraph under the result fields of the evaluation form: where the filled-in numbers come from,
 * or, once somebody typed their own, what the daily numbers say next to them.
 */
export function autoNote(f: Finance, auto: AutoResults, allDomains: string[]): string {
  const used = autoFields(f, auto)
  const scope = `celý e-shop (${domainSummary(auto.markets, allDomains)}) za ${formatRange(auto.from, auto.through)}${auto.through < auto.to ? ', kampaň ještě běží' : ''}`
  const without = auto.missing.length > 0 ? `Bez ${auto.missing.join(', ')}, denní data pro ně nejsou.` : ''
  if (used.length === 0) {
    const numbers = [`tržby ${formatMoney(auto.revenue)}`, auto.orders !== null ? `objednávky ${formatCount(auto.orders)}` : '', auto.sessions !== null ? `návštěvy ${formatCount(auto.sessions)}` : ''].filter(Boolean)
    return [`Počítá se s ručně vyplněnými čísly. Denní data pro srovnání, ${scope}: ${numbers.join(', ')}.`, without].filter(Boolean).join(' ')
  }
  const words = used.map((k) => AUTO_LABEL[k])
  const list = words.length > 1 ? `${words.slice(0, -1).join(', ')} a ${words[words.length - 1]}` : words[0]
  return [
    `${list.charAt(0).toUpperCase()}${list.slice(1)} doplnila appka z denních dat: ${scope}.`,
    without,
    'Jakmile tržby, objednávky nebo návštěvy vyplníš ručně, počítá se jen s ručně vyplněnými čísly.',
  ].filter(Boolean).join(' ')
}

/** Costs and results of every plan item that has any, with the daily numbers filled in. */
export function financeWithAuto(finance: Map<string, Finance>, auto: Map<string, AutoResults>): Map<string, Finance> {
  if (auto.size === 0) return finance
  const out = new Map(finance)
  for (const [id, r] of auto) out.set(id, withAuto(finance.get(id) ?? emptyFinance(), r))
  return out
}

// ---------- přístup ----------

/** Who may see money in the plan (document plan_access/finance); e-mails in lower case. */
export interface FinanceAccess {
  admins: string[]
  viewers: string[]
}

export const NO_ACCESS: FinanceAccess = { admins: [], viewers: [] }

const emails = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((e): e is string => typeof e === 'string').map((e) => e.trim().toLowerCase()).filter(Boolean))] : [])

export const normalizeAccess = (raw: unknown): FinanceAccess => {
  const r = (raw ?? {}) as Record<string, unknown>
  return { admins: emails(r.admins), viewers: emails(r.viewers) }
}

export const isFinanceAdmin = (access: FinanceAccess, email: string): boolean => access.admins.includes(email.toLowerCase())

export const canSeeFinance = (access: FinanceAccess, email: string): boolean => isFinanceAdmin(access, email) || access.viewers.includes(email.toLowerCase())
