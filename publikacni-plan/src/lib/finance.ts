import { type Person } from './model'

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

const NBSP = '\u00a0'
const group = (n: number, digits = 0): string => n.toLocaleString('cs-CZ', { minimumFractionDigits: digits, maximumFractionDigits: digits })

/** Whole CZK; amounts under 100 Kč (cost per visit) keep two decimals. */
export const formatMoney = (n: number | null): string => (n === null ? '–' : `${group(n, Math.abs(n) < 100 && !Number.isInteger(n) ? 2 : 0)}${NBSP}Kč`)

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
