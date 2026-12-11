import { type ISODate } from './dates'

export interface Links {
  basecamp: string
  products: string
  birthSheet: string
  graphics: string
  sms: string
}

export const LINK_LABELS: Record<keyof Links, string> = {
  basecamp: 'Basecamp',
  products: 'Soupis produktů',
  birthSheet: 'Rodný list kampaně',
  graphics: 'Grafika (Google disk)',
  sms: 'Nastavení SMS',
}

export const emptyLinks = (): Links => ({ basecamp: '', products: '', birthSheet: '', graphics: '', sms: '' })

/** Only web addresses are offered as clickable links; the old app left stray text in some link fields. */
export const isWebLink = (value: string): boolean => /^https?:\/\/\S+$/i.test(value.trim())

export interface Person {
  uid: string
  name: string
  email: string
}

/** One item of the plan: a newsletter, an IG post, an HP banner, a campaign, a significant day… */
export interface Publikace {
  id: string
  name: string
  dateFrom: ISODate
  dateTo: ISODate
  channels: string[]
  domains: string[]
  /** Brick-and-mortar stores the publication is for (posters, in-store promo, events); empty = not store-specific. */
  stores: string[]
  description: string
  links: Links
  /** Everything is prepared; before the start date the status reads "Ke spuštění". */
  ready: boolean
  /** Costs in CZK without VAT; only for the people on the finance list (kept apart, in plan_costs). */
  costs?: Costs
  /** Results on a tracked channel (TV, rádio…): plan and actual of the metrics and who sends the documents. */
  tracking?: Tracking
  createdAt?: number
  createdBy?: Person
  updatedAt?: number
  updatedBy?: Person
}

/** What the form saves; who and when is added by the store. No tracking (null) removes what was saved. */
export type PublikaceInput = Pick<Publikace, 'name' | 'dateFrom' | 'dateTo' | 'channels' | 'domains' | 'stores' | 'description' | 'links' | 'ready'> & {
  tracking?: Tracking | null
}

/** One tracked metric as typed, units included: plan from the offer, actual from the supplier's documents. */
export interface Metric {
  name: string
  plan: string
  actual: string
}

export interface Tracking {
  /** Who sends the documents: the TV station, the radio, the agency… */
  supplier: string
  metrics: Metric[]
  /** Everything the supplier sends has come, even if a number is missing in it: nothing more to ask for. */
  documentsIn: boolean
}

export const NO_TRACKING: Tracking = { supplier: '', metrics: [], documentsIn: false }

/** What a channel tracks and which documents to ask the supplier for once a publication ends (Nastavení). */
export interface ChannelTracking {
  channel: string
  metrics: string[]
  documents: string
}

/** Paid media as the post-buy of a media agency evaluates them; money metrics (CPP, CPT) stay with the costs. */
export const DEFAULT_TRACKING: ChannelTracking[] = [
  {
    channel: 'TV',
    metrics: ['Zásah 1+ (%)', 'TRP', 'Průměrná frekvence', 'Afinita (%)', 'Počet spotů'],
    documents: 'Post-buy vyhodnocení: dodané TRP, zásah a frekvence proti plánu, nejlépe po týdnech.',
  },
  {
    channel: 'Rádio',
    metrics: ['Zásah 1+ (%)', 'GRP', 'Průměrná frekvence', 'Počet spotů'],
    documents: 'Potvrzení o odvysílání (počet a časy spotů) a vyhodnocení GRP, zásahu a frekvence.',
  },
  {
    channel: 'Billboardy',
    metrics: ['Počet ploch', 'Kontakty (OTS)'],
    documents: 'Fotodokumentace vylepení všech ploch v termínu a počet kontaktů ploch; u digitálních ploch report odehrání.',
  },
  {
    channel: 'Kino',
    metrics: ['Počet projekcí', 'Návštěvnost'],
    documents: 'Potvrzení o odehrání spotů a návštěvnost sálů, kde spot běžel.',
  },
]

/** A publication on this channel is a significant day: it shows in the calendar's day header, not as a bar. */
export const isSignificantDay = (p: Pick<Publikace, 'channels'>): boolean => p.channels.includes(SIGNIFICANT_DAY)

/** Costs of a plan item: Brand and Performance are the two parts, `indirect` says how much of both is indirect. */
export interface Costs {
  brand: number
  performance: number
  indirect: number
  /** What the money is for. */
  note: string
}

