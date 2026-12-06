import { describe, expect, it } from 'vitest'
import { brandLines, costLines, linkLines } from '../src/lib/itemDetail'
import { emptyLinks } from '../src/lib/model'

const ALL = ['Růžový Slon CZ', 'Růžový Slon SK', 'Růžový Slon HU', 'Kondomshop CZ', 'Kondomshop SK', 'Flagranti CZ']

describe('the overview of a publication', () => {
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

  it('shows costs as Brand, Performance and together, with the indirect part and what they are for', () => {
    expect(costLines({ brand: 20000, performance: 5000, indirect: 3000, note: ' PPC ' })).toEqual({
      total: 25000,
      parts: [['Brand', '20\u00a0000 Kč'], ['Performance', '5\u00a0000 Kč'], ['Celkem', '25\u00a0000 Kč']],
      detail: 'Z toho vedlejší 3\u00a0000 Kč. Za co: PPC',
    })
    expect(costLines(undefined)).toEqual({ total: 0, parts: [['Brand', '–'], ['Performance', '–'], ['Celkem', '–']], detail: '' })
  })
})
