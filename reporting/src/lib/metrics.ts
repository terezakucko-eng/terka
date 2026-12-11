import { isNum } from './format'

/**
 * Metric definitions in one place. Components never compute metrics themselves.
 * All functions are null-safe: a missing input gives null, never NaN or Infinity.
 */
export type Num = number | null | undefined
export type Series = readonly Num[]

export const sum = (xs: Series): number => xs.reduce<number>((a, x) => a + (isNum(x) ? x : 0), 0)

/** Sum that stays null when no value is present at all (so "no data" is not shown as 0). */
export function sumOrNull(xs: Series): number | null {
  let any = false
  let s = 0
  for (const x of xs) if (isNum(x)) { any = true; s += x }
  return any ? s : null
}

/** Running total; positions after the last value stay null so charts stop at the data. */
export function cumulative(xs: Series): (number | null)[] {
  let last = -1
  xs.forEach((x, i) => { if (isNum(x)) last = i })
  let s = 0
  return xs.map((x, i) => {
    if (i > last) return null
    s += isNum(x) ? x : 0
    return s
  })
}

export function ratio(a: Num, b: Num): number | null {
  return isNum(a) && isNum(b) && b !== 0 ? a / b : null
}

/** Relative change a vs. b (YoY, WoW, vs. target): 0.05 = +5 %. */
export function change(a: Num, b: Num): number | null {
  const r = ratio(a, b)
  return r === null ? null : r - 1
}

/** Attainment = actual to date / target to date (not / full-month target). */
export const attainment = (mtd: Num, targetToDate: Num) => ratio(mtd, targetToDate)

/** Linear runrate: MTD / elapsed days × days in month. Ignores the month's shape. */
export function runrateLinear(mtd: Num, elapsedDays: number, daysInMonth: number): number | null {
  return isNum(mtd) && elapsedDays > 0 ? (mtd / elapsedDays) * daysInMonth : null
}

/** Seasonal runrate: MTD scaled by the share of the target curve already behind us. */
export function runrateSeasonal(mtd: Num, targetToDate: Num, targetMonth: Num): number | null {
  const share = ratio(targetToDate, targetMonth)
  return isNum(mtd) && share ? mtd / share : null
}

/** What we need per remaining day to hit the month target. */
export function requiredPerDay(targetMonth: Num, mtd: Num, remainingDays: number): number | null {
  if (!isNum(targetMonth) || !isNum(mtd) || remainingDays <= 0) return null
  return Math.max(0, targetMonth - mtd) / remainingDays
}

/** PNO (cost share of revenue) = spend / revenue. */
export const pno = (spend: Num, revenue: Num) => ratio(spend, revenue)
/** ROAS = revenue / spend. */
export const roas = (revenue: Num, spend: Num) => ratio(revenue, spend)

export type Tone = 'ok' | 'warn' | 'danger' | 'neutral'

/** Traffic light for attainment to date. */
export function attainmentTone(a: Num): Tone {
  if (!isNum(a)) return 'neutral'
  if (a >= 1) return 'ok'
  if (a >= 0.95) return 'warn'
  return 'danger'
}

/** Traffic light for the month outlook: the whole prediction band vs. the target. */
export function outlookTone(lo: Num, hi: Num, target: Num): Tone {
  if (!isNum(target) || !isNum(lo) || !isNum(hi)) return 'neutral'
  if (lo >= target) return 'ok'
  if (hi < target) return 'danger'
  return 'warn'
}

/** Element-wise sum of aligned series (null where every input is null). */
export function addSeries(list: readonly Series[]): (number | null)[] {
  const n = Math.max(0, ...list.map((s) => s.length))
  return Array.from({ length: n }, (_, i) => sumOrNull(list.map((s) => s[i])))
}

/** Sum of a series over index window [from, to] inclusive, clipped to bounds. */
export function windowSum(xs: Series, from: number, to: number): number | null {
  return sumOrNull(xs.slice(Math.max(0, from), Math.min(xs.length, to + 1)))
}
