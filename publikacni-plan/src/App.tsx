import { ChevronLeft, ChevronRight, Menu, Plus, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AvengersView } from './avengers/AvengersView'
import { Agenda } from './components/Agenda'
import { ItemDetail } from './components/ItemDetail'
import { LayersControl } from './components/Layers'
import { Login } from './components/Login'
import { MonthCalendar, pubHue } from './components/MonthCalendar'
import { blankDraft, costDraft, type PublikaceDraft, PublikaceForm } from './components/PublikaceForm'
import { SettingsView } from './components/SettingsView'
import { Logo, Sidebar } from './components/Sidebar'
import { Button, cx, inputClass, Segmented, Spinner, toggle } from './components/ui'
import { type TimelineItem, YearTimeline } from './components/YearTimeline'
import { isDemo } from './config'
import { useAuth, useCosts, useFinanceAccess, useLists, usePublikace, useTracking } from './data/store'
import { hue } from './lib/colors'
import { calendarOverlay } from './lib/calendarLayers'
import { daysInMonth, formatRange, iso, todayISO, yearOf, monthOf, monthTitle, type ISODate } from './lib/dates'
import { isFiltered, matchPublikace } from './lib/filters'
import { type Layers, rememberLayers } from './lib/layers'
import { domainSummary, storeSummary } from './lib/format'
import {
  brandsOf, campaignChannels, canSeeMoney, type Costs, costTotal, groupOf, isCampaign, isSignificantDay, type Lists, NO_TRACKING, OTHER_CHANNELS, type Person,
  type Publikace, splitDomain, statusOf, uniq,
} from './lib/model'
import { money } from './lib/parse'
import { useUrlState } from './lib/urlState'
import { MarketingView } from './marketing/MarketingView'

export default function App() {
  const auth = useAuth()
  if (auth.status === 'loading') return <Spinner label="Přihlašuji…" />
  if (auth.status === 'out') return <Login error={auth.error} />
  return <Planner person={auth.person} photo={auth.user.photoURL} />
}

/** What is open on the side: the overview of a publication (looked up in every new reading, so a colleague's edit shows at once) or its form. */
type Dialog = { kind: 'detail'; id: string; key: number } | { kind: 'form'; draft: PublikaceDraft; key: number }

const GROUPS: [string, string][] = [['kanal', 'Kanál'], ['skupina', 'Skupina'], ['znacka', 'Značka'], ['domena', 'Doména'], ['prodejna', 'Prodejna']]

const ALL_BRANDS = 'Všechny značky'
const ALL_DOMAINS = 'Všechny domény'
const NO_CHANNEL = 'Bez kanálu'

let dialogKey = 0

