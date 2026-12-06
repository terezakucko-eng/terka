import { describe, expect, it } from 'vitest'
import { colLetter, money, norm, parseNumber, sheetRef, splitList } from '../src/lib/parse'

describe('numbers as the sheet shows them', () => {
  it('reads Czech formats', () => {
    expect(parseNumber('118 756 Kč')).toBe(118756)
    expect(parseNumber('118 756')).toBe(118756)
    expect(parseNumber('64,4')).toBe(64.4)
    expect(parseNumber('27,3 %')).toBe(27.3)
    expect(parseNumber('−1 200')).toBe(-1200)
    expect(parseNumber('1.234,5')).toBe(1234.5)
    expect(parseNumber('1.234')).toBe(1234)
    expect(parseNumber('12.5')).toBe(12.5)
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('–')).toBeNull()
  })

  it('shows whole crowns and nothing for zero', () => {
    expect(money(118756.4)).toBe('118\u00a0756 Kč')
    expect(money(0)).toBe('')
    expect(money(null)).toBe('')
  })
})

describe('cells, lists and ranges', () => {
  it('names columns and quotes tab names', () => {
    expect([0, 25, 26, 51, 52].map(colLetter)).toEqual(['A', 'Z', 'AA', 'AZ', 'BA'])
    expect(sheetRef("Akce s náklady")).toBe("'Akce s náklady'")
    expect(sheetRef("O'Neil")).toBe("'O''Neil'")
  })

  it('splits lists and compares headers loosely', () => {
    expect(splitList('RS CZ, RS SK;KS CZ')).toEqual(['RS CZ', 'RS SK', 'KS CZ'])
    expect(splitList(null)).toEqual([])
    expect(norm('  Datum   OD ')).toBe('datum od')
  })
})
