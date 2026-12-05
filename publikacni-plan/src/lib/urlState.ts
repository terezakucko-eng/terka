import { useCallback, useEffect, useState } from 'react'
import { EMPTY_FILTERS, type Filters } from './filters'
import { DEFAULT_LAYERS, type Layers, LAYERS_PARAM, layersFor, parseLayers, serializeLayers } from './layers'

export type View = 'kalendar' | 'rok' | 'seznam' | 'dashboard' | 'report' | 'avengers' | 'marketing' | 'konkurence' | 'nastaveni'
export type Mode = 'akce' | 'publikace' | 'vse'
export type ColorBy = 'kanal' | 'akce' | 'znacka'

export interface ViewState {
  view: View
  year: number
  month0: number
  mode: Mode
  group: string
  colors: ColorBy
  filters: Filters
  /** 'p:<id>' or 'a:<id>' – the item open in a dialog, so a link can point straight at it */
  open: string | null
  /**
   * Dashboard: month ('' = the newest one with data); a month, the year up to it, or the days `from`–`to`;
   * markets; metric of the trend chart. The monthly report shares the month and the markets ('' = its last complete month).
   */
  dash: { month: string; span: 'month' | 'ytd' | 'range'; from: string; to: string; scope: string; metric: string }
  /** Layers of the month calendar and the year timeline. */
  layers: Layers
}

const VIEWS: View[] = ['kalendar', 'rok', 'seznam', 'dashboard', 'report', 'avengers', 'marketing', 'konkurence', 'nastaveni']
const list = (v: string | null) => (v ? v.split(',').filter(Boolean) : [])
const day = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '')

export function parse(search: string, now = new Date()): ViewState {
  const p = new URLSearchParams(search)
  const m = /^(\d{4})-(\d{2})$/.exec(p.get('m') ?? '')
  const view = p.get('v') as View
  const mode = p.get('zobrazit') as Mode
  const colors = p.get('barvy') as ColorBy
  return {
    view: VIEWS.includes(view) ? view : 'kalendar',
    year: m ? Number(m[1]) : now.getFullYear(),
    month0: m ? Math.min(11, Math.max(0, Number(m[2]) - 1)) : now.getMonth(),
    mode: ['akce', 'publikace', 'vse'].includes(mode) ? mode : 'akce',
    group: p.get('skupiny') ?? '',
    colors: ['kanal', 'akce', 'znacka'].includes(colors) ? colors : 'kanal',
    filters: { ...EMPTY_FILTERS, brands: list(p.get('znacka')), countries: list(p.get('zeme')), channels: list(p.get('kanal')), stores: list(p.get('prodejna')), q: p.get('q') ?? '' },
    open: p.get('open'),
    dash: {
      month: /^\d{4}-\d{2}$/.test(p.get('dm') ?? '') ? (p.get('dm') as string) : '',
      span: p.get('obdobi') === 'rok' ? 'ytd' : p.get('obdobi') === 'dny' ? 'range' : 'month',
      from: day(p.get('od')),
      to: day(p.get('do')),
      scope: p.get('trh') ?? '',
      metric: p.get('metrika') ?? '',
    },
    layers: parseLayers(p.get(LAYERS_PARAM)) ?? DEFAULT_LAYERS,
  }
}

export function serialize(s: ViewState): string {
  const p = new URLSearchParams()
  if (s.view !== 'kalendar') p.set('v', s.view)
  p.set('m', `${s.year}-${String(s.month0 + 1).padStart(2, '0')}`)
  if (s.view !== 'kalendar' && s.mode !== 'akce') p.set('zobrazit', s.mode)
  if (s.group) p.set('skupiny', s.group)
  if (s.colors !== 'kanal') p.set('barvy', s.colors)
  if (s.filters.brands.length) p.set('znacka', s.filters.brands.join(','))
  if (s.filters.countries.length) p.set('zeme', s.filters.countries.join(','))
  if (s.filters.channels.length) p.set('kanal', s.filters.channels.join(','))
  if (s.filters.stores.length) p.set('prodejna', s.filters.stores.join(','))
  if (s.filters.q) p.set('q', s.filters.q)
  if (s.open) p.set('open', s.open)
  if (s.view === 'dashboard') {
    if (s.dash.month) p.set('dm', s.dash.month)
    if (s.dash.span === 'ytd') p.set('obdobi', 'rok')
    if (s.dash.span === 'range') {
      p.set('obdobi', 'dny')
      if (s.dash.from) p.set('od', s.dash.from)
      if (s.dash.to) p.set('do', s.dash.to)
    }
    if (s.dash.scope) p.set('trh', s.dash.scope)
    if (s.dash.metric) p.set('metrika', s.dash.metric)
  }
  const layers = s.view === 'kalendar' || s.view === 'rok' ? serializeLayers(s.layers) : null
  if (layers) p.set(LAYERS_PARAM, layers)
  if (s.view === 'report') {
    if (s.dash.month) p.set('dm', s.dash.month)
    if (s.dash.scope) p.set('trh', s.dash.scope)
  }
  return `?${p.toString()}`
}

/** View, month, filters and the open item live in the address, so any screen can be shared as a link. */
export function useUrlState(): [ViewState, (patch: Partial<ViewState>) => void] {
  const [state, setState] = useState(() => {
    const s = parse(location.search)
    // An address without layers leaves them to what this browser showed last.
    return { ...s, layers: layersFor(location.search, s.layers) }
  })
  useEffect(() => {
    const next = serialize(state)
    try {
      if (next !== location.search) history.replaceState(null, '', next)
    } catch {
      // sandboxed frames may refuse history changes; the app works without the address sync
    }
  }, [state])
  const update = useCallback((patch: Partial<ViewState>) => setState((s) => ({ ...s, ...patch })), [])
  return [state, update]
}
