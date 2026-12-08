import { diffDays, type ISODate } from './dates'
import { type Lists } from './model'

/** Only web addresses are ever made clickable; anything else typed into a link cell stays plain text. */
export const webUrl = (raw: string): string | null => {
  const s = raw.trim()
  return /^https?:\/\/[^\s<>"']+$/i.test(s) ? s : null
}

/** Host of an address without 'www.', to say where a link leads; '' when it cannot be read. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

export interface TextPart {
  text: string
  /** Set on the parts that are web addresses. */
  href?: string
}

/** Splits a text into plain parts and web addresses, so a description shows its links as links. Punctuation right after an address stays outside it. */
export function linkParts(text: string): TextPart[] {
  const parts: TextPart[] = []
  let last = 0
  for (const m of text.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    const url = m[0].replace(/[.,;:!?)\]]+$/, '')
    const start = m.index ?? 0
    if (start > last) parts.push({ text: text.slice(last, start) })
    parts.push({ text: url, href: url })
    last = start + url.length
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}

/** Length of an activity in words: '1 den', '3 dny', '15 dní'. */
export function lengthText(from: ISODate, to: ISODate): string {
  const n = diffDays(from, to) + 1
  return n === 1 ? '1 den' : n < 5 ? `${n} dny` : `${n} dní`
}

/** Where the activity stands against today, in words. */
export function whenText(from: ISODate, to: ISODate, today: ISODate): string {
  if (today < from) {
    const n = diffDays(today, from)
    return n === 1 ? 'začíná zítra' : `začíná za ${n} ${n < 5 ? 'dny' : 'dní'}`
  }
  if (today > to) {
    const n = diffDays(to, today)
    return n === 1 ? 'skončila včera' : `skončila před ${n} dny`
  }
  const left = diffDays(today, to)
  if (left === 0) return from === to ? 'je dnes' : 'dnes končí'
  if (left === 1) return 'běží, končí zítra'
  return left < 5 ? `běží, zbývají ${left} dny` : `běží, zbývá ${left} dní`
}

export interface BrandMarkets {
  /** '' for markets the lists do not know. */
  brand: string
  countries: string[]
}

/** Markets of an activity under their brands, in the order of the lists; market codes the lists do not know come last as they are written. */
export function marketsByBrand(lists: Lists, markets: string[]): BrandMarkets[] {
  const out: BrandMarkets[] = []
  const add = (brand: string, country: string) => {
    const found = out.find((b) => b.brand === brand)
    if (found) found.countries.push(country)
    else out.push({ brand, countries: [country] })
  }
  for (const m of lists.markets) if (markets.includes(m.code)) add(m.brand, m.country)
  const known = new Set(lists.markets.map((m) => m.code))
  const unknown = markets.filter((code) => !known.has(code))
  if (unknown.length) out.push({ brand: '', countries: unknown })
  return out
}
