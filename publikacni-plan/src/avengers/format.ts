/** Czech number formats for the Avengers screens. A missing or non-finite value is shown as "–". */
const NBSP = ' '
const ok = (v: number | null | undefined): v is number => v != null && Number.isFinite(v)
const grp = (n: number) => String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)

export const fN = (v: number | null | undefined): string => (ok(v) ? (Math.round(v) < 0 ? '−' : '') + grp(v) : '–')
export const fKc = (v: number | null | undefined): string => (ok(v) ? `${fN(v)}${NBSP}Kč` : '–')
/** With an explicit plus for gains. */
export const fS = (v: number | null | undefined): string => (ok(v) ? (Math.round(v) > 0 ? '+' : '') + fKc(v) : '–')

export function fP(v: number | null | undefined, decimals = 0): string {
  if (!ok(v)) return '–'
  let s = v.toFixed(decimals)
  if (Number(s) === 0) s = s.replace('-', '')
  return `${s.replace('-', '−').replace('.', ',')}${NBSP}%`
}

/** Millions with one decimal, otherwise whole crowns. */
export function fMil(v: number | null | undefined): string {
  if (!ok(v)) return '–'
  const a = Math.abs(v)
  const sign = Math.round(v) < 0 ? '−' : ''
  return a >= 1e6 ? `${sign}${(a / 1e6).toFixed(1).replace('.', ',')}${NBSP}mil.${NBSP}Kč` : `${sign}${grp(a)}${NBSP}Kč`
}

/** Short money for narrow tables: 19 829 818 → "19,8 mil.", 737 038 → "737 tis.". */
export function fShort(v: number | null | undefined): string {
  if (!ok(v)) return '–'
  const a = Math.abs(v)
  const sign = Math.round(v) < 0 ? '−' : ''
  if (a >= 999_500) return `${sign}${(a / 1e6).toFixed(1).replace('.', ',')}${NBSP}mil.`
  if (a >= 1e3) return `${sign}${Math.round(a / 1e3)}${NBSP}tis.`
  return `${sign}${grp(a)}`
}

/** Short axis labels: 2 500 → "2,5 tis.", 3 000 000 → "3 mil.". */
export function kcTick(v: number): string {
  const a = Math.abs(v)
  const sign = v < 0 ? '−' : ''
  const dec = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1)).replace('.', ',')
  if (a >= 1e6) return `${sign}${dec(a / 1e6)} mil.`
  if (a >= 1e3) return `${sign}${dec(a / 1e3)} tis.`
  return sign + Math.round(a)
}

/** "2.12.2026" → "2. 12. 2026" */
export const dmy = (d: string | null | undefined): string => String(d ?? '').replace(/\./g, '. ').replace(/\s+/g, ' ').trim()

export type Tone = 'ok' | 'warn' | 'bad' | ''
/** Plan fulfilment: met, 90–100 %, below 90 %. */
export const tone = (p: number | null | undefined): Tone => (!ok(p) ? '' : p >= 100 ? 'ok' : p >= 90 ? 'warn' : 'bad')
/** Spend drawn against plan: within 90–110 %, over, or under. */
export const spendTone = (p: number | null | undefined): 'ok' | 'over' | 'under' | '' => (!ok(p) ? '' : p > 110 ? 'over' : p >= 90 ? 'ok' : 'under')

/** Background of a table cell by tone. */
export const TONE_BG: Record<string, string> = { ok: 'bg-ok/15', warn: 'bg-warn/20', bad: 'bg-danger/15', over: 'bg-warn/20', under: 'bg-muted/15', '': '' }
