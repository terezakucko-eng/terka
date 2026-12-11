/** Czech number formatting: space thousands separator, decimal comma, real minus sign. */
const nf = (digits: number) => new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const cache = new Map<number, Intl.NumberFormat>()
const fmt = (digits: number) => {
  if (!cache.has(digits)) cache.set(digits, nf(digits))
  return cache.get(digits)!
}

const clean = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ').replace(/^-/, '\u2212')

export const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

export function num(x: number | null | undefined, digits = 0): string {
  return isNum(x) ? clean(fmt(digits).format(x)) : '–'
}

/** 12 345 678 → '12,3 mil.'; 456 789 → '457 tis.'; 812 → '812'. */
export function compact(x: number | null | undefined): string {
  if (!isNum(x)) return '–'
  const a = Math.abs(x)
  if (a >= 1e9) return `${num(x / 1e9, 2)} mld.`
  if (a >= 1e6) return `${num(x / 1e6, a >= 1e8 ? 0 : 1)} mil.`
  if (a >= 1e4) return `${num(x / 1e3, 0)} tis.`
  return num(x, 0)
}

export const czk = (x: number | null | undefined) => (isNum(x) ? `${compact(x)} Kč` : '–')

/** Ratio → percent: 0.873 → '87,3 %'. */
export function pct(x: number | null | undefined, digits = 1): string {
  return isNum(x) ? `${num(x * 100, digits)} %` : '–'
}

/** Change ratio → signed percent: 0.052 → '+5,2 %', −0.1 → '−10,0 %'. */
export function delta(x: number | null | undefined, digits = 1): string {
  if (!isNum(x)) return '–'
  const s = num(Math.abs(x) * 100, digits)
  return `${x > 0 ? '+' : x < 0 ? '−' : '±'}${s} %`
}

/** Percentage-point change: 0.012 → '+1,2 p. b.'. */
export function pp(x: number | null | undefined, digits = 1): string {
  if (!isNum(x)) return '–'
  return `${x > 0 ? '+' : x < 0 ? '−' : '±'}${num(Math.abs(x) * 100, digits)} p. b.`
}
