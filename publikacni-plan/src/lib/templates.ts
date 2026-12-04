/** Presets of the publication form ("šablony"): applying them, deriving them, remembering the last one. */
import { addDays, diffDays, type ISODate } from './dates'
import { domainSummary, storeSummary } from './format'
import { type Lists, type Template, uniq } from './model'

/** The part of a publication a preset fills in. */
export interface Fillable {
  dateFrom: ISODate
  dateTo: ISODate
  channels: string[]
  domains: string[]
  stores: string[]
  description: string
}

const endDate = (from: ISODate, days: number): ISODate => (from ? addDays(from, Math.max(1, days) - 1) : from)

/**
 * 'fill' only touches what is still empty, so a form opened from a plan item keeps its dates and domains.
 * 'replace' is the user picking a preset by hand: channels, domains, stores and length follow it.
 * A description the user wrote is never overwritten, only the outline of the preset used before.
 */
export function applyTemplate<T extends Fillable>(d: T, t: Template, mode: 'fill' | 'replace', previous?: Template): T {
  if (mode === 'fill') {
    return {
      ...d,
      channels: d.channels.length ? d.channels : t.channels,
      domains: d.domains.length ? d.domains : t.domains,
      stores: d.stores.length ? d.stores : t.stores,
      dateTo: d.dateTo === d.dateFrom ? endDate(d.dateFrom, t.days) : d.dateTo,
      description: d.description || t.description,
    }
  }
  const untouched = !d.description.trim() || d.description === previous?.description
  return {
    ...d,
    channels: t.channels,
    domains: t.domains,
    stores: t.stores,
    dateTo: endDate(d.dateFrom, t.days),
    description: untouched ? t.description : d.description,
  }
}

/** Back to an empty form after a preset was switched off. */
export function clearTemplate<T extends Fillable>(d: T, previous?: Template): T {
  return { ...d, channels: [], domains: [], stores: [], dateTo: d.dateFrom, description: d.description === previous?.description ? '' : d.description }
}

export const newTemplateId = (): string => `s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

/** A preset made from what is filled in the form right now; the description stays with the publication. */
export function templateFromDraft(d: Fillable, name: string, team: string, id: string = newTemplateId()): Template {
  const days = d.dateFrom && d.dateTo ? Math.max(1, diffDays(d.dateFrom, d.dateTo) + 1) : 1
  return { id, name: name.trim(), team: team.trim(), channels: d.channels, domains: d.domains, stores: d.stores, days, description: '' }
}

/** Presets by team, teams in the order they first appear. */
export function groupByTeam(templates: Template[]): [string, Template[]][] {
  return uniq(templates.map((t) => t.team)).map((team) => [team, templates.filter((t) => t.team === team)])
}

export const daysLabel = (n: number): string => `${n} ${n === 1 ? 'den' : n >= 2 && n <= 4 ? 'dny' : 'dní'}`

/** 'Newsletter · Růžový Slon CZ · 1 den' */
export function templateSummary(t: Template, lists: Pick<Lists, 'domains' | 'stores'>): string {
  return [t.channels.join(', '), domainSummary(t.domains, lists.domains), storeSummary(t.stores, lists.stores), daysLabel(t.days)].filter(Boolean).join(' · ')
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** Whatever is stored comes back as well-formed presets; entries without a name are dropped. */
export function normalizeTemplates(raw: unknown): Template[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((r: Partial<Template> | null) => {
    if (!r || typeof r.name !== 'string' || !r.name.trim()) return []
    const days = Number(r.days)
    return [{
      id: typeof r.id === 'string' && r.id ? r.id : newTemplateId(),
      name: r.name.trim(),
      team: typeof r.team === 'string' ? r.team.trim() : '',
      channels: strings(r.channels),
      domains: strings(r.domains),
      stores: strings(r.stores),
      days: Number.isFinite(days) && days >= 1 ? Math.min(366, Math.round(days)) : 1,
      description: typeof r.description === 'string' ? r.description : '',
    }]
  })
}

const KEY = 'publikacni-plan-sablona'

/** The preset this person used last, remembered per browser. */
export function rememberedTemplateId(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function rememberTemplate(id: string | null) {
  try {
    if (id) localStorage.setItem(KEY, id)
    else localStorage.removeItem(KEY)
  } catch {
    // storage blocked: the choice lasts for this form only
  }
}