export const NO_COSTS: Costs = { brand: 0, performance: 0, indirect: 0, note: '' }

export const costTotal = (c: Costs | undefined): number => (c ? c.brand + c.performance : 0)

export const hasCosts = (c: Costs | undefined): boolean => !!c && (costTotal(c) > 0 || c.indirect > 0 || c.note.trim() !== '')

/** Channels marked at once in the filter: a medium and its channels, in the order of the channel list. */
export interface ChannelGroup {
  name: string
  channels: string[]
}

export interface Lists {
  domains: string[]
  stores: string[]
  channels: string[]
  /** Every channel of `channels` in exactly one group. */
  channelGroups: ChannelGroup[]
}

export const SIGNIFICANT_DAY = 'Významný den'

/** The longest name the Firestore rules take (`validItem` in firestore.rules). */
export const MAX_NAME = 300

/** Group of the campaign channels (the former yearly plan): their publications are ribbons above the rest of the calendar. */
export const CAMPAIGN_GROUP = 'Kampaně'

/** Channels whose publications are campaigns: the Kampaně group without significant days. */
export const campaignChannels = (lists: Lists): Set<string> =>
  new Set((lists.channelGroups.find((g) => g.name === CAMPAIGN_GROUP)?.channels ?? []).filter((c) => c !== SIGNIFICANT_DAY))

export const isCampaign = (p: Pick<Publikace, 'channels'>, campaigns: Set<string>): boolean =>
  !isSignificantDay(p) && p.channels.some((c) => campaigns.has(c))

/** Who may see money (costs): e-mails in lower case. Admins also change the list. */
export interface FinanceAccess {
  admins: string[]
  viewers: string[]
}

export const NO_ACCESS: FinanceAccess = { admins: [], viewers: [] }

const emails = (v: unknown): string[] => (Array.isArray(v) ? uniq(v.filter((e): e is string => typeof e === 'string').map((e) => e.trim().toLowerCase()).filter(Boolean)) : [])

export const normalizeAccess = (raw: unknown): FinanceAccess => {
  const r = (raw ?? {}) as Record<string, unknown>
  return { admins: emails(r.admins), viewers: emails(r.viewers) }
}

export const canSeeMoney = (a: FinanceAccess | null, email: string): boolean => !!a && [...a.admins, ...a.viewers].includes(email.toLowerCase())
export const isMoneyAdmin = (a: FinanceAccess | null, email: string): boolean => !!a && a.admins.includes(email.toLowerCase())

/** Where a channel goes when neither the saved lists nor the defaults give it a group. */
export const OTHER_CHANNELS = 'Ostatní'

/** Groups of the channels the plan has used so far; the groups saved in Nastavení override them. */
export const DEFAULT_CHANNEL_GROUPS: Record<string, string[]> = {
  'Newsletter a SMS': ['Newsletter', 'SMS'],
  Instagram: ['IG - post', 'IG - reels', 'IG - stories', 'IG - Influenceři', 'IG - placený post', 'IG - prodejna', 'IG - smyslný dotek', 'IG - kouzlo intimity'],
  'Web a e-shop': ['HP Banner', 'Doprava zdarma', 'WEB - A/B testy a změny', 'Magazín - články'],
  'Výkon a partneři': ['Affiliate', 'Referer', 'PPC display', 'Heureka Display', 'Firmy.cz Display', 'Google firmy'],
  Offline: ['Prodejny', 'Eventy', 'Podcasty', 'Rádio', 'TV', 'Kino', 'Billboardy'],
  [CAMPAIGN_GROUP]: ['Hlavní kampaň', 'Sekundární kampaň', 'Vendor', 'Kupon do objednávek', SIGNIFICANT_DAY],
}

const key = (s: string): string => s.replace(/\s+/g, ' ').trim().toLocaleLowerCase('cs')

const DEFAULT_GROUP_OF = new Map(Object.entries(DEFAULT_CHANNEL_GROUPS).flatMap(([group, channels]) => channels.map((c) => [key(c), group] as const)))

/**
 * Puts each channel into its group: the one given (`named`, by channel), else its default group, else Ostatní.
 * Groups come in the order their first channel has in the list, Ostatní last; channels keep the list's order.
 */
