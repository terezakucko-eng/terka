/**
 * Rows of the export spreadsheet. Everything is text: dates as RRRR-MM-DD, lists joined by a comma,
 * so whoever reads the sheet (a person or a program) gets the same value the plan holds.
 * No money here: costs and results live in other collections and are never read.
 */

export const APP_URL = 'https://publikacni-plan.web.app'
export const TIME_ZONE = 'Europe/Prague'

export const TAB = { akce: 'Akce', publikace: 'Publikace', status: 'Stav exportu' } as const

export interface PlanDoc {
  id: string
  data: Record<string, unknown>
}

export type Trigger = 'schedule' | 'manual'

/** How one export went; kept in Firestore for the Settings card and written to the status sheet. */
export interface Outcome {
  at: number
  ok: boolean
  akce: number
  publikace: number
  error: string
  trigger: Trigger
  /** Who started the run by hand (the GitHub account); empty for the scheduled run. */
  by: string
  /** When the data sheets were last written in full; null = never. */
  dataAt: number | null
}

/** A cell of Google Sheets holds at most 50 000 characters. */
const CELL_LIMIT = 49_000

const clip = (s: string): string => (s.length > CELL_LIMIT ? `${s.slice(0, CELL_LIMIT)}…` : s)

const text = (v: unknown): string => clip(typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')

const list = (v: unknown): string => clip(Array.isArray(v) ? v.map(text).filter(Boolean).join(', ') : '')

const LINK_LABELS: [string, string][] = [
  ['basecamp', 'Basecamp'],
  ['products', 'Soupis produktů'],
  ['birthSheet', 'Rodný list kampaně'],
  ['graphics', 'Grafika (Google disk)'],
  ['sms', 'Nastavení SMS'],
]

/** Filled links, one per line: "Basecamp: https://…". */
function links(v: unknown): string {
  const raw = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return clip(LINK_LABELS.map(([key, label]) => [label, text(raw[key])]).filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n'))
}

const person = (v: unknown): string => {
  const p = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  return text(p.name) || text(p.email)
}

const stampParts = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Milliseconds → "RRRR-MM-DD HH:MM" in Prague time; anything else → "". */
export function stamp(ms: unknown): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return ''
  const p = Object.fromEntries(stampParts.formatToParts(new Date(ms)).map((x) => [x.type, x.value]))
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The app opens an item only in the year it loads, so the link carries the item's month too. */
function appLink(kind: 'a' | 'p', id: string, dateFrom: string): string {
  const month = DAY.test(dateFrom) ? `m=${dateFrom.slice(0, 7)}&` : ''
  return `${APP_URL}/?${month}open=${kind}:${encodeURIComponent(id)}`
}

const collator = new Intl.Collator('cs')
const order = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** By start date; items of the same day keep one fixed order from export to export. */
function byDate(a: PlanDoc, b: PlanDoc): number {
  const key = (d: PlanDoc, field: string) => text(d.data[field])
  return order(key(a, 'dateFrom'), key(b, 'dateFrom'))
    || order(key(a, 'dateTo'), key(b, 'dateTo'))
    || collator.compare(key(a, 'name'), key(b, 'name'))
    || order(a.id, b.id)
}

export const AKCE_HEAD = ['ID', 'Název', 'Typ', 'Datum od', 'Datum do', 'Domény', 'Prodejny', 'Benefit', 'Info', 'Odkazy', 'Vytvořil', 'Vytvořeno', 'Upravil', 'Upraveno', 'Odkaz do appky']

export function akceRows(akce: PlanDoc[]): string[][] {
  return [AKCE_HEAD, ...[...akce].sort(byDate).map(({ id, data: d }) => [
    id, text(d.name), text(d.type), text(d.dateFrom), text(d.dateTo), list(d.domains), list(d.stores), text(d.benefit), text(d.info), links(d.links),
    person(d.createdBy), stamp(d.createdAt), person(d.updatedBy), stamp(d.updatedAt), appLink('a', id, text(d.dateFrom)),
  ])]
}

export const PUBLIKACE_HEAD = ['ID', 'Název', 'Datum od', 'Datum do', 'Kanály', 'Domény', 'Prodejny', 'Akce – ID', 'Akce – název', 'Popis', 'Připraveno', 'Odkazy', 'Upravil', 'Upraveno', 'Odkaz do appky']

export function publikaceRows(publikace: PlanDoc[], akce: PlanDoc[]): string[][] {
  const akceName = new Map(akce.map((a) => [a.id, text(a.data.name)]))
  return [PUBLIKACE_HEAD, ...[...publikace].sort(byDate).map(({ id, data: d }) => {
    const akceId = text(d.akceId)
    return [
      id, text(d.name), text(d.dateFrom), text(d.dateTo), list(d.channels), list(d.domains), list(d.stores), akceId, akceName.get(akceId) ?? '', text(d.description),
      d.ready === true ? 'ano' : 'ne', links(d.links), person(d.updatedBy), stamp(d.updatedAt), appLink('p', id, text(d.dateFrom)),
    ]
  })]
}

export function statusRows(o: Outcome): string[][] {
  return [
    ['Údaj', 'Hodnota'],
    ['Poslední export', stamp(o.at)],
    ['Výsledek', o.ok ? 'v pořádku' : 'chyba'],
    ['Spuštění', o.trigger === 'schedule' ? 'automaticky (denně kolem 6:00 a 13:00)' : `ručně na GitHubu${o.by ? ` (${o.by})` : ''}`],
    ['Počet akcí', String(o.akce)],
    ['Počet publikací', String(o.publikace)],
    ['Chyby', o.error || 'žádné'],
    ['Data v listech jsou z', o.dataAt ? stamp(o.dataAt) : 'zatím žádný úspěšný export'],
    ['Časové pásmo', TIME_ZONE],
    ['Poznámka', 'Listy přepisuje appka při každém exportu, ruční úpravy se ztratí. Náklady a výsledky kampaní se neexportují.'],
  ]
}
