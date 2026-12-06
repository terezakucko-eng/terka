import { describe, expect, it } from 'vitest'
import { EMPTY_FILTERS, groupState, matchAkce, matchPublikace, toggleGroup } from '../src/lib/filters'
import { type Akce, type Publikace, SIGNIFICANT_DAY, brandsOf, emptyLinks, isWebLink, splitDomain, statusOf } from '../src/lib/model'

const pub = (over: Partial<Publikace> = {}): Publikace => ({
  id: 'p', name: 'Newsletter Valentýn', dateFrom: '2027-02-01', dateTo: '2027-02-14', channels: ['Newsletter'],
  domains: ['Růžový Slon CZ'], stores: [], akceId: null, description: '', links: emptyLinks(), ready: false, ...over,
})

const akce = (over: Partial<Akce> = {}): Akce => ({
  id: 'a', name: 'Valentýn', type: 'Hlavní kampaň', dateFrom: '2027-02-01', dateTo: '2027-02-14',
  domains: ['Kondomshop SK'], stores: [], benefit: '', info: '', links: emptyLinks(), ...over,
})

describe('status', () => {
  it('follows the dates, with "ready" before the start', () => {
    const p = pub()
    expect(statusOf(p, '2027-01-20')).toBe('priprava')
    expect(statusOf({ ...p, ready: true }, '2027-01-20')).toBe('kespusteni')
    expect(statusOf(p, '2027-02-01')).toBe('aktivni')
    expect(statusOf(p, '2027-02-14')).toBe('aktivni')
    expect(statusOf(p, '2027-02-15')).toBe('ukoncena')
  })
})

describe('domains', () => {
  it('splits brand and country', () => {
    expect(splitDomain('Růžový Slon CZ')).toEqual({ brand: 'Růžový Slon', country: 'CZ' })
    expect(brandsOf(['Růžový Slon CZ', 'Růžový Slon SK', 'Flagranti CZ'])).toEqual(['Růžový Slon', 'Flagranti'])
  })
})

describe('filters', () => {
  it('combines brand and country on the same domain', () => {
    const p = pub({ domains: ['Růžový Slon CZ', 'Kondomshop SK'] })
    expect(matchPublikace(p, { ...EMPTY_FILTERS, brands: ['Kondomshop'] })).toBe(true)
    expect(matchPublikace(p, { ...EMPTY_FILTERS, brands: ['Kondomshop'], countries: ['CZ'] })).toBe(false)
    expect(matchPublikace(p, { ...EMPTY_FILTERS, countries: ['SK'] })).toBe(true)
  })

  it('filters channels and searches without diacritics', () => {
    expect(matchPublikace(pub(), { ...EMPTY_FILTERS, channels: ['SMS'] })).toBe(false)
    expect(matchPublikace(pub(), { ...EMPTY_FILTERS, q: 'valentyn' })).toBe(true)
  })

  it('filters by store and keeps items for any of the chosen stores', () => {
    const p = pub({ stores: ['Havířov', 'Praha – Quadrio'] })
    expect(matchPublikace(p, { ...EMPTY_FILTERS, stores: ['Havířov'] })).toBe(true)
    expect(matchPublikace(p, { ...EMPTY_FILTERS, stores: ['Brno – Melody Mall'] })).toBe(false)
    expect(matchPublikace(pub(), { ...EMPTY_FILTERS, stores: ['Havířov'] })).toBe(false)
    expect(matchAkce(akce({ type: SIGNIFICANT_DAY }), { ...EMPTY_FILTERS, stores: ['Havířov'] })).toBe(true)
  })

  it('marks and unmarks a group of channels at once and keeps the rest of the choice', () => {
    const ig = ['IG - post', 'IG - reels']
    expect(groupState(ig, [])).toBe('none')
    expect(groupState(ig, ['IG - post', 'SMS'])).toBe('some')
    expect(toggleGroup(['SMS', 'IG - post'], ig)).toEqual(['SMS', 'IG - post', 'IG - reels'])
    expect(groupState(ig, ['SMS', 'IG - post', 'IG - reels'])).toBe('all')
    expect(toggleGroup(['SMS', 'IG - post', 'IG - reels'], ig)).toEqual(['SMS'])
  })

  it('keeps significant days under any domain filter', () => {
    const f = { ...EMPTY_FILTERS, brands: ['Flagranti'] }
    expect(matchAkce(akce(), f)).toBe(false)
    expect(matchAkce(akce({ type: SIGNIFICANT_DAY }), f)).toBe(true)
    expect(matchAkce(akce({ domains: [] }), f)).toBe(true)
  })
})

describe('links', () => {
  it('offers only web addresses as clickable links', () => {
    expect(isWebLink('https://app.basecamp.com/3317373/buckets/45674654/todolists/9467320222')).toBe(true)
    expect(isWebLink('  http://example.com/a?b=1#c ')).toBe(true)
    expect(isWebLink('')).toBe(false)
    expect(isWebLink('mini pomůcky')).toBe(false)
    expect(isWebLink('javascript:alert(1)')).toBe(false)
    expect(isWebLink('https://example.com a další text')).toBe(false)
  })
})
