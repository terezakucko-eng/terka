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

interface Tracked {
  createdAt?: number
  createdBy?: Person
  updatedAt?: number
  updatedBy?: Person
}

/** Concrete output: a newsletter, an IG post, an HP banner… */
export interface Publikace extends Tracked {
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
  legacyId?: string
}

/** Item of the yearly plan: Black Friday, a vendor promo, a coupon, a significant day… */
export interface Akce extends Tracked {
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
  legacyKey?: string
}

export type PublikaceInput = Omit<Publikace, 'id' | keyof Tracked>
export type AkceInput = Omit<Akce, 'id' | keyof Tracked>

export interface Lists {
  domains: string[]
  stores: string[]
  channels: string[]
  akceTypes: string[]
}

export const SIGNIFICANT_DAY = 'Významný den'

export const DEFAULT_LISTS: Lists = {
  domains: [
    'Růžový Slon CZ', 'Růžový Slon SK', 'Růžový Slon HU', 'Růžový Slon RO', 'Růžový Slon SI', 'Růžový Slon HR', 'Růžový Slon BG',
    'Kondomshop CZ', 'Kondomshop SK',
    'Flagranti CZ', 'Flagranti SK',
  ],
  channels: [
    'Newsletter', 'HP Banner', 'SMS', 'Doprava zdarma',
    'IG - post', 'IG - reels', 'IG - stories', 'IG - Influenceři', 'IG - prodejna', 'IG - smyslný dotek', 'IG - kouzlo intimity',
    'Magazín - články', 'Affiliate', 'Referer', 'PPC display', 'Heureka Display', 'Firmy.cz Display', 'Google firmy',
    'WEB - A/B testy a změny', 'Prodejny', 'Eventy', 'Podcasty', 'Rádio', 'TV', 'Kino', 'Billboardy',
  ],
  akceTypes: ['Hlavní kampaň', 'Sekundární kampaň', 'Vendor', 'Kupon do objednávek', SIGNIFICANT_DAY],
  // Prodejny Růžového slona podle ruzovyslon.cz/prodejny (10/2026)
  stores: [
    'Praha – Westfield Chodov', 'Praha – Quadrio', 'Praha – Štěrboholy', 'Praha – Krakov', 'Brno – Melody Mall', 'Havířov',
    'Bratislava – Danubia', 'Bratislava – Nivy',
  ],
}

/** Preset of the publication form: what one team fills in the same way every time. */
export interface Template {
  id: string
  name: string
  /** Who it is for (CRM, Sociální sítě…); groups the presets in the form. */
  team: string
  channels: string[]
  domains: string[]
  stores: string[]
  /** Length in days; 1 = the publication starts and ends the same day. */
  days: number
  /** Outline copied into the description of a new publication. */
  description: string
}

const RS = (...countries: string[]) => countries.map((c) => `Růžový Slon ${c}`)
const preset = (id: string, team: string, name: string, channel: string, domains: string[], days = 1): Template =>
  ({ id, team, name, channels: [channel], domains, stores: [], days, description: '' })

const HOME = ['CZ', 'SK']
const ABROAD = ['HU', 'RO', 'SI', 'HR', 'BG']

// Výchozí šablony podle toho, jak tým publikuje: newsletter a SMS jdou zvlášť na CZ + SK a zvlášť
// na zahraničí, Instagram je jeden profil pro CZ i SK, banner na úvodní stránce platí pro všechny
// země na týden. Tým si je upraví v Nastavení.
export const DEFAULT_TEMPLATES: Template[] = [
  preset('newsletter-cz-sk', 'CRM', 'Newsletter CZ + SK', 'Newsletter', RS(...HOME)),
  preset('newsletter-zahranici', 'CRM', 'Newsletter zahraničí', 'Newsletter', RS(...ABROAD)),
  preset('sms-cz-sk', 'CRM', 'SMS CZ + SK', 'SMS', RS(...HOME)),
  preset('sms-zahranici', 'CRM', 'SMS zahraničí', 'SMS', RS(...ABROAD)),
  preset('ig-post', 'Sociální sítě', 'IG post', 'IG - post', RS(...HOME)),
  preset('ig-reels', 'Sociální sítě', 'IG reels', 'IG - reels', RS(...HOME)),
  preset('ig-stories', 'Sociální sítě', 'IG stories', 'IG - stories', RS(...HOME)),
  preset('ig-influenceri', 'Sociální sítě', 'Influenceři', 'IG - Influenceři', RS(...HOME)),
  preset('hp-banner', 'Web', 'HP banner – všechny země', 'HP Banner', RS(...HOME, ...ABROAD), 7),
  preset('magazin', 'Obsah', 'Článek v magazínu', 'Magazín - články', RS('CZ')),
]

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