export function groupChannels(channels: string[], named: Map<string, string> = new Map()): ChannelGroup[] {
  const given = new Map([...named].map(([c, g]) => [key(c), g.trim()]))
  const groups = new Map<string, string[]>()
  for (const c of channels) {
    const name = given.get(key(c)) || DEFAULT_GROUP_OF.get(key(c)) || OTHER_CHANNELS
    const known = [...groups.keys()].find((g) => key(g) === key(name)) ?? name
    groups.set(known, [...(groups.get(known) ?? []), c])
  }
  const all = [...groups].map(([name, cs]) => ({ name, channels: cs }))
  return [...all.filter((g) => g.name !== OTHER_CHANNELS), ...all.filter((g) => g.name === OTHER_CHANNELS)]
}

/** The group of each channel, as the saved lists or the defaults set it. */
export const groupOf = (groups: ChannelGroup[]): Map<string, string> => new Map(groups.flatMap((g) => g.channels.map((c) => [c, g.name] as const)))

const DEFAULT_CHANNELS = [
  'Newsletter', 'HP Banner', 'SMS', 'Doprava zdarma',
  'IG - post', 'IG - reels', 'IG - stories', 'IG - Influenceři', 'IG - prodejna', 'IG - smyslný dotek', 'IG - kouzlo intimity',
  'Magazín - články', 'Affiliate', 'Referer', 'PPC display', 'Heureka Display', 'Firmy.cz Display', 'Google firmy',
  'WEB - A/B testy a změny', 'Prodejny', 'Eventy', 'Podcasty', 'Rádio', 'TV', 'Kino', 'Billboardy', 'IG - placený post',
  'Hlavní kampaň', 'Sekundární kampaň', 'Vendor', 'Kupon do objednávek', SIGNIFICANT_DAY,
]

export const DEFAULT_LISTS: Lists = {
  domains: [
    'Růžový Slon CZ', 'Růžový Slon SK', 'Růžový Slon HU', 'Růžový Slon RO', 'Růžový Slon SI', 'Růžový Slon HR', 'Růžový Slon BG',
    'Kondomshop CZ', 'Kondomshop SK',
    'Flagranti CZ', 'Flagranti SK',
  ],
  channels: DEFAULT_CHANNELS,
  channelGroups: groupChannels(DEFAULT_CHANNELS),
  // Prodejny Růžového slona podle ruzovyslon.cz/prodejny (10/2026)
  stores: [
    'Praha – Westfield Chodov', 'Praha – Quadrio', 'Praha – Štěrboholy', 'Praha – Krakov', 'Brno – Melody Mall', 'Havířov',
    'Bratislava – Danubia', 'Bratislava – Nivy',
  ],
}

/** 'Růžový Slon CZ' → { brand: 'Růžový Slon', country: 'CZ' } */
export function splitDomain(domain: string): { brand: string; country: string } {
  const i = domain.lastIndexOf(' ')
  return i < 0 ? { brand: domain, country: '' } : { brand: domain.slice(0, i), country: domain.slice(i + 1) }
}

export const uniq = <T,>(xs: Iterable<T>): T[] => [...new Set(xs)]

export const brandsOf = (domains: string[]): string[] => uniq(domains.map((d) => splitDomain(d).brand))

export const countriesOf = (domains: string[]): string[] => uniq(domains.map((d) => splitDomain(d).country).filter(Boolean))

export type Status = 'priprava' | 'kespusteni' | 'aktivni' | 'ukoncena'

/** Tone is a CSS color; status pills tint it into the surface. */
export const STATUS: Record<Status, { label: string; tone: string }> = {
  priprava: { label: 'V přípravě', tone: 'var(--warn)' },
  kespusteni: { label: 'Ke spuštění', tone: 'var(--info)' },
  aktivni: { label: 'Aktivní', tone: 'var(--ok)' },
  ukoncena: { label: 'Ukončená', tone: 'var(--faint)' },
}

/** The status follows from the dates; only "ready" is set by hand. */
export function statusOf(item: { dateFrom: ISODate; dateTo: ISODate; ready?: boolean }, today: ISODate): Status {
  if (today > item.dateTo) return 'ukoncena'
  if (today >= item.dateFrom) return 'aktivni'
  return item.ready ? 'kespusteni' : 'priprava'
}

/** Domains grouped by brand, in list order. */
export function domainsByBrand(domains: string[]): [string, string[]][] {
  const groups = new Map<string, string[]>()
  for (const d of domains) {
    const { brand } = splitDomain(d)
    groups.set(brand, [...(groups.get(brand) ?? []), d])
  }
  return [...groups]
}
