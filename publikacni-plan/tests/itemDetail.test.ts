import { describe, expect, it } from 'vitest'
import { brandLines, linkedTo, linkLines } from '../src/lib/itemDetail'
import { emptyLinks, type Publikace } from '../src/lib/model'

const ALL = ['Růžový Slon CZ', 'Růžový Slon SK', 'Růžový Slon HU', 'Kondomshop CZ', 'Kondomshop SK', 'Flagranti CZ']

describe('the overview of a campaign or a publication', () => {
  it('lists the domains one line per brand and says when a brand has all its countries', () => {
    expect(brandLines(['Kondomshop CZ', 'Růžový Slon SK', 'Růžový Slon CZ', 'Kondomshop SK'], ALL)).toEqual([
      { brand: 'Kondomshop', countries: 'všechny země' },
      { brand: 'Růžový Slon', countries: 'SK, CZ' },
    ])
    // A brand with a single country is just that country.
    expect(brandLines(['Flagranti CZ'], ALL)).toEqual([{ brand: 'Flagranti', countries: 'CZ' }])
    expect(brandLines([], ALL)).toEqual([])
  })

  it('makes only web addresses clickable, in the order of the form, and shows where they lead', () => {
    const links = { ...emptyLinks(), graphics: 'https://drive.example.com/folder/1', basecamp: '  https://www.example.com/projects/2 ', sms: 'viz tabulka u Petra' }
    expect(linkLines(links)).toEqual([
      { key: 'basecamp', label: 'Basecamp', url: 'https://www.example.com/projects/2', text: 'example.com' },
      { key: 'graphics', label: 'Grafika (Google disk)', url: 'https://drive.example.com/folder/1', text: 'drive.example.com' },
      { key: 'sms', label: 'Nastavení SMS', url: null, text: 'viz tabulka u Petra' },
    ])
    expect(linkLines({ ...emptyLinks(), products: 'javascript:alert(1)' })[0].url).toBeNull()
    expect(linkLines(emptyLinks())).toEqual([])
  })

  it('lists the publications of a campaign by date', () => {
    const pub = (id: string, dateFrom: string, akceId: string | null): Publikace => ({
      id, name: id, dateFrom, dateTo: dateFrom, channels: [], domains: [], stores: [], akceId, description: '', links: emptyLinks(), ready: false,
    })
    const list = [pub('banner', '2026-12-10', 'a1'), pub('newsletter', '2026-12-03', 'a1'), pub('jina', '2026-12-01', 'a2'), pub('bez akce', '2026-12-02', null)]
    expect(linkedTo('a1', list).map((p) => p.id)).toEqual(['newsletter', 'banner'])
  })
})
