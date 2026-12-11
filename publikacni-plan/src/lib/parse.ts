/** Reading and writing cell values the way a Czech Google Sheet shows and accepts them. */

export type Cell = string | number | boolean | null

/**
 * '118 756 Kč', '64,4', '27,3 %', '−1 200', '1.234,5' → number. Empty or non-numeric → null.
 * Spaces of any kind are thousands separators; a comma is the decimal mark.
 */
export function parseNumber(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  if (typeof raw !== 'string') return null
  let s = raw.replace(/[−–]/g, '-').replace(/[^\d,.-]/g, '')
  if (!/\d/.test(s)) return null
  const neg = s.startsWith('-')
  s = s.replace(/-/g, '')
  const comma = s.lastIndexOf(','), dot = s.lastIndexOf('.')
  if (comma >= 0 && dot >= 0) {
    const dec = Math.max(comma, dot)
    s = s.slice(0, dec).replace(/[.,]/g, '') + '.' + s.slice(dec + 1)
  } else if (comma >= 0) {
    s = s.replace(/,/g, (_, i: number) => (i === comma ? '.' : ''))
  } else if (dot >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '')
  }
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  return neg ? -n : n
}

/** 'RS CZ, RS SK' → ['RS CZ', 'RS SK'] */
export function splitList(raw: unknown): string[] {
  if (typeof raw !== 'string') return []
  return raw.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)
}

/** Header and list values are compared without case, diacritics-sensitive, ignoring repeated spaces. */
export const norm = (s: unknown): string => (typeof s === 'string' ? s : '').replace(/\s+/g, ' ').trim().toLowerCase()

const nf0 = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 })

/** Whole crowns; zero and missing values show as nothing. */
export function money(n: number | null | undefined, unit = true): string {
  if (n == null || !Number.isFinite(n) || Math.round(n) === 0) return ''
  return nf0.format(Math.round(n)) + (unit ? ' Kč' : '')
}

/** Column letters for a zero-based index: 0 → A, 26 → AA */
export function colLetter(index: number): string {
  let s = ''
  for (let n = index; n >= 0; n = Math.floor(n / 26) - 1) s = String.fromCharCode(65 + (n % 26)) + s
  return s
}

/** A sheet name as it must appear in a range. */
export const sheetRef = (name: string): string => `'${name.replace(/'/g, "''")}'`
