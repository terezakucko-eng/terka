import { describe, expect, it } from 'vitest'
import { parse, serialize } from '../src/lib/urlState'

describe('dashboard period in the address', () => {
  it('keeps the picked days', () => {
    const s = parse('?v=dashboard&obdobi=dny&od=2026-11-10&do=2026-11-20&trh=eshopy')
    expect(s.dash).toMatchObject({ span: 'range', from: '2026-11-10', to: '2026-11-20', scope: 'eshopy' })
    expect(parse(serialize(s)).dash).toEqual(s.dash)
  })

  it('drops what is not a date and stays quiet about the default', () => {
    expect(parse('?v=dashboard&obdobi=dny&od=včera&do=2026-13').dash).toMatchObject({ span: 'range', from: '', to: '' })
    expect(parse('?v=dashboard&obdobi=rok&dm=2026-11').dash).toMatchObject({ span: 'ytd', month: '2026-11' })
    expect(serialize(parse('?v=dashboard'))).not.toMatch(/obdobi|od=|do=/)
  })
})
