/** ISO calendar date 'YYYY-MM-DD' (no time zone: reporting days are Prague calendar days). */
export type ISODate = string
/** Month key 'YYYY-MM'. */
export type MonthKey = string

const pad = (n: number) => String(n).padStart(2, '0')

export const toISO = (d: Date): ISODate => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
export const fromISO = (s: ISODate): Date => new Date(`${s}T00:00:00Z`)

export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s)
  d.setUTCDate(d.getUTCDate() + n)
  return toISO(d)
}

export const monthOf = (s: ISODate): MonthKey => s.slice(0, 7)

export function daysInMonth(m: MonthKey): number {
  const [y, mo] = m.split('-').map(Number)
  return new Date(Date.UTC(y, mo, 0)).getUTCDate()
}

/** All days of a month as ISO dates. */
export function monthDays(m: MonthKey): ISODate[] {
  return Array.from({ length: daysInMonth(m) }, (_, i) => `${m}-${pad(i + 1)}`)
}

export function addMonths(m: MonthKey, n: number): MonthKey {
  const [y, mo] = m.split('-').map(Number)
  const d = new Date(Date.UTC(y, mo - 1 + n, 1))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
}

/** 0 = Monday … 6 = Sunday. */
export const weekday = (s: ISODate): number => (fromISO(s).getUTCDay() + 6) % 7

export const WEEKDAY_SHORT = ['po', 'út', 'st', 'čt', 'pá', 'so', 'ne']
export const MONTH_NAMES = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec']
export const MONTH_SHORT = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro']

/** '2026-12-09' → '9. 12. 2026' (or '9. 12.' without the year). */
export function formatDate(s: ISODate, withYear = true): string {
  const [y, m, d] = s.split('-').map(Number)
  return withYear ? `${d}. ${m}. ${y}` : `${d}. ${m}.`
}

/** '2026-12' → 'prosinec 2026'. */
export function formatMonth(m: MonthKey): string {
  const [y, mo] = m.split('-').map(Number)
  return `${MONTH_NAMES[mo - 1]} ${y}`
}

/** Inclusive list of days between two ISO dates. */
export function dayRange(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d)
  return out
}
