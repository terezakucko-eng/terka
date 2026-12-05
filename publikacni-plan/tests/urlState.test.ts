import { describe, expect, it } from 'vitest'
import { DEFAULT_LAYERS } from '../src/lib/layers'
import { parse, serialize } from '../src/lib/urlState'

describe('calendar layers in the address', () => {
  it('stays quiet about the default: the plan and significant days', () => {
    expect(parse('').layers).toEqual(DEFAULT_LAYERS)
    expect(DEFAULT_LAYERS).toEqual({ plan: true, dny: true, svatky: false, marketing: false, konkurence: false })
    expect(serialize(parse('?m=2026-12'))).toBe('?m=2026-12')
    expect(serialize(parse('?v=rok&m=2026-12&vrstvy=plan,dny'))).not.toMatch(/vrstvy/)
  })

  it('keeps the picked layers, so a link shows the same view', () => {
    const s = parse('?v=rok&m=2027-02&vrstvy=plan,svatky,konkurence')
    expect(s.layers).toEqual({ plan: true, dny: false, svatky: true, marketing: false, konkurence: true })
    expect(serialize(s)).toContain('vrstvy=plan%2Csvatky%2Ckonkurence')
    expect(parse(serialize(s)).layers).toEqual(s.layers)
    // Only the calendar and the timeline have layers; other views keep their address short.
    expect(serialize({ ...s, view: 'seznam' })).not.toMatch(/vrstvy/)
  })

  it('can switch everything off', () => {
    const s = parse('?vrstvy=nic')
    expect(Object.values(s.layers)).toEqual([false, false, false, false, false])
    expect(parse(serialize(s)).layers).toEqual(s.layers)
  })

  it('ignores what is not a layer', () => {
    expect(parse('?vrstvy=marketing,neco').layers).toEqual({ plan: false, dny: false, svatky: false, marketing: true, konkurence: false })
    expect(parse('?vrstvy=neco').layers).toEqual(DEFAULT_LAYERS)
    expect(parse('?vrstvy=').layers).toEqual(DEFAULT_LAYERS)
  })
})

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

describe('report in the address', () => {
  it('keeps the month and the markets, and only those', () => {
    const s = parse('?v=report&dm=2026-11&trh=R%C5%AF%C5%BEov%C3%BD%20Slon%20CZ')
    expect(s.view).toBe('report')
    expect(s.dash).toMatchObject({ month: '2026-11', scope: 'Růžový Slon CZ' })
    expect(parse(serialize(s)).dash).toEqual(s.dash)
    // what only the dashboard uses stays out of the report's address
    const fromDashboard = serialize({ ...parse('?v=dashboard&obdobi=rok&dm=2026-10&trh=eshopy&metrika=pno'), view: 'report' })
    expect(fromDashboard).toMatch(/dm=2026-10/)
    expect(fromDashboard).toMatch(/trh=eshopy/)
    expect(fromDashboard).not.toMatch(/obdobi|metrika/)
  })

  it('stays quiet about the default month', () => {
    expect(serialize(parse('?v=report'))).not.toMatch(/dm=|trh=/)
  })
})

describe('pages in the address', () => {
  it('opens the competition as a page of its own', () => {
    expect(parse('?v=konkurence&m=2026-12').view).toBe('konkurence')
    expect(serialize(parse('?v=konkurence&m=2026-12'))).toBe('?v=konkurence&m=2026-12')
  })

  it('falls back to the calendar for a page it does not know', () => {
    expect(parse('?v=neco').view).toBe('kalendar')
  })
})
