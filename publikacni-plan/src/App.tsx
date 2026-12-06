import { ChevronLeft, ChevronRight, ExternalLink, Menu, Plus, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Agenda } from './components/Agenda'
import { MarketingView } from './marketing/MarketingView'
import { ItemDetail } from './components/ItemDetail'
import { LayerNote, LayersControl } from './components/Layers'
import { Login } from './components/Login'
import { MonthCalendar, pubHue } from './components/MonthCalendar'
import { PlanProblems, SheetStatus } from './components/SheetStatus'
import { Logo, Sidebar } from './components/Sidebar'
import { cx, inputClass, LinkButton, Segmented, Spinner, toggle, useToast } from './components/ui'
import { type TimelineItem, YearTimeline } from './components/YearTimeline'
import { isDemo } from './config'
import { SheetsGate } from './google/SheetsGate'
import { planUrl, usePlan } from './data/planSheet'
import { useCalendarOverlay } from './data/sheetLayers'
import { useAuth } from './data/store'
import { hue } from './lib/colors'
import { daysInMonth, formatRange, iso, todayISO, yearOf, monthOf, monthTitle, type ISODate } from './lib/dates'
import { isFiltered, matchAkce, matchPublikace } from './lib/filters'
import { HELP } from './lib/help'
import { type Layers, rememberLayers } from './lib/layers'
import { domainSummary, storeSummary } from './lib/format'
import { type Akce, brandsOf, costTotal, DEFAULT_LISTS, type Lists, type Person, type Publikace, SIGNIFICANT_DAY, splitDomain, statusOf, uniq } from './lib/model'
import { type Tab, TABS } from './lib/sheetPlan'
import { money } from './marketing/lib/parse'
import { useUrlState } from './lib/urlState'

export default function App() {
  const auth = useAuth()
  if (auth.status === 'loading') return <Spinner label="Přihlašuji…" />
  if (auth.status === 'out') return <Login error={auth.error} />
  return <Planner person={auth.person} photo={auth.user.photoURL} />
}

/** Reading an item: the item itself is looked up in every new reading of the sheet, so an edit there shows at once. */
type Dialog = { target: 'akce' | 'publikace'; id: string; key: number }

const GROUPS: Record<'akce' | 'publikace', [string, string][]> = {
  akce: [['typ', 'Typ'], ['znacka', 'Značka'], ['domena', 'Doména'], ['prodejna', 'Prodejna']],
  publikace: [['kanal', 'Kanál'], ['znacka', 'Značka'], ['domena', 'Doména'], ['prodejna', 'Prodejna'], ['akce', 'Akce']],
}

const ALL_BRANDS = 'Všechny značky'
const ALL_DOMAINS = 'Všechny domény'
const NO_AKCE = 'Bez akce'

let dialogKey = 0

