import { CAMPAIGN_GROUP, type Costs, groupChannels, groupOf, hasCosts, type Lists, MAX_NAME, type PublikaceInput, uniq } from './model'
import { norm } from './parse'
import { type Akce, type PlanData, type Problem, type SheetPublikace, TABS } from './sheetPlan'

/**
 * The one-time move of the plan from the Google spreadsheet into the app. The app has publications only: every row
 * of the Akce tab becomes a publication whose channel is its type (Hlavní kampaň, Vendor, Významný den…), with its
 * gift or benefit and its notes in the description and its costs kept apart for the people on the money list.
 * Rows keep the IDs the sheet has, so links to them and a repeated move hit the same records.
 */

/** One publication to write: its document id, what the form would save, and its costs (only Akce rows have some). */
export interface ImportItem {
  id: string
  data: PublikaceInput
  costs: Costs | null
  tab: typeof TABS.publikace | typeof TABS.akce
}

export interface SheetImport {
  items: ImportItem[]
  lists: Lists
  problems: Problem[]
}

/** The type an Akce row has when its Typ cell is empty; such a row gets no channel. */
const NO_TYPE = 'Bez typu'

/** Firestore refuses ids with a slash, `.`, `..` and `__…__`; the sheet's IDs never have them, a typed one might. */
export function docId(raw: string): string {
  const id = raw.trim().replace(/\//g, '-')
  return !id || id === '.' || id === '..' || /^__.*__$/.test(id) ? '' : id.slice(0, 200)
}

/** A longer name would make the whole batch fail on the rules. */
const fitName = (name: string) => name.slice(0, MAX_NAME)

const akceDescription = (a: Akce): string =>
  [a.benefit && `Dárek / benefit: ${a.benefit}`, a.info].filter(Boolean).join('\n\n')

function fromAkce(a: Akce): Omit<ImportItem, 'id'> {
  return {
    tab: TABS.akce,
    data: {
      name: fitName(a.name),
      dateFrom: a.dateFrom,
      dateTo: a.dateTo,
      channels: a.type && a.type !== NO_TYPE ? [a.type] : [],
      domains: a.domains,
      stores: a.stores,
      description: akceDescription(a),
      links: a.links,
      ready: false,
    },
    costs: a.costs && hasCosts(a.costs) ? a.costs : null,
  }
}

function fromPublikace(p: SheetPublikace): Omit<ImportItem, 'id'> {
  return {
    tab: TABS.publikace,
    data: {
      name: fitName(p.name),
      dateFrom: p.dateFrom,
      dateTo: p.dateTo,
      channels: p.channels,
      domains: p.domains,
      stores: p.stores,
      description: p.description,
      links: p.links,
      ready: p.ready,
    },
    costs: null,
  }
}

/**
 * Channels of the app: the sheet's channels, then the types of the yearly plan that are not channels yet. A type
 * keeps the group the sheet gives it as a channel; otherwise it goes to Kampaně.
 */
function listsOf(plan: PlanData): Lists {
  const known = new Set(plan.lists.channels.map(norm))
  const types = uniq(plan.lists.akceTypes.filter((t) => t !== NO_TYPE && !known.has(norm(t))))
  const channels = [...plan.lists.channels, ...types]
  const named = groupOf(plan.lists.channelGroups)
  for (const t of types) named.set(t, CAMPAIGN_GROUP)
  return { channels, channelGroups: groupChannels(channels, named), stores: plan.lists.stores, domains: plan.lists.domains }
}

export function importFromSheet(plan: PlanData): SheetImport {
  const seen = new Set<string>()
  const items: ImportItem[] = []
  const add = (raw: string, item: Omit<ImportItem, 'id'>) => {
    let id = docId(raw)
    // The two tabs number their rows on their own; an ID both have, or none at all, gets one of its own.
    if (!id || seen.has(id)) {
      const base = `${item.tab === TABS.akce ? 'A' : 'P'}-${id || 'bez-id'}`
      id = base
      for (let i = 2; seen.has(id); i++) id = `${base}-${i}`
    }
    seen.add(id)
    items.push({ id, ...item })
  }
  for (const a of plan.akce) add(a.id, fromAkce(a))
  for (const p of plan.publikace) add(p.id, fromPublikace(p))
  items.sort((a, b) => a.data.dateFrom.localeCompare(b.data.dateFrom) || a.data.name.localeCompare(b.data.name, 'cs'))
  return { items, lists: listsOf(plan), problems: plan.problems }
}
