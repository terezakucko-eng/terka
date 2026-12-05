import { addDays, type ISODate } from './dates'
import type { Cost, CostKind, CostTag, Finance } from './finance'

/** One approved invoice row of the finance plan, in whole CZK without VAT. */
export interface Invoice {
  /** Stays the same between refreshes: document number, booked month and the order within them. */
  id: string
  doc: string
  /** Day of supply; '' when the finance plan has none. */
  date: ISODate | ''
  /** The month the cost is booked in, 'YYYY-MM'. */
  month: string
  /** Budget line of the finance plan ('Billboardy', 'PPC Google - CZ'…). */
  line: string
  supplier: string
  text: string
  amount: number
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '')

/** The stored form is one array per invoice: [id, document, day, month, line, supplier, text, amount]. Rows that do not fit are left out. */
export function normalizeInvoices(raw: unknown): Invoice[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((r): Invoice[] => {
    if (!Array.isArray(r)) return []
    const [id, doc, date, month, line, supplier, text, amount] = r as unknown[]
    if (typeof id !== 'string' || !id || typeof amount !== 'number' || !(amount > 0) || !/^\d{4}-\d{2}$/.test(str(month))) return []
    return [{ id, doc: str(doc), date: /^\d{4}-\d{2}-\d{2}$/.test(str(date)) ? str(date) : '', month: str(month), line: str(line), supplier: str(supplier), text: str(text), amount: Math.round(amount) }]
  })
}

/** Groups of budget lines, for narrowing the list down. The first rule that fits wins, so the order matters. */
export const INVOICE_GROUPS = ['Média', 'Influenceři, PR, eventy', 'Výroba a grafika', 'CRM', 'Výkon', 'Ostatní'] as const
export type InvoiceGroup = (typeof INVOICE_GROUPS)[number]

const plain = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const GROUP_RULES: [RegExp, InvoiceGroup][] = [
  [/vyrob|spot|grafi|focen|tiskovin|preklad|korektur|kreativ/, 'Výroba a grafika'],
  [/influ|\bpr\b|brand|konferenc|event|sponz/, 'Influenceři, PR, eventy'],
  [/\btv\b|televiz|radi[oa]|billboard|outdoor|\bkin[oa]\b|display|ostatni reklama/, 'Média'],
  [/e-?mail|\bsms\b|newsletter/, 'CRM'],
  [/ppc|heureka|zbozi|affil|srovn|arukereso|compari|ceneje|seznam|sklik|\bseo\b|socialni site|\bmeta\b|facebook/, 'Výkon'],
]

export const invoiceGroup = (line: string): InvoiceGroup => GROUP_RULES.find(([rule]) => rule.test(plain(line)))?.[1] ?? 'Ostatní'

/** A first guess from the budget line; whoever adds the cost can change it. */
export function guessTag(line: string): CostTag {
  const group = invoiceGroup(line)
  if (group === 'Média') return /display/.test(plain(line)) ? 'Performance' : 'Brand'
  return group === 'Influenceři, PR, eventy' || group === 'Výroba a grafika' ? 'Brand' : 'Performance'
}

/** Media, fees and ad spend are direct; production, services and tools around the campaign are indirect. */
export function guessKind(line: string): CostKind {
  const s = plain(line)
  if (/poplatk/.test(s)) return 'direct'
  if (invoiceGroup(line) === 'Výroba a grafika') return 'indirect'
  return /extern|\bit\b|licen|zpracovani dat|cestovn|operativ|pruzkum|material|rezie/.test(s) ? 'indirect' : 'direct'
}

export function costFromInvoice(inv: Invoice): Cost {
  const what = [inv.supplier, inv.text].filter(Boolean).join(': ')
  return { amount: inv.amount, tag: guessTag(inv.line), kind: guessKind(inv.line), note: `${what || inv.line} (${inv.doc})`, invoice: inv.id }
}

/** Invoice id → id of the plan item that already counts it among its costs. */
export function usedInvoices(finance: Map<string, Finance>): Map<string, string> {
  const used = new Map<string, string>()
  for (const [akceId, f] of finance) for (const c of f.costs) if (c.invoice && !used.has(c.invoice)) used.set(c.invoice, akceId)
  return used
}

/** Invoices tend to come a little before the campaign (production) and after it (media at the end of the month). */
const AROUND_DAYS = 31

export interface InvoiceQuery {
  from: ISODate
  to: ISODate
  /** Name of the campaign: invoices that mention it come first. */
  name: string
  search: string
  group: InvoiceGroup | ''
  /** Only invoices booked or supplied around the campaign's dates. */
  near: boolean
}

export interface InvoiceOffer {
  invoice: Invoice
  /** The description of the invoice mentions the campaign's name. */
  named: boolean
}

/** Words every other campaign has say nothing about which invoice belongs to it. */
const COMMON = new Set(['akce', 'kampan', 'sleva', 'slevy', 'tyden', 'mesic', 'vikend', 'novy', 'nova', 'nove', 'velka', 'velky', 'jarni', 'letni', 'zimni', 'podzimni'])
const words = (name: string): string[] => plain(name).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !COMMON.has(w))

/** Invoices that fit the query: the ones naming the campaign first, then the biggest. */
export function offerInvoices(invoices: Invoice[], q: InvoiceQuery): InvoiceOffer[] {
  const first = addDays(q.from, -AROUND_DAYS)
  const last = addDays(q.to, AROUND_DAYS)
  const needle = plain(q.search.trim())
  const nameWords = words(q.name)
  return invoices
    .filter((inv) => {
      if (q.group && invoiceGroup(inv.line) !== q.group) return false
      if (needle && !plain(`${inv.supplier} ${inv.text} ${inv.line} ${inv.doc}`).includes(needle)) return false
      if (!q.near) return true
      return inv.date ? inv.date >= first && inv.date <= last : inv.month >= first.slice(0, 7) && inv.month <= last.slice(0, 7)
    })
    .map((invoice) => ({ invoice, named: nameWords.some((w) => plain(invoice.text).includes(w)) }))
    .sort((a, b) => Number(b.named) - Number(a.named) || b.invoice.amount - a.invoice.amount || a.invoice.id.localeCompare(b.invoice.id))
}
