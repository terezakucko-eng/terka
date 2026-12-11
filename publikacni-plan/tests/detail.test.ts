import { describe, expect, it } from 'vitest'
import { hostOf, lengthText, linkParts, webUrl, whenText } from '../src/lib/detail'

describe('links in the summary of an item', () => {
  it('makes only web addresses clickable', () => {
    expect(webUrl(' https://example.com/a?b=1 ')).toBe('https://example.com/a?b=1')
    expect(webUrl('http://example.com')).toBe('http://example.com')
    expect(webUrl('javascript:alert(1)')).toBeNull()
    expect(webUrl('example.com')).toBeNull()
    expect(webUrl('https://example.com a')).toBeNull()
    expect(webUrl('')).toBeNull()
  })

  it('says where a link leads', () => {
    expect(hostOf('https://www.example.com/x')).toBe('example.com')
    expect(hostOf('https://3.example.com/x')).toBe('3.example.com')
    expect(hostOf('nothing')).toBe('')
  })

  it('finds the addresses inside a description and leaves the punctuation after them alone', () => {
    expect(linkParts('Zadání: https://example.com/a, grafika (https://example.com/b). Hotovo')).toEqual([
      { text: 'Zadání: ' }, { text: 'https://example.com/a', href: 'https://example.com/a' }, { text: ', grafika (' },
      { text: 'https://example.com/b', href: 'https://example.com/b' }, { text: '). Hotovo' },
    ])
    expect(linkParts('bez odkazu')).toEqual([{ text: 'bez odkazu' }])
    expect(linkParts('')).toEqual([])
    expect(linkParts('https://example.com')).toEqual([{ text: 'https://example.com', href: 'https://example.com' }])
  })
})

describe('when an item is, in words', () => {
  it('gives the length', () => {
    expect(lengthText('2026-12-01', '2026-12-01')).toBe('1 den')
    expect(lengthText('2026-12-01', '2026-12-03')).toBe('3 dny')
    expect(lengthText('2026-12-01', '2026-12-15')).toBe('15 dní')
  })

  it('says how far it is from today', () => {
    const today = '2026-12-05'
    expect(whenText('2026-12-06', '2026-12-08', today)).toBe('začíná zítra')
    expect(whenText('2026-12-08', '2026-12-08', today)).toBe('začíná za 3 dny')
    expect(whenText('2026-12-24', '2026-12-26', today)).toBe('začíná za 19 dní')
    expect(whenText('2026-12-05', '2026-12-05', today)).toBe('je dnes')
    expect(whenText('2026-12-01', '2026-12-05', today)).toBe('dnes končí')
    expect(whenText('2026-12-01', '2026-12-06', today)).toBe('běží, končí zítra')
    expect(whenText('2026-12-01', '2026-12-08', today)).toBe('běží, zbývají 3 dny')
    expect(whenText('2026-12-01', '2026-12-15', today)).toBe('běží, zbývá 10 dní')
    expect(whenText('2026-12-01', '2026-12-04', today)).toBe('skončila včera')
    expect(whenText('2026-11-16', '2026-11-30', today)).toBe('skončila před 5 dny')
  })
})