const plural = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`

const toDraft = (p: Publikace, costs: Map<string, Costs>): PublikaceDraft => ({
  id: p.id, name: p.name, dateFrom: p.dateFrom, dateTo: p.dateTo, channels: p.channels, domains: p.domains, stores: p.stores,
  description: p.description, links: p.links, ready: p.ready, costs: costDraft(costs.get(p.id)), tracking: p.tracking ?? NO_TRACKING,
  createdAt: p.createdAt, createdBy: p.createdBy, updatedAt: p.updatedAt, updatedBy: p.updatedBy,
})

function Planner({ person, photo }: { person: Person; photo: string | null }) {
  const [state, update] = useUrlState()
  const today = todayISO()
  const { year, month0, view, filters } = state
  const access = useFinanceAccess(true)
  const withMoney = canSeeMoney(access, person.email)
  const live = usePublikace(true)
  const costs = useCosts(withMoney)
  const lists = useLists(true)
  const tracking = useTracking(true)
  const campaigns = useMemo(() => campaignChannels(lists), [lists])
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  // Read-only layer of the calendar and the timeline: public holidays.
  const overlay = useMemo(() => calendarOverlay(state.layers, filters, lists.domains), [state.layers, filters, lists.domains])
  const setLayers = (layers: Layers) => {
    rememberLayers(layers)
    update({ layers })
  }

  const all = useMemo(() => live.data ?? [], [live.data])
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all])
  const fp = useMemo(() => all.filter((p) => matchPublikace(p, filters)), [all, filters])
  const loading = live.data === null

  const periodFrom = view === 'kalendar' ? iso(year, month0, 1) : iso(year, 0, 1)
  const periodTo = view === 'kalendar' ? iso(year, month0, daysInMonth(year, month0)) : iso(year, 11, 31)
  const inPeriod = (x: { dateFrom: string; dateTo: string }) => x.dateFrom <= periodTo && x.dateTo >= periodFrom
  const planned = fp.filter((p) => !isSignificantDay(p) && inPeriod(p))
  const campaignCount = planned.filter((p) => isCampaign(p, campaigns)).length
  const pubCount = planned.length - campaignCount
  // Costs count in the year a publication starts, so one running over New Year is not counted twice.
  const yearCosts = view === 'rok' && withMoney ? fp.filter((p) => yearOf(p.dateFrom) === year).reduce((sum, p) => sum + costTotal(costs.get(p.id)), 0) : 0
  const brandCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of all) {
      if (p.dateFrom > periodTo || p.dateTo < periodFrom || isSignificantDay(p)) continue
      for (const b of brandsOf(p.domains)) counts.set(b, (counts.get(b) ?? 0) + 1)
    }
    return counts
  }, [all, periodFrom, periodTo])

  /** A click in the plan shows what the publication is about; the pencil there (or on the calendar) opens its form. */
  const open = (id: string) => {
    if (!byId.has(id)) return
    setDialog({ kind: 'detail', id, key: ++dialogKey })
    update({ open: `p:${id}` })
  }
  const edit = (id: string) => {
    const p = byId.get(id)
    if (!p) return
    setDialog({ kind: 'form', draft: toDraft(p, costs), key: ++dialogKey })
    update({ open: null })
  }
  /** A new publication starts today, or on the first day of the month on screen when that is another month. */
  const startDay = (): ISODate => (view === 'kalendar' && (yearOf(today) !== year || monthOf(today) !== month0) ? iso(year, month0, 1) : today)
  const newOne = (draft: PublikaceDraft = blankDraft(startDay())) => setDialog({ kind: 'form', draft, key: ++dialogKey })
  const closeDialog = () => {
    setDialog(null)
    update({ open: null })
  }

  // A shared link opens its publication once the plan is read; links from the time of the yearly plan ('a:') too.
  const deepLink = useRef(state.open)
  useEffect(() => {
    const target = deepLink.current
    if (!target || loading) return
    deepLink.current = null
    if (/^[pa]:/.test(target)) open(target.slice(2))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading])

  const shift = (step: number) => {
    if (view === 'kalendar') {
      const m = year * 12 + month0 + step
      update({ year: Math.floor(m / 12), month0: ((m % 12) + 12) % 12 })
    } else update({ year: year + step })
  }

  const goToday = () => update({ year: yearOf(today), month0: monthOf(today) })

  const groupKey = view === 'rok' ? (GROUPS.some(([g]) => g === state.group) ? state.group : GROUPS[0][0]) : ''

  const legendClick = state.colors === 'kanal'
    ? (k: string) => update({ filters: { ...filters, channels: toggle(filters.channels, k) } })
    : (k: string) => update({ filters: { ...filters, brands: toggle(filters.brands, k) } })

  const sidebar = (onClose?: () => void) => (
    <Sidebar
      view={view}
      onView={(v) => update({ view: v })}
      lists={lists}
      filters={filters}
      onFilters={(f) => update({ filters: f })}
      showChannels={view !== 'nastaveni'}
      showFilters={view !== 'konkurence' && view !== 'avengers'}
      showAvengers={withMoney}
      brandCounts={brandCounts}
      person={person}
      photo={photo}
      onNew={() => newOne()}
      onClose={onClose}
    />
  )

  const header = (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight text-ink tabular-nums sm:text-4xl">
          {view === 'kalendar' ? monthTitle(year, month0) : year}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center rounded-lg bg-surface ring-1 ring-line">
            <button type="button" onClick={() => shift(-1)} className="rounded-l-lg p-1.5 text-muted hover:bg-raised hover:text-ink" aria-label="Předchozí"><ChevronLeft className="size-5" /></button>
            <button type="button" onClick={goToday} className="border-x border-line px-2.5 py-1 text-xs font-bold text-muted hover:bg-raised hover:text-ink">Dnes</button>
            <button type="button" onClick={() => shift(1)} className="rounded-r-lg p-1.5 text-muted hover:bg-raised hover:text-ink" aria-label="Další"><ChevronRight className="size-5" /></button>
          </div>
          <p className="text-sm text-muted">
            {plural(pubCount, 'publikace', 'publikace', 'publikací')}{campaignCount > 0 && <> · {plural(campaignCount, 'kampaň', 'kampaně', 'kampaní')}</>} v plánu
            {yearCosts > 0 && <> · náklady {money(yearCosts)}</>}
            {isFiltered(filters) && <span className="font-semibold text-accent"> · filtrováno</span>}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Kalendář" value={view === 'rok' ? 'rok' : 'kalendar'} onChange={(v) => update({ view: v })} options={[['kalendar', 'Měsíc'], ['rok', 'Rok']]} />
        {view === 'kalendar' && (
          <Segmented label="Barvy podle" value={state.colors} onChange={(colors) => update({ colors })} options={[['kanal', 'Kanály'], ['znacka', 'Značky']]} />
        )}
        {view === 'rok' && <Segmented label="Řádky podle" value={groupKey} onChange={(group) => update({ group })} options={GROUPS} />}
        <LayersControl layers={state.layers} onChange={setLayers} />
        {/* The timeline has the most controls; a shorter search keeps them on one line on a laptop. */}
        <label className={cx('relative min-w-36 flex-1 sm:flex-none', view === 'rok' ? 'sm:w-36' : 'sm:w-56')}>
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-faint" />
          <input className={cx(inputClass, 'pl-8')} type="search" value={filters.q} onChange={(e) => update({ filters: { ...filters, q: e.target.value } })} placeholder="Hledat…" aria-label="Hledat" />
        </label>
      </div>
    </div>
  )

  const calendar = (
    <>
      {header}
      {live.error && (
        <p className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">Plán se nepodařilo načíst: {live.error}. Obnov stránku, případně se odhlas a přihlas znovu.</p>
      )}
      {loading ? (
        !live.error && <Spinner label="Načítám plán…" />
      ) : (
        <>
          {all.length === 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-accent-soft px-5 py-4 text-sm text-ink">
              <Logo />
              <span className="flex-1">Plán je zatím prázdný. Přidej první publikaci, nebo v Nastavení přenes plán z Google Tabulky.</span>
              <Button variant="primary" onClick={() => newOne()}><Plus className="size-4" aria-hidden /> Nová publikace</Button>
            </div>
          )}
          {view === 'kalendar' && (
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_300px]">
              <MonthCalendar
                year={year}
                month0={month0}
                today={today}
                publikace={fp}
                campaigns={campaigns}
                allDomains={lists.domains}
                allStores={lists.stores}
                colorBy={state.colors}
                onOpen={open}
                onEdit={edit}
                onLegend={legendClick}
                activeLegend={state.colors === 'kanal' ? filters.channels : filters.brands}
                layers={state.layers}
                overlay={overlay}
              />
              <Agenda
                className="max-md:order-first 2xl:sticky 2xl:top-6 2xl:max-h-[calc(100vh-3rem)] 2xl:overflow-y-auto 2xl:pr-1"
                today={today}
                publikace={fp}
                campaigns={campaigns}
                tracking={tracking}
                allDomains={lists.domains}
                allStores={lists.stores}
                onOpen={open}
              />
            </div>
          )}
          {view === 'rok' && (
            <YearTimeline
              year={year}
              today={today}
              items={timelineItems(groupKey, fp.filter((p) => !isSignificantDay(p)), today, lists)}
              groupOrder={groupOrder(groupKey, fp.filter((p) => !isSignificantDay(p)), lists)}
              groupHue={(g) => groupHue(groupKey, g)}
              significant={fp.filter(isSignificantDay)}
              compact
              emptyText={groupKey === 'prodejna' ? 'V tomto roce zatím nic není přiřazené ke konkrétní prodejně. Prodejnu vybereš ve formuláři publikace.' : undefined}
              onOpen={open}
              layers={state.layers}
              overlay={overlay}
            />
          )}
        </>
      )}
    </>
  )

  const detail = dialog?.kind === 'detail' ? byId.get(dialog.id) : undefined

  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <div className="app-chrome hidden border-r border-line lg:sticky lg:top-0 lg:block lg:h-screen">{sidebar()}</div>

      {menuOpen && (
        <div className="app-chrome fade-in fixed inset-0 z-40 bg-ink/30 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setMenuOpen(false)}>
          <div className="h-full w-[296px] max-w-[88vw] border-r border-line shadow-panel">{sidebar(() => setMenuOpen(false))}</div>
        </div>
      )}

      <div className="min-w-0">
        {isDemo && (
          <div className="app-chrome bg-accent-soft px-4 py-2 text-center text-xs text-ink">
            <strong>Ukázka</strong> s vymyšleným plánem. Co tu zapíšeš, zůstane jen do obnovení stránky.
          </div>
        )}

        <div className="app-chrome sticky top-[env(safe-area-inset-top,0px)] z-30 flex items-center gap-3 border-b border-line bg-surface/90 px-4 py-2.5 backdrop-blur lg:hidden">
          <button type="button" onClick={() => setMenuOpen(true)} className="rounded-lg p-1.5 text-muted hover:bg-raised" aria-label="Menu a filtry">
            <Menu className="size-5" />
          </button>
          <span className="font-display font-semibold text-ink">Publikační plán</span>
          {isFiltered(filters) && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent">filtr</span>}
          <Button variant="primary" className="ml-auto px-2.5" onClick={() => newOne()} aria-label="Nová publikace" title="Nová publikace">
            <Plus className="size-4" />
          </Button>
        </div>

        <main className="space-y-6 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {view === 'nastaveni' ? (
            <>
              <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight text-ink sm:text-4xl">Nastavení</h1>
              <SettingsView lists={lists} tracking={tracking} person={person} access={access} />
            </>
          ) : view === 'avengers' ? (
            access === null ? (
              <Spinner />
            ) : !withMoney ? (
              <div className="rounded-2xl bg-surface px-5 py-6 text-sm text-muted ring-1 ring-line">
                <p className="font-semibold text-ink">Avengers jsou jen pro lidi s přístupem k financím.</p>
                <p className="mt-1">Přístup přidává správce v Nastavení, v části „Kdo vidí peníze“.</p>
              </div>
            ) : (
              <AvengersView person={person} />
            )
          ) : view === 'konkurence' ? (
            <MarketingView person={person} only="konkurence" />
          ) : (
            calendar
          )}
        </main>
      </div>

      {detail && dialog?.kind === 'detail' && (
        <ItemDetail
          key={dialog.key}
          item={detail}
          lists={lists}
          tracking={tracking}
          today={today}
          costs={withMoney ? costs.get(detail.id) : null}
          campaign={isCampaign(detail, campaigns)}
          onEdit={() => edit(detail.id)}
          onClose={closeDialog}
        />
      )}
      {dialog?.kind === 'form' && (
        <PublikaceForm
          key={dialog.key}
          draft={dialog.draft}
          lists={lists}
          tracking={tracking}
          person={person}
          today={today}
          withMoney={withMoney}
          onClose={closeDialog}
          onDuplicate={(d) => newOne(d)}
        />
      )}
    </div>
  )
}

function groupsOf(group: string, p: Publikace, channelGroup: Map<string, string>): string[] {
  if (group === 'kanal') return p.channels.length ? p.channels : [NO_CHANNEL]
  if (group === 'skupina') return p.channels.length ? uniq(p.channels.map((c) => channelGroup.get(c) ?? OTHER_CHANNELS)) : [NO_CHANNEL]
  if (group === 'znacka') return p.domains.length ? brandsOf(p.domains) : [ALL_BRANDS]
  if (group === 'domena') return p.domains.length ? p.domains : [ALL_DOMAINS]
  // Only store-specific publications get a store row; the rest of the plan is e-shop wide.
  if (group === 'prodejna') return p.stores
  return []
}

function groupHue(group: string, name: string): string | undefined {
  if (name === ALL_BRANDS || name === ALL_DOMAINS || name === NO_CHANNEL || group === 'skupina' || group === 'prodejna') return undefined
  return hue(group === 'domena' ? splitDomain(name).brand : name)
}

function timelineItems(group: string, pubs: Publikace[], today: ISODate, lists: Lists): TimelineItem[] {
  const channelGroup = groupOf(lists.channelGroups)
  return pubs.map((p) => ({
    id: p.id, name: p.name, dateFrom: p.dateFrom, dateTo: p.dateTo,
    hue: pubHue(p, group === 'kanal' ? 'znacka' : 'kanal'),
    faded: statusOf(p, today) === 'ukoncena',
    groups: groupsOf(group, p, channelGroup),
    title: [p.name, formatRange(p.dateFrom, p.dateTo), p.channels.join(', '), domainSummary(p.domains, lists.domains), storeSummary(p.stores, lists.stores)].filter(Boolean).join('\n'),
  }))
}

function groupOrder(group: string, pubs: Publikace[], lists: Lists): string[] {
  const channelGroup = groupOf(lists.channelGroups)
  const used = uniq(pubs.flatMap((p) => groupsOf(group, p, channelGroup)))
  const base =
    group === 'kanal' ? [...lists.channels, NO_CHANNEL]
      : group === 'skupina' ? [...lists.channelGroups.map((g) => g.name), NO_CHANNEL]
      : group === 'znacka' ? [...brandsOf(lists.domains), ALL_BRANDS]
      : group === 'domena' ? [...lists.domains, ALL_DOMAINS]
      : lists.stores
  return uniq([...base.filter((g) => used.includes(g)), ...used])
}
