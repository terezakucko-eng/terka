/** The nine e-shops in the fixed order the whole company reports them. */
export const MARKETS = ['RS CZ', 'RS SK', 'SE HU', 'SE RO', 'SE BG', 'SE HR', 'SE SI', 'KS CZ', 'KS SK'] as const
export type Market = (typeof MARKETS)[number]
export type MarketOrTotal = Market | 'TOTAL'

export const BRANDS = ['RS', 'SE', 'KS'] as const
export type Brand = (typeof BRANDS)[number]

export const BRAND_LABEL: Record<Brand, string> = {
  RS: 'Růžový slon CZ/SK',
  SE: 'Růžový slon – zahraničí',
  KS: 'Kondomshop',
}

export const brandOf = (m: Market): Brand => m.slice(0, 2) as Brand
export const marketsOf = (b: Brand): Market[] => MARKETS.filter((m) => brandOf(m) === b)
export const isMarket = (x: string): x is Market => (MARKETS as readonly string[]).includes(x)

/**
 * Publication-plan domains ('Růžový Slon HU', 'Kondomshop SK') → market codes.
 * Flagranti and anything unknown map to nothing (not part of the e-shop reporting).
 */
export function marketOfDomain(domain: string): Market | null {
  const i = domain.lastIndexOf(' ')
  if (i < 0) return null
  const brand = domain.slice(0, i).trim().toLowerCase()
  const country = domain.slice(i + 1).trim().toUpperCase()
  let code: string | null = null
  if (brand === 'růžový slon') code = country === 'CZ' || country === 'SK' ? `RS ${country}` : `SE ${country}`
  else if (brand === 'kondomshop') code = `KS ${country}`
  return code && isMarket(code) ? code : null
}
