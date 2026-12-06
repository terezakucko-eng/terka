import { hostOf, webUrl } from '../marketing/lib/detail'
import { money } from '../marketing/lib/parse'
import { costTotal, type Costs, domainsByBrand, LINK_LABELS, type Links, type Publikace, splitDomain } from './model'

export interface BrandLine {
  brand: string
  /** 'všechny země' when every country of a brand with more than one is chosen. */
  countries: string
}

/** Domains of an item as one line per brand: 'Růžový Slon' – 'CZ, SK' or 'všechny země'. */
export function brandLines(domains: string[], allDomains: string[]): BrandLine[] {
  const all = new Map(domainsByBrand(allDomains))
  return domainsByBrand(domains).map(([brand, ds]) => {
    const full = all.get(brand)
    const every = !!full && full.length > 1 && full.every((d) => ds.includes(d))
    return { brand, countries: every ? 'všechny země' : ds.map((d) => splitDomain(d).country || d).join(', ') }
  })
}

export interface LinkLine {
  key: keyof Links
  label: string
  /** Set only for web addresses; anything else stays plain text. */
  url: string | null
  /** Where a web link leads, or the text as it was typed. */
  text: string
}

/** The filled links of an item in the order of the form. */
export function linkLines(links: Links): LinkLine[] {
  return (Object.keys(LINK_LABELS) as (keyof Links)[])
    .filter((k) => links[k]?.trim())
    .map((k) => {
      const url = webUrl(links[k])
      return { key: k, label: LINK_LABELS[k], url, text: url ? hostOf(url) || url : links[k].trim() }
    })
}

/** Publications linked to a plan item, by date. */
export const linkedTo = (akceId: string, publikace: Publikace[]): Publikace[] =>
  publikace.filter((p) => p.akceId === akceId).sort((a, b) => a.dateFrom.localeCompare(b.dateFrom) || a.name.localeCompare(b.name, 'cs'))

export interface CostLines {
  /** Brand + Performance; 0 when nothing is written in. */
  total: number
  /** The three boxes of the detail: Brand, Performance, together. */
  parts: [string, string][]
  /** How much of it is indirect and what it is for, as one sentence. */
  detail: string
}

/** Costs of a campaign as the detail shows them. */
export function costLines(c: Costs | undefined): CostLines {
  const total = costTotal(c)
  const indirect = c?.indirect ? `Z toho vedlejší ${money(c.indirect)}.` : ''
  const note = c?.note.trim() ? `Za co: ${c.note.trim()}` : ''
  return {
    total,
    parts: [['Brand', money(c?.brand) || '–'], ['Performance', money(c?.performance) || '–'], ['Celkem', money(total) || '–']],
    detail: [indirect, note].filter(Boolean).join(' '),
  }
}
