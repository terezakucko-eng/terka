/**
 * Layers of the month calendar and the year timeline. The first two are what the plan always showed;
 * the rest are read-only context that a person switches on.
 */
export const LAYERS = ['plan', 'dny', 'svatky', 'marketing', 'konkurence'] as const
export type Layer = (typeof LAYERS)[number]
export type Layers = Record<Layer, boolean>

export const DEFAULT_LAYERS: Layers = { plan: true, dny: true, svatky: false, marketing: false, konkurence: false }

export const LAYER_TEXT: Record<Layer, { label: string; hint: string }> = {
  plan: { label: 'Kampaně a publikace', hint: 'Roční plán a publikace, jak je znáš.' },
  dny: { label: 'Významné dny', hint: 'Valentýn, MDŽ, Den matek a další dny uložené v plánu.' },
  svatky: { label: 'Státní svátky v zemích', hint: 'Dny pracovního klidu v CZ, SK, HU, RO, SI, HR a BG. Bez přesunů volna na jiný den a bez jednorázových volných dnů.' },
  marketing: { label: 'Marketingový plán', hint: 'TV, rádio, outdoor, eventy a další aktivity z tabulky marketingového plánu.' },
  konkurence: { label: 'Konkurence', hint: 'Co dělala konkurence, z tabulky marketingového plánu.' },
}

/** Address parameter: the layers that are on ('plan,dny,svatky'), or 'nic' when none is. */
export const LAYERS_PARAM = 'vrstvy'
const NONE = 'nic'
const KEY = 'publikacni-plan-vrstvy'

const fromList = (on: string[]): Layers => Object.fromEntries(LAYERS.map((l) => [l, on.includes(l)])) as Layers

/** Null when the text names no layer, so a mistyped address falls back to the default instead of an empty calendar. */
export function parseLayers(text: string | null): Layers | null {
  if (text === null) return null
  const on = text.split(',').filter((t): t is Layer => (LAYERS as readonly string[]).includes(t))
  return on.length || text === NONE ? fromList(on) : null
}

/** Null for the default, which the address does not mention. */
export function serializeLayers(layers: Layers): string | null {
  if (LAYERS.every((l) => layers[l] === DEFAULT_LAYERS[l])) return null
  return LAYERS.filter((l) => layers[l]).join(',') || NONE
}

/** The choice is remembered per browser. */
export function rememberLayers(layers: Layers): void {
  try {
    localStorage.setItem(KEY, LAYERS.filter((l) => layers[l]).join(',') || NONE)
  } catch {
    // storage blocked: the choice lasts for this visit
  }
}

/** What the address says; when it says nothing, what this browser showed last. */
export function layersFor(search: string, parsed: Layers): Layers {
  if (new URLSearchParams(search).has(LAYERS_PARAM)) return parsed
  try {
    return parseLayers(localStorage.getItem(KEY)) ?? parsed
  } catch {
    return parsed
  }
}
