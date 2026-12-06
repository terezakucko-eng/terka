import { describe, expect, it } from 'vitest'
import { EMPTY_FILTERS, groupState, matchPublikace, toggleGroup } from '../src/lib/filters'
import {
  brandsOf, campaignChannels, canSeeMoney, DEFAULT_LISTS, emptyLinks, isCampaign, isMoneyAdmin, isWebLink, normalizeAccess, type Publikace, SIGNIFICANT_DAY,
  splitDomain, statusOf,
} from '../src/lib/model'

const pub = (over: Partial<Publikace> = {}): Publikace => ({
  id: 'p', name: 'Newsletter Valentýn', dateFrom: '2027-02-01', dateTo: '2027-02-14', channels: ['Newsletter'],
  domains: ['Růžový Slon CZ'], stores: [], description: '', links: emptyLinks(), ready: false, ...over,
})

const day = pub({ name: 'Den otevřených dveří', channels: [SIGNIFICANT_DAY], domains: ['Kondomshop SK'] })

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
    expect(matchPublikace(day, { ...EMPTY_FILTERS, stores: ['Havířov'] })).toBe(true)
  })

  it('marks and unmarks a group of channels at once and keeps the rest of the choice', () => {
    const ig = ['IG - post', 'IG - reels']
    expect(groupState(ig, [])).toBe('none')
    expect(groupState(ig, ['IG - post', 'SMS'])).toBe('some')
    expect(toggleGroup(['SMS', 'IG - post'], ig)).toEqual(['SMS', 'IG - post', 'IG - reels'])
    expect(groupState(ig, ['SMS', 'IG - post', 'IG - reels'])).toBe('all')
    expect(toggleGroup(['SMS', 'IG - post', 'IG - reels'], ig)).toEqual(['SMS'])
  })

  it('keeps significant days under any brand, country or channel filter, but not under a search that misses them', () => {
    expect(matchPublikace(pub(), { ...EMPTY_FILTERS, brands: ['Flagranti'] })).toBe(false)
    expect(matchPublikace(day, { ...EMPTY_FILTERS, brands: ['Flagranti'], countries: ['CZ'] })).toBe(true)
    expect(matchPublikace(day, { ...EMPTY_FILTERS, channels: ['Newsletter'] })).toBe(true)
    expect(matchPublikace(day, { ...EMPTY_FILTERS, q: 'dveri' })).toBe(true)
    expect(matchPublikace(day, { ...EMPTY_FILTERS, q: 'valentyn' })).toBe(false)
  })
})

describe('campaigns and significant days', () => {
  it('draws publications of the Kampaně channels as campaigns, but never a significant day', () => {
    const campaigns = campaignChannels(DEFAULT_LISTS)
    expect([...campaigns]).toEqual(['Hlavní kampaň', 'Sekundární kampaň', 'Vendor', 'Kupon do objednávek'])
    expect(isCampaign(pub({ channels: ['Hlavní kampaň'] }), campaigns)).toBe(true)
    expect(isCampaign(pub({ channels: ['Newsletter', 'Vendor'] }), campaigns)).toBe(true)
    expect(isCampaign(pub(), campaigns)).toBe(false)
    expect(isCampaign(pub({ channels: [SIGNIFICANT_DAY, 'Hlavní kampaň'] }), campaigns)).toBe(false)
    // A channel moved into the group in Nastavení becomes a campaign too.
    const lists = { ...DEFAULT_LISTS, channelGroups: [{ name: 'Kampaně', channels: ['Soutěž'] }] }
    expect(isCampaign(pub({ channels: ['Soutěž'] }), campaignChannels(lists))).toBe(true)
  })
})

describe('money list', () => {
  it('lets admins and viewers see money, in any letter case, and only admins change the list', () => {
    const access = normalizeAccess({ admins: [' Spravce '], viewers: ['ppc', 5] })
    expect(access).toEqual({ admins: ['spravce'], viewers: ['ppc'] })
    expect(canSeeMoney(access, 'PPC')).toBe(true)
    expect(canSeeMoney(access, 'spravce')).toBe(true)
    expect(canSeeMoney(access, 'prodejna')).toBe(false)
    expect(canSeeMoney(null, 'spravce')).toBe(false)
    expect(isMoneyAdmin(access, 'ppc')).toBe(false)
    expect(isMoneyAdmin(access, 'SPRAVCE')).toBe(true)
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
