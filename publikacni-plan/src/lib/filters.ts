import { isSignificantDay, type Publikace, splitDomain } from './model'

export interface Filters {
  brands: string[]
  countries: string[]
  channels: string[]
  stores: string[]
  q: string
}

export const EMPTY_FILTERS: Filters = { brands: [], countries: [], channels: [], stores: [], q: '' }

export const hasDomainFilter = (f: Filters): boolean => f.brands.length > 0 || f.countries.length > 0

export const isFiltered = (f: Filters): boolean => hasDomainFilter(f) || f.channels.length > 0 || f.stores.length > 0 || f.q.trim() !== ''

const storesMatch = (stores: string[], f: Filters): boolean => f.stores.length === 0 || stores.some((s) => f.stores.includes(s))

function domainsMatch(domains: string[], f: Filters): boolean {
  if (!hasDomainFilter(f)) return true
  return domains.some((d) => {
    const { brand, country } = splitDomain(d)
    return (f.brands.length === 0 || f.brands.includes(brand)) && (f.countries.length === 0 || f.countries.includes(country))
  })
}

const norm = (s: string): string => s.toLocaleLowerCase('cs').normalize('NFD').replace(/\p{Diacritic}/gu, '')

function textMatch(f: Filters, ...texts: string[]): boolean {
  const q = norm(f.q.trim())
  return q === '' || texts.some((t) => norm(t).includes(q))
}

/** Significant days belong to everyone: brand, country, store and channel filters keep them, only the search does not. */
export function matchPublikace(p: Publikace, f: Filters): boolean {
  if (isSignificantDay(p)) return textMatch(f, p.name, p.description)
  return domainsMatch(p.domains, f)
    && storesMatch(p.stores, f)
    && (f.channels.length === 0 || p.channels.some((c) => f.channels.includes(c)))
    && textMatch(f, p.name, p.description)
}

/** How much of a group of channels the filter has: all of it, some of it, or none. */
export function groupState(channels: string[], picked: string[]): 'all' | 'some' | 'none' {
  const n = channels.filter((c) => picked.includes(c)).length
  return n === 0 ? 'none' : n === channels.length ? 'all' : 'some'
}

/** A click on a group: a group marked whole is unmarked, otherwise all its channels are marked (the rest of the choice stays). */
export function toggleGroup(picked: string[], channels: string[]): string[] {
  if (groupState(channels, picked) === 'all') return picked.filter((c) => !channels.includes(c))
  return [...picked, ...channels.filter((c) => !picked.includes(c))]
}
