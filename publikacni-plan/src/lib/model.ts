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

/** Concrete output: a newsletter, an IG post, an HP banner… */
export interface Publikace {
  id: string
  name: string
  dateFrom: ISODate
  dateTo: ISODate
  channels: string[]
  domains: string[]
  /** Brick-and-mortar stores the publication is for (posters, in-store promo, events); empty = not store-specific. */
  stores: string[]
  akceId: string | null
  description: string
  links: Links
  /** Everything is prepared; before the start date the status reads "Ke spuštění". */
  ready: boolean
  /** Row of the plan's spreadsheet the publication was read from; the pencil opens it there. */
  row?: number
}

/** Item of the yearly plan: Black Friday, a vendor promo, a coupon, a significant day… */
export interface Akce {
  id: string
  name: string
  type: string
  dateFrom: ISODate
  dateTo: ISODate
  domains: string[]
  stores: string[]
  benefit: string
  info: string
  links: Links
  /** Costs of the campaign as written in the spreadsheet, in CZK without VAT. */
  costs?: Costs
  row?: number
}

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
  akceTypes: string[]
}

export const SIGNIFICANT_DAY = 'Významný den'

/** Where a channel goes when neither the sheet nor the defaults give it a group. */
export const OTHER_CHANNELS = 'Ostatní'

/** Groups of the channels the plan has used so far; the sheet's column „Skupina kanálu“ overrides them. Same media as the filter views in the sheet. */
export const DEFAULT_CHANNEL_GROUPS: Record<string, string[]> = {
  'Newsletter a SMS': ['Newsletter', 'SMS'],
  Instagram: ['IG - post', 'IG - reels', 'IG - stories', 'IG - Influenceři', 'IG - placený post', 'IG - prodejna', 'IG - smyslný dotek', 'IG - kouzlo intimity'],
  'Web a e-shop': ['HP Banner', 'Doprava zdarma', 'WEB - A/B testy a změny', 'Magazín - články'],
  'Výkon a partneři': ['Affiliate', 'Referer', 'PPC display', 'Heureka Display', 'Firmy.cz Display', 'Google firmy'],
  Offline: ['Prodejny', 'Eventy', 'Podcasty', 'Rádio', 'TV', 'Kino', 'Billboardy'],
}

const key = (s: string): string => s.replace(/\s+/g, ' ').trim().toLocaleLowerCase('cs')

const DEFAULT_GROUP_OF = new Map(Object.entries(DEFAULT_CHANNEL_GROUPS).flatMap(([group, channels]) => channels.map((c) => [key(c), group] as const)))

/**
 * Puts each channel into its group: the one the sheet names (`named`, by channel), else its default group, else Ostatní.
 * Groups come in the order their first channel has in the list, Ostatní last; channels keep the list's order.
 */
export function groupChannels(channels: string[], named: Map<string, string> = new Map()): ChannelGroup[] {
  const sheet = new Map([...named].map(([c, g]) => [key(c), g.trim()]))
  const groups = new Map<string, string[]>()
  for (const c of channels) {
    const name = sheet.get(key(c)) || DEFAULT_GROUP_OF.get(key(c)) || OTHER_CHANNELS
    const known = [...groups.keys()].find((g) => key(g) === key(name)) ?? name
    groups.set(known, [...(groups.get(known) ?? []), c])
  }
  const all = [...groups].map(([name, cs]) => ({ name, channels: cs }))
  return [...all.filter((g) => g.name !== OTHER_CHANNELS), ...all.filter((g) => g.name === OTHER_CHANNELS)]
}

/** The group of each channel, as the sheet or the defaults set it. */
export const groupOf = (groups: ChannelGroup[]): Map<string, string> => new Map(groups.flatMap((g) => g.channels.map((c) => [c, g.name] as const)))

const DEFAULT_CHANNELS = [
  'Newsletter', 'HP Banner', 'SMS', 'Doprava zdarma',
  'IG - post', 'IG - reels', 'IG - stories', 'IG - Influenceři', 'IG - prodejna', 'IG - smyslný dotek', 'IG - kouzlo intimity',
  'Magazín - články', 'Affiliate', 'Referer', 'PPC display', 'Heureka Display', 'Firmy.cz Display', 'Google firmy',
  'WEB - A/B testy a změny', 'Prodejny', 'Eventy', 'Podcasty', 'Rádio', 'TV', 'Kino', 'Billboardy', 'IG - placený post',
]

export const DEFAULT_LISTS: Lists = {
  domains: [
    'Růžový Slon CZ', 'Růžový Slon SK', 'Růžový Slon HU', 'Růžový Slon RO', 'Růžový Slon SI', 'Růžový Slon HR', 'Růžový Slon BG',
    'Kondomshop CZ', 'Kondomshop SK',
    'Flagranti CZ', 'Flagranti SK',
  ],
  channels: DEFAULT_CHANNELS,
  channelGroups: groupChannels(DEFAULT_CHANNELS),
  akceTypes: ['Hlavní kampaň', 'Sekundární kampaň', 'Vendor', 'Kupon do objednávek', SIGNIFICANT_DAY],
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