const plural = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`

const tabOf = (kind: 'akce' | 'publikace'): Tab => (kind === 'akce' ? TABS.akce : TABS.publikace)

const NO_SHEET = 'V ukázce se tabulka neotevírá. V ostré appce se tady otevře Google Tabulka s plánem.'

function Planner({ person, photo }: { person: Person; photo: string | null }) {
  const [state, update] = useUrlState()
  const toast = useToast()
  const today = todayISO()
  const { year, month0, view, filters } = state
  const calendarView = view === 'kalendar' || view === 'rok'
  const plan = usePlan(calendarView)
  const data = plan.data
  const lists = data?.lists ?? DEFAULT_LISTS
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  // Read-only layers of the calendar and the timeline (public holidays, marketing plan, competition).
  const { overlay, sheet } = useCalendarOverlay(state.layers, calendarView, filters, lists.domains, true, today)
  const setLayers = (layers: Layers) => {
    rememberLayers(layers)
    update({ layers })
  }
  const openMarketing = () => update({ view: 'marketing' })
  const noSheet = () => toast(NO_SHEET)

  const allAkce = useMemo(() => data?.akce ?? [], [data])
  const allPubs = useMemo(() => data?.publikace ?? [], [data])
  const akceById = useMemo(() => new Map(allAkce.map((a) => [a.id, a])), [allAkce])
  const pubById = useMemo(() => new Map(allPubs.map((p) => [p.id, p])), [allPubs])
  const fa = useMemo(() => allAkce.filter((a) => matchAkce(a, filters)), [allAkce, filters])
  const fp = useMemo(() => allPubs.filter((p) => matchPublikace(p, filters)), [allPubs, filters])
  const loading = data === null

  const periodFrom = view === 'kalendar' ? iso(year, month0, 1) : iso(year, 0, 1)
  const periodTo = view === 'kalendar' ? iso(year, month0, daysInMonth(year, month0)) : iso(year, 11, 31)
  const inPeriod = (x: { dateFrom: string; dateTo: string }) => x.dateFrom <= periodTo && x.dateTo >= periodFrom
  const pubCount = fp.filter(inPeriod).length
  const akceCount = fa.filter((a) => a.type !== SIGNIFICANT_DAY && inPeriod(a)).length
  // A campaign's costs count in the year it starts, so one running over New Year is not counted twice.
  const yearCosts = view === 'rok' ? fa.filter((a) => yearOf(a.dateFrom) === year).reduce((sum, a) => sum + costTotal(a.costs), 0) : 0
  const brandCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of allPubs) {
      if (p.dateFrom > periodTo || p.dateTo < periodFrom) continue
      for (const b of brandsOf(p.domains)) counts.set(b, (counts.get(b) ?? 0) + 1)
    }
    return counts
  }, [allPubs, periodFrom, periodTo])

  /** The item's row in the spreadsheet; the tab when the row is not known. */
  const rowUrl = (kind: 'akce' | 'publikace', id: string) => planUrl(tabOf(kind), (kind === 'akce' ? akceById.get(id) : pubById.get(id))?.row)
  const sheetLinks = {
    all: planUrl(),
    publikace: planUrl(TABS.publikace, data?.nextRow.Publikace),
    akce: planUrl(TABS.akce, data?.nextRow.Akce),
  }

  /** A click in the plan shows what the item is about; the pencil there (or on the calendar) opens its row in the sheet. */
  const open = (kind: 'akce' | 'publikace', id: string) => {
    if (kind === 'akce' ? !akceById.has(id) : !pubById.has(id)) return toast(kind === 'akce' ? 'Akce v tabulce není.' : 'Publikace v tabulce není.', 'error')
    setDialog({ target: kind, id, key: ++dialogKey })
    update({ open: `${kind === 'akce' ? 'a' : 'p'}:${id}` })
  }
  const closeDialog = () => {
    setDialog(null)
    update({ open: null })
  }

  // A shared link opens its item once the plan is read.
  const deepLink = useRef(state.open)
  useEffect(() => {
    const target = deepLink.current
    if (!target || loading) return
    deepLink.current = null
    const [kind, id] = [target.slice(0, 1), target.slice(2)]
    if (kind === 'p') open('publikace', id)
    else if (kind === 'a') open('akce', id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading])

  const shift = (step: number) => {
    if (view === 'kalendar') {
      const m = year * 12 + month0 + step
      update({ year: Math.floor(m / 12), month0: ((m % 12) + 12) % 12 })
    } else update({ year: year + step })
  }

  const goToday = () => update({ year: yearOf(today), month0: monthOf(today) })

  const mode = state.mode
  const groupKey = view === 'rok' ? (GROUPS[mode].some(([g]) => g === state.group) ? state.group : GROUPS[mode][0][0]) : ''

  const legendClick = state.colors === 'kanal'
    ? (k: string) => update({ filters: { ...filters, channels: toggle(filters.channels, k) } })
    : state.colors === 'znacka'
      ? (k: string) => update({ filters: { ...filters, brands: toggle(filters.brands, k) } })
      : undefined

  const sidebar = (onClose?: () => void) => (
    <Sidebar
      view={view}
      onView={(v) => update({ view: v })}
      lists={lists}
      filters={filters}
      onFilters={(f) => update({ filters: f })}
      showChannels={view === 'kalendar' || mode !== 'akce'}
      brandCounts={brandCounts}
      person={person}
      photo={photo}
      sheet={sheetLinks}
      onNoSheet={noSheet}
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
            {plural(pubCount, 'publikace', 'publikace', 'publikací')} · {plural(akceCount, 'akce', 'akce', 'akcí')} v plánu
            {yearCosts > 0 && <> · náklady {money(yearCosts)}</>}
            {isFiltered(filters) && <span className="font-semibold text-accent"> · filtrováno</span>}
          </p>
          <SheetStatus at={plan.at} loading={plan.loading} onRefresh={plan.refresh} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Kalendář" value={view === 'rok' ? 'rok' : 'kalendar'} onChange={(v) => update({ view: v })} options={[['kalendar', 'Měsíc'], ['rok', 'Rok']]} />
        {view === 'kalendar' && (
          <Segmented label="Barvy podle" value={state.colors} onChange={(colors) => update({ colors })} options={[['kanal', 'Kanály'], ['znacka', 'Značky'], ['akce', 'Akce']]} />
        )}
        {view === 'rok' && (
          <>
            <Segmented label="Co zobrazit" value={mode} onChange={(m) => update({ mode: m, group: '' })} options={[['akce', 'Roční plán'], ['publikace', 'Publikace']]} hints={{ akce: HELP.akce, publikace: HELP.publikace }} />
            <Segmented label="Řádky podle" value={groupKey} onChange={(group) => update({ group })} options={GROUPS[mode]} />
          </>
        )}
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
      {plan.error && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          <span className="flex-1">{data ? 'Plán se teď nepodařilo načíst znovu, vidíš poslední načtený stav. ' : ''}{plan.error}</span>
          <LinkButton href={sheetLinks.all} onMissing={noSheet} variant="ghost" className="text-danger">Otevřít tabulku <ExternalLink className="size-3.5" aria-hidden /></LinkButton>
        </div>
      )}
      {loading ? (
        !plan.error && <Spinner label="Čtu plán z tabulky…" />
      ) : (
        <>
          {allPubs.length === 0 && allAkce.length === 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-accent-soft px-5 py-4 text-sm text-ink">
              <Logo />
              <span className="flex-1">Tabulka s plánem je zatím prázdná. Zapiš do ní první publikaci nebo akci, appka ji do minuty ukáže.</span>
              <LinkButton variant="primary" href={sheetLinks.all} onMissing={noSheet}>Otevřít tabulku <ExternalLink className="size-4" aria-hidden /></LinkButton>
            </div>
          )}
          <PlanProblems problems={data.problems} rowUrl={(p) => planUrl(p.tab, p.row || undefined)} />
          <LayerNote sheet={sheet} onOpenMarketing={openMarketing} />
          {view === 'kalendar' && (
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 2xl:grid-cols-[minmax(0,1fr)_300px]">
              <MonthCalendar
                year={year}
                month0={month0}
                today={today}
                publikace={fp}
                akce={fa}
                allDomains={lists.domains}
                allStores={lists.stores}
                colorBy={state.colors}
                onOpenPublikace={(id) => open('publikace', id)}
                onOpenAkce={(id) => open('akce', id)}
                editHref={rowUrl}
                onNoSheet={noSheet}
                onLegend={legendClick}
                activeLegend={state.colors === 'kanal' ? filters.channels : state.colors === 'znacka' ? filters.brands : []}
                layers={state.layers}
                overlay={overlay}
                onOpenMarketing={openMarketing}
              />
              <Agenda
                className="max-md:order-first 2xl:sticky 2xl:top-6 2xl:max-h-[calc(100vh-3rem)] 2xl:overflow-y-auto 2xl:pr-1"
                today={today}
                publikace={fp}
                akce={fa}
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
              items={timelineItems(mode, groupKey, fa, fp, akceById, today, lists)}
              groupOrder={groupOrder(mode, groupKey, fa, fp, lists, akceById)}
              groupHue={(g) => groupHue(groupKey, g)}
              significant={fa.filter((a) => a.type === SIGNIFICANT_DAY)}
              compact={mode === 'publikace'}
              emptyText={groupKey === 'prodejna' ? 'V tomto roce zatím nic není přiřazené ke konkrétní prodejně. Prodejny se píšou do sloupce Prodejny v tabulce.' : undefined}
              onOpen={open}
              layers={state.layers}
              overlay={overlay}
              onOpenMarketing={openMarketing}
            />
          )}
        </>
      )}
    </>
  )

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
            <strong>Ukázka</strong> s vymyšleným plánem. Ostrá appka čte plán z Google Tabulky a co se v ní změní, ukáže do minuty.
          </div>
        )}

        <div className="app-chrome sticky top-[env(safe-area-inset-top,0px)] z-30 flex items-center gap-3 border-b border-line bg-surface/90 px-4 py-2.5 backdrop-blur lg:hidden">
          <button type="button" onClick={() => setMenuOpen(true)} className="rounded-lg p-1.5 text-muted hover:bg-raised" aria-label="Menu a filtry">
            <Menu className="size-5" />
          </button>
          <span className="font-display font-semibold text-ink">Publikační plán</span>
          {isFiltered(filters) && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent">filtr</span>}
          <LinkButton variant="primary" className="ml-auto px-2.5" href={sheetLinks.publikace} onMissing={noSheet} aria-label="Nová publikace v tabulce" title="Nová publikace v tabulce">
            <Plus className="size-4" />
          </LinkButton>
        </div>

        <main className="space-y-6 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {view === 'marketing' ? (
            <MarketingView person={person} />
          ) : isDemo ? (
            calendar
          ) : (
            <SheetsGate email={person.email} what="Publikační plán se čte z Google Tabulky „Publikační plán“. Píše se přímo do ní, appka ho jen ukazuje.">
              <div className="space-y-6">{calendar}</div>
            </SheetsGate>
          )}
        </main>
      </div>

      {dialog && (() => {
        const item = dialog.target === 'akce' ? akceById.get(dialog.id) : pubById.get(dialog.id)
        if (!item) return null
        return (
          <ItemDetail
            key={dialog.key}
            target={dialog.target === 'akce' ? { kind: 'akce', item: item as Akce } : { kind: 'publikace', item: item as Publikace }}
            lists={lists}
            today={today}
            akceById={akceById}
            publikace={allPubs}
            editHref={rowUrl(dialog.target, dialog.id)}
            onNoSheet={noSheet}
            onOpen={open}
            onClose={closeDialog}
          />
        )
      })()}
    </div>
  )
}

function groupsOf(kind: 'akce' | 'publikace', group: string, item: Akce | Publikace, akceById: Map<string, Akce>): string[] {
  if (group === 'typ') return [(item as Akce).type]
  if (group === 'kanal') return (item as Publikace).channels
  if (group === 'znacka') return item.domains.length ? brandsOf(item.domains) : [ALL_BRANDS]
  if (group === 'domena') return item.domains.length ? item.domains : [ALL_DOMAINS]
  // Only store-specific items get a store row; the rest of the plan is e-shop wide.
  if (group === 'prodejna') return item.stores
  if (group === 'akce' && kind === 'publikace') {
    const a = (item as Publikace).akceId ? akceById.get((item as Publikace).akceId!) : undefined
    return [a ? a.name : NO_AKCE]
  }
  return []
}

function groupHue(group: string, name: string): string | undefined {
  if (name === ALL_BRANDS || name === ALL_DOMAINS || name === NO_AKCE || group === 'akce' || group === 'prodejna') return undefined
  return hue(group === 'domena' ? splitDomain(name).brand : name)
}

function timelineItems(kind: 'akce' | 'publikace', group: string, akce: Akce[], pubs: Publikace[], akceById: Map<string, Akce>, today: ISODate, lists: Lists): TimelineItem[] {
  if (kind === 'akce') {
    return akce.filter((a) => a.type !== SIGNIFICANT_DAY).map((a) => ({
      id: a.id, kind: 'akce', name: a.name, dateFrom: a.dateFrom, dateTo: a.dateTo,
      hue: hue(group === 'typ' ? brandsOf(a.domains)[0] ?? a.type : a.type),
      faded: statusOf(a, today) === 'ukoncena',
      groups: groupsOf(kind, group, a, akceById),
      title: [`${a.type}: ${a.name}`, formatRange(a.dateFrom, a.dateTo), a.benefit, domainSummary(a.domains, lists.domains), storeSummary(a.stores, lists.stores)].filter(Boolean).join('\n'),
    }))
  }
  return pubs.map((p) => ({
    id: p.id, kind: 'publikace', name: p.name, dateFrom: p.dateFrom, dateTo: p.dateTo,
    hue: pubHue(p, group === 'kanal' ? 'znacka' : 'kanal', akceById),
    faded: statusOf(p, today) === 'ukoncena',
    groups: groupsOf(kind, group, p, akceById),
    title: [p.name, formatRange(p.dateFrom, p.dateTo), p.channels.join(', '), domainSummary(p.domains, lists.domains), storeSummary(p.stores, lists.stores)].filter(Boolean).join('\n'),
  }))
}

function groupOrder(kind: 'akce' | 'publikace', group: string, akce: Akce[], pubs: Publikace[], lists: Lists, akceById: Map<string, Akce>): string[] {
  const used = uniq((kind === 'akce' ? akce.filter((a) => a.type !== SIGNIFICANT_DAY) : pubs).flatMap((i) => groupsOf(kind, group, i, akceById)))
  const base =
    group === 'typ' ? lists.akceTypes
      : group === 'kanal' ? lists.channels
      : group === 'znacka' ? [...brandsOf(lists.domains), ALL_BRANDS]
      : group === 'domena' ? [...lists.domains, ALL_DOMAINS]
      : group === 'prodejna' ? lists.stores
      : [...akce].sort((a, b) => a.dateFrom.localeCompare(b.dateFrom)).map((a) => a.name).concat(NO_AKCE)
  return uniq([...base.filter((g) => used.includes(g)), ...used])
}
