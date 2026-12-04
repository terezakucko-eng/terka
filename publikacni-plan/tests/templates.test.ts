import { describe, expect, it } from 'vitest'
import { DEFAULT_LISTS, DEFAULT_TEMPLATES, type Template } from '../src/lib/model'
import { applyTemplate, clearTemplate, daysLabel, groupByTeam, normalizeTemplates, rememberedTemplateId, rememberTemplate, templateFromDraft, templateSummary } from '../src/lib/templates'

const blank = { dateFrom: '2027-02-01', dateTo: '2027-02-01', channels: [] as string[], domains: [] as string[], stores: [] as string[], description: '' }
const banner: Template = { id: 'b', name: 'HP banner', team: 'Web', channels: ['HP Banner'], domains: ['Růžový Slon CZ', 'Růžový Slon SK'], stores: [], days: 7, description: 'Claim:' }
const nl: Template = { id: 'n', name: 'Newsletter CZ', team: 'CRM', channels: ['Newsletter'], domains: ['Růžový Slon CZ'], stores: [], days: 1, description: 'Předmět:' }

describe('applyTemplate', () => {
  it('fills an empty form, the length counted from the start date', () => {
    expect(applyTemplate(blank, banner, 'fill')).toEqual({ ...blank, dateTo: '2027-02-07', channels: ['HP Banner'], domains: banner.domains, description: 'Claim:' })
  })

  it('keeps what a plan item already set when filling', () => {
    const fromAkce = { ...blank, dateTo: '2027-02-14', domains: ['Kondomshop CZ'], stores: ['Havířov'] }
    expect(applyTemplate(fromAkce, banner, 'fill')).toEqual({ ...fromAkce, channels: ['HP Banner'], description: 'Claim:' })
  })

  it('replaces channels, domains and length when a preset is picked by hand', () => {
    const filled = applyTemplate(blank, banner, 'fill')
    expect(applyTemplate(filled, nl, 'replace', banner)).toEqual({ ...blank, channels: ['Newsletter'], domains: ['Růžový Slon CZ'], description: 'Předmět:' })
  })

  it('never overwrites a description the user wrote', () => {
    const written = { ...applyTemplate(blank, banner, 'fill'), description: 'Valentýn pro páry' }
    expect(applyTemplate(written, nl, 'replace', banner).description).toBe('Valentýn pro páry')
    expect(clearTemplate(written, banner).description).toBe('Valentýn pro páry')
  })

  it('clears back to an empty one-day form', () => {
    expect(clearTemplate(applyTemplate(blank, banner, 'fill'), banner)).toEqual(blank)
  })
})

describe('templates', () => {
  it('derives a preset from a filled form', () => {
    const d = { ...blank, dateTo: '2027-02-03', channels: ['SMS'], domains: ['Růžový Slon SK'], stores: ['Havířov'], description: 'jen k této publikaci' }
    expect(templateFromDraft(d, ' SMS SK ', ' CRM ', 'x')).toEqual({ id: 'x', name: 'SMS SK', team: 'CRM', channels: ['SMS'], domains: ['Růžový Slon SK'], stores: ['Havířov'], days: 3, description: '' })
  })

  it('groups by team in order of first appearance', () => {
    expect(groupByTeam([nl, banner, { ...nl, id: 'n2', name: 'SMS' }]).map(([team, ts]) => [team, ts.map((t) => t.id)])).toEqual([['CRM', ['n', 'n2']], ['Web', ['b']]])
  })

  it('summarizes a preset for a list row', () => {
    expect(templateSummary(banner, DEFAULT_LISTS)).toBe('HP Banner · Růžový Slon CZ SK · 7 dní')
    expect([1, 2, 5].map(daysLabel)).toEqual(['1 den', '2 dny', '5 dní'])
  })

  it('repairs stored presets and drops nameless ones', () => {
    const raw = [{ name: ' NL ', channels: ['Newsletter', 5], days: '3' }, { name: '' }, null, { id: 'k', name: 'K', team: 'CRM', channels: [], domains: [], stores: [], days: 0, description: 'x' }]
    const out = normalizeTemplates(raw)
    expect(out.map((t) => [t.name, t.team, t.channels, t.days, t.description])).toEqual([['NL', '', ['Newsletter'], 3, ''], ['K', 'CRM', [], 1, 'x']])
    expect(out[0].id).toBeTruthy()
    expect(normalizeTemplates(undefined)).toEqual([])
  })

  it('offers default presets made only of known channels and domains', () => {
    for (const t of DEFAULT_TEMPLATES) {
      expect(t.channels.filter((c) => !DEFAULT_LISTS.channels.includes(c)), t.name).toEqual([])
      expect(t.domains.filter((d) => !DEFAULT_LISTS.domains.includes(d)), t.name).toEqual([])
      expect(t.channels.length, t.name).toBeGreaterThan(0)
    }
    expect(new Set(DEFAULT_TEMPLATES.map((t) => t.id)).size).toBe(DEFAULT_TEMPLATES.length)
  })

  it('default presets follow how the team sends: CZ + SK together, abroad separately, one IG profile', () => {
    const countries = (id: string) => DEFAULT_TEMPLATES.find((t) => t.id === id)?.domains.map((d) => d.replace('Růžový Slon ', '')).join(' ')
    for (const channel of ['newsletter', 'sms']) {
      expect(countries(`${channel}-cz-sk`)).toBe('CZ SK')
      expect(countries(`${channel}-zahranici`)).toBe('HU RO SI HR BG')
    }
    for (const t of DEFAULT_TEMPLATES.filter((x) => x.team === 'Sociální sítě')) expect(countries(t.id), t.name).toBe('CZ SK')
  })

  it('works without browser storage', () => {
    rememberTemplate('n')
    expect([null, 'n']).toContain(rememberedTemplateId())
  })
})
