/**
 * The channel tree of the daily market overview: its four sections, and under each its channels in its order.
 * The sources name three channels differently: Brand organic is Google and Seznam organic brand together,
 * Google organic and Seznam organic are the nonbrand ones.
 */
export const CHANNEL_SECTIONS = ['Placené nonbrand', 'Brand + Direct', 'Neplacené nonbrand', 'CRM (newsletter + SMS)']
const SECTION_CHANNELS = [
  ['Google ads sea', 'Google ads pmax', 'Google ads pla', 'Google ads other', 'Heureka', 'Zbozi', 'Seznam sklik sea', 'Seznam sklik display', 'Seznam sklik other', 'Srovname',
    'Facebook', 'Affil', 'Ostatní performance'],
  ['Google ads brand', 'Seznam sklik brand', 'Brand organic', 'Direct'],
  ['Google organic', 'Seznam organic', 'Referral', 'Organic other', 'Other', 'Arukereso'],
  ['Newsletter', 'SMS'],
]
const PLACE = new Map(SECTION_CHANNELS.flatMap((channels, section) => channels.map((channel, at) => [channel, { section, at }] as const)))
// A channel the tree does not name goes by the group its source gave it; what is left counts as unpaid, the way the overview files "Other".
const SECTION_OF_GROUP: Record<string, number> = { Paid: 0, 'Brand & Direct': 1, CRM: 3 }

export const channelSection = (channel: string, group: string): string => CHANNEL_SECTIONS[PLACE.get(channel)?.section ?? SECTION_OF_GROUP[group] ?? 2]
/** Where a channel stands within its section in the overview; channels the tree does not name go last. */
export const channelRank = (channel: string): number => PLACE.get(channel)?.at ?? SECTION_CHANNELS.flat().length
