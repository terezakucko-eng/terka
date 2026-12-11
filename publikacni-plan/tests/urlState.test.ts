import { describe, expect, it } from 'vitest'
import { DEFAULT_LAYERS } from '../src/lib/layers'
import { parse, serialize } from '../src/lib/urlState'

describe('calendar layers in the address', () => {
  it('stays quiet about the default: the plan and significant days', () => {
    expect(parse('').layers).toEqual(DEFAULT_LAYERS)
    expect(DEFAULT_LAYERS).toEqual({ plan: true, dny: true, svatky: false })
    expect(serialize(parse('?m=2026-12'))).toBe('?m=2026-12')
    expect(serialize(parse('?v=rok&m=2026-12&vrstvy=plan,dny'))).not.toMatch(/vrstvy/)
  })

  it('keeps the picked layers, so a link shows the same view', () => {
    const s = parse('?v=rok&m=2027-02&vrstvy=plan,svatky')
    expect(s.layers).toEqual({ plan: true, dny: false, svatky: true })
    expect(serialize(s)).toContain('vrstvy=plan%2Csvatky')
    expect(parse(serialize(s)).layers).toEqual(s.layers)
  })

  it('can switch everything off', () => {
    const s = parse('?vrstvy=nic')
    expect(Object.values(s.layers)).toEqual([false, false, false])
    expect(parse(serialize(s)).layers).toEqual(s.layers)
  })

  it('ignores what is not a layer', () => {
    expect(parse('?vrstvy=svatky,neco').layers).toEqual({ plan: false, dny: false, svatky: true })
    expect(parse('?vrstvy=neco').layers).toEqual(DEFAULT_LAYERS)
    // The marketing plan and the competition were layers until 6. 12. 2026; an old link shows the rest of what it asked for.
    expect(parse('?vrstvy=plan,marketing,konkurence').layers).toEqual({ plan: true, dny: false, svatky: false })
    expect(parse('?vrstvy=marketing').layers).toEqual(DEFAULT_LAYERS)
    expect(parse('?vrstvy=').layers).toEqual(DEFAULT_LAYERS)
  })
})

describe('pages that left the plan', () => {
  it('opens the calendar for an old link to the dashboard, the report, the marketing plan or the list', () => {
    for (const v of ['dashboard', 'report', 'marketing', 'seznam']) expect(parse(`?v=${v}&m=2026-12`).view).toBe('kalendar')
    expect(parse('?v=rok').view).toBe('rok')
    expect(parse('?v=nastaveni').view).toBe('nastaveni')
  })

  it('opens Avengers and Konkurence again, old links too', () => {
    for (const v of ['avengers', 'konkurence']) {
      expect(parse(`?v=${v}`).view).toBe(v)
      expect(serialize(parse(`?v=${v}&m=2026-12`))).toBe(`?v=${v}&m=2026-12`)
    }
  })

  it('ignores what links from the time of the yearly plan chose: its mode and its colors by plan item', () => {
    const s = parse('?v=rok&zobrazit=publikace&barvy=akce&open=a:A-UK1')
    expect(s.colors).toBe('kanal')
    expect(s.open).toBe('a:A-UK1')
    expect(serialize(s)).not.toContain('zobrazit')
  })
})
