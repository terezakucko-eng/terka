import { ChevronLeft, ChevronRight, Download, Menu, Plus, Search } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Agenda } from './components/Agenda'
import { Dashboard } from './components/Dashboard'
import { AvengersView } from './avengers/AvengersView'
import { MarketingView } from './marketing/MarketingView'
import { EvaluationAlert } from './components/EvaluationAlert'
import { ItemDetail } from './components/ItemDetail'
import { AkceModal, type AkceDraft } from './components/AkceModal'
import { LayerNote, LayersControl } from './components/Layers'
import { groupByMonth, ListView, type Row } from './components/ListView'
import { Login } from './components/Login'
import { MonthCalendar, pubHue } from './components/MonthCalendar'
import { PublikaceModal, type PublikaceDraft } from './components/PublikaceModal'
import { Report } from './components/Report'
import { SettingsView } from './components/SettingsView'
import { Logo, Sidebar } from './components/Sidebar'
import { Button, cx, inputClass, Segmented, Spinner, toggle, useToast } from './components/ui'
import { type TimelineItem, YearTimeline } from './components/YearTimeline'
import { isDemo } from './config'
import { useCalendarOverlay } from './data/sheetLayers'
import { movePublikace, resetDemo, useAkce, useAuth, useAutoResults, useFinance, useFinanceAccess, useInvoices, useLists, useMetrics, usePublikace, useTemplates } from './data/store'
import { hue } from './lib/colors'
import { download, toCsv } from './lib/csv'
import { addDays, daysInMonth, formatDate, formatRange, iso, monthOf, monthTitle, todayISO, yearOf, type ISODate } from './lib/dates'
import { isFiltered, matchAkce, matchPublikace } from './lib/filters'
import { autoResultsFor, canSeeFinance, costTotals, emptyFinance, type Finance, financeWithAuto, isFinanceAdmin, kpis, pendingEvaluations } from './lib/finance'
import { usedInvoices } from './lib/invoices'
import { HELP } from './lib/help'
import { type Layers, rememberLayers } from './lib/layers'
import { domainSummary, storeSummary } from './lib/format'
import { type Akce, brandsOf, emptyLinks, type Lists, type Person, type Publikace, SIGNIFICANT_DAY, splitDomain, STATUS, statusOf, uniq } from './lib/model'
import { applyTemplate, rememberedTemplateId } from './lib/templates'
import { type Mode, useUrlState } from './lib/urlState'

export default function App() {
  const auth = useAuth()
  if (auth.status === 'loading') return <Spinner label="Přihlašuji…" />
  if (auth.status === 'out') return <Login error={auth.error} />
  return <Planner person={auth.person} photo={auth.user.photoURL} />
}

type Dialog =
  | { kind: 'p'; draft: PublikaceDraft; key: number; templateId?: string | null }
  | { kind: 'a'; draft: AkceDraft; key: number }
  /** Reading an item before changing it; the item itself is looked up live, so a save shows at once. */
  | { kind: 'view'; target: 'akce' | 'publikace'; id: string; key: number }

const GROUPS: Record<'akce' | 'publikace', [string, string][]> = {
  akce: [['typ', 'Typ'], ['znacka', 'Značka'], ['domena', 'Doména'], ['prodejna', 'Prodejna']],
  publikace: [['kanal', 'Kanál'], ['znacka', 'Značka'], ['domena', 'Doména'], ['prodejna', 'Prodejna'], ['akce', 'Akce']],
}

const ALL_BRANDS = 'Všechny značky'
const ALL_DOMAINS = 'Všechny domény'
const NO_AKCE = 'Bez akce'

let dialogKey = 0

const plural = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`

const NO_FINANCE = new Map<string, Finance>()

function Planner({ person, photo }: { person: Person; photo: string | null }) {
  const [state, update] = useUrlState()
  const toast = useToast()
  const today = todayISO()
  const { year, month0, view, filters } = state
  const pubs = usePublikace(year, true)
  const akceLive = useAkce(true)
  const lists = useLists(true)
  const templates = useTemplates(true)
  // Costs, results, the dashboard and the report are only for people listed in the finance access.
  const access = useFinanceAccess(true)
  const money = access !== null && canSeeFinance(access, person.email)
  const financeLive = useFinance(money)
  const finance = financeLive.data ?? NO_FINANCE
  const counted = useAutoResults(money)
  const metricsLive = useMetrics(money && (view === 'dashboard' || view === 'report'))
  const [dialog, setDialog] = useState<Dialog | null>(null)
  // Approved invoices are offered in a campaign's window; they name suppliers, so only finance admins get them.
  const invoiceAdmin = access !== null && isFinanceAdmin(access, person.email)
  const invoices = useInvoices(invoiceAdmin && dialog?.kind === 'a')
  const [menuOpen, setMenuOpen] = useState(false)
  // Read-only layers of the calendar and the timeline (public holidays, marketing plan, competition).
  const { overlay, sheet } = useCalendarOverlay(state.layers, view === 'kalendar' || view === 'rok', filters, lists.domains, money, today)
  const setLayers = (layers: Layers) => {
    rememberLayers(layers)
    update({ layers })
  }
  const openMarketing = () => update({ view: 'marketing' })
  const openCompetitors = useCallback(() => update({ view: 'konkurence' }), [update])

  // "What goes out next" always looks at today, whatever month is on screen.
  const agendaYears = [yearOf(today), yearOf(addDays(today, 13))]
  const agendaA = usePublikace(agendaYears[0], view === 'kalendar')
  const agendaB = usePublikace(agendaYears[1], view === 'kalendar' && agendaYears[1] !== agendaYears[0])

  const allAkce = useMemo(() => akceLive.data ?? [], [akceLive.data])
  const allPubs = useMemo(() => pubs.data ?? [], [pubs.data])
  const akceById = useMemo(() => new Map(allAkce.map((a) => [a.id, a])), [allAkce])
  const fa = useMemo(() => allAkce.filter((a) => matchAkce(a, filters)), [allAkce, filters])
  const fp = useMemo(() => allPubs.filter((p) => matchPublikace(p, filters)), [allPubs, filters])
  const agendaPubs = useMemo(() => {
    const byId = new Map([...(agendaA.data ?? []), ...(agendaB.data ?? [])].map((p) => [p.id, p]))
    return [...byId.values()].filter((p) => matchPublikace(p, filters))
  }, [agendaA.data, agendaB.data, filters])
  const loading = pubs.data === null || akceLive.data === null
  const error = pubs.error || akceLive.error
  const pending = useMemo(() => (money && financeLive.data ? pendingEvaluations(allAkce, financeLive.data, today) : []), [money, financeLive.data, allAkce, today])
  const pendingIds = useMemo(() => new Set(pending.map((a) => a.id)), [pending])
  const invoiceUse = useMemo(() => usedInvoices(finance), [finance])
  const invoicesUsedElsewhere = (akceId: string) => new Map([...invoiceUse].flatMap(([invoice, id]) => (id === akceId ? [] : [[invoice, akceById.get(id)?.name ?? 'jiná akce'] as const])))
  // Results counted from the daily numbers, for the campaigns that still have the dates they were counted for;
  // lists and the export show them wherever nobody typed a result.
  const auto = useMemo(() => autoResultsFor(allAkce, counted), [allAkce, counted])
  const shownFinance = useMemo(() => financeWithAuto(finance, auto), [finance, auto])

  const periodFrom = view === 'kalendar' ? iso(year, month0, 1) : iso(year, 0, 1)
  const periodTo = view === 'kalendar' ? iso(year, month0, daysInMonth(year, month0)) : iso(year, 11, 31)
  const inPeriod = (x: { dateFrom: string; dateTo: string }) => x.dateFrom <= periodTo && x.dateTo >= periodFrom
  const pubCount = fp.filter(inPeriod).length
  const akceCount = fa.filter((a) => a.type !== SIGNIFICANT_DAY && inPeriod(a)).length
  const brandCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of allPubs) {
      if (p.dateFrom > periodTo || p.dateTo < periodFrom) continue
      for (const b of brandsOf(p.domains)) counts.set(b, (counts.get(b) ?? 0) + 1)
    }
    return counts
  }, [allPubs, periodFrom, periodTo])

  const openPublikace = (id: string) => {
    const p = allPubs.find((x) => x.id === id) ?? agendaPubs.find((x) => x.id === id)
    if (!p) return toast('Publikace nebyla nalezena (možná je v jiném roce).', 'error')
    setDialog({ kind: 'p', draft: { ...p }, key: ++dialogKey })
    update({ open: `p:${id}` })
  }
  const openAkce = (id: string) => {
    const a = akceById.get(id)
    if (!a) return toast('Akce nebyla nalezena.', 'error')
    setDialog({ kind: 'a', draft: { ...a }, key: ++dialogKey })
    update({ open: `a:${id}` })
  }
  const edit = (kind: 'akce' | 'publikace', id: string) => (kind === 'akce' ? openAkce(id) : openPublikace(id))
  const findPublikace = (id: string) => allPubs.find((x) => x.id === id) ?? agendaPubs.find((x) => x.id === id)
  /** A click in the plan shows what the item is about; the pencil there (or on the calendar) leads to the form. */
  const open = (kind: 'akce' | 'publikace', id: string) => {
    if (kind === 'akce' ? !akceById.has(id) : !findPublikace(id)) return toast(kind === 'akce' ? 'Akce nebyla nalezena.' : 'Publikace nebyla nalezena (možná je v jiném roce).', 'error')
    setDialog({ kind: 'view', target: kind, id, key: ++dialogKey })
    update({ open: `${kind === 'akce' ? 'a' : 'p'}:${id}` })
  }
  const closeDialog = () => {
    setDialog(null)
    update({ open: null })
  }

  // A shared link opens its item once the data is in.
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

  const defaultDate = (): ISODate => (yearOf(today) === year && monthOf(today) === month0 ? today : iso(year, view === 'kalendar' ? month0 : 0, 1))

  /** A new form starts from the preset this person used last; what the caller sets (dates, domains of a plan item) wins. */
  const newPublikace = (date: ISODate = defaultDate(), over: Partial<PublikaceDraft> = {}) => {
    const blank: PublikaceDraft = { id: null, name: '', dateFrom: date, dateTo: date, channels: [], domains: [], stores: [], akceId: null, description: '', links: emptyLinks(), ready: false, ...over }
    const remembered = rememberedTemplateId()
    const template = templates.find((t) => t.id === remembered)
    setDialog({ kind: 'p', key: ++dialogKey, draft: template ? applyTemplate(blank, template, 'fill') : blank, templateId: template?.id ?? null })
  }

  const newAkce = () =>
    setDialog({
      kind: 'a',
      key: ++dialogKey,
      draft: { id: null, name: '', type: lists.akceTypes[0] ?? 'Hlavní kampaň', dateFrom: defaultDate(), dateTo: defaultDate(), domains: [], stores: [], benefit: '', info: '', links: emptyLinks() },
    })

  const move = async (p: Publikace, dateFrom: ISODate, dateTo: ISODate) => {
    try {
      await movePublikace(p.id, dateFrom, dateTo, person)
      toast(`„${p.name}“ přesunuto na ${formatRange(dateFrom, dateTo)}`, 'ok', { label: 'Vrátit', run: () => void movePublikace(p.id, p.dateFrom, p.dateTo, person) })
    } catch (e) {
      toast(`Přesun se nepovedl: ${(e as Error).message}`, 'error')
    }
  }

  const shift = (step: number) => {
    if (view === 'kalendar') {
      const m = year * 12 + month0 + step
      update({ year: Math.floor(m / 12), month0: ((m % 12) + 12) % 12 })
    } else update({ year: year + step })
  }

  const goToday = () => update({ year: yearOf(today), month0: monthOf(today) })

  const mode: Mode = view === 'rok' && state.mode === 'vse' ? 'akce' : state.mode
  const groupKey = view === 'rok' && mode !== 'vse' ? (GROUPS[mode].some(([g]) => g === state.group) ? state.group : GROUPS[mode][0][0]) : ''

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
      showDashboard={money}
      brandCounts={brandCounts}
      person={person}
      photo={photo}
      onNewPublikace={() => { onClose?.(); newPublikace() }}
      onNewAkce={() => { onClose?.(); newAkce() }}
      onClose={onClose}
    />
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
          <div className="app-chrome flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-accent-soft px-4 py-2 text-center text-xs text-ink">
            <span><strong>Ukázka</strong> s daty ze staré appky. Změny se ukládají jen v tomto prohlížeči, ostatní je neuvidí.</span>
            <button type="button" className="rounded-md px-2 py-0.5 font-bold text-accent ring-1 ring-accent/40 hover:bg-accent/10" onClick={() => { resetDemo(); toast('Ukázka je zase na začátku') }}>
              Začít znovu
            </button>
          </div>
        )}

        <div className="app-chrome sticky top-[env(safe-area-inset-top,0px)] z-30 flex items-center gap-3 border-b border-line bg-surface/90 px-4 py-2.5 backdrop-blur lg:hidden">
          <button type="button" onClick={() => setMenuOpen(true)} className="rounded-lg p-1.5 text-muted hover:bg-raised" aria-label="Menu a filtry">
            <Menu className="size-5" />
          </button>
          <span className="font-display font-semibold text-ink">Publikační plán</span>
          {isFiltered(filters) && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-bold text-accent">filtr</span>}
          <Button variant="primary" className="ml-auto px-2.5" onClick={() => newPublikace()} aria-label="Nová publikace"><Plus className="size-4" /></Button>
        </div>

        <main className="space-y-6 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {view === 'nastaveni' ? (
            <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Nastavení</h1>
          ) : view === 'dashboard' || view === 'report' || view === 'avengers' || view === 'marketing' || view === 'konkurence' ? null : (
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
                    {isFiltered(filters) && <span className="font-semibold text-accent"> · filtrováno</span>}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {view === 'kalendar' && (
                  <Segmented label="Barvy podle" value={state.colors} onChange={(colors) => update({ colors })} options={[['kanal', 'Kanály'], ['znacka', 'Značky'], ['akce', 'Akce']]} />
                )}
                {view === 'rok' && (
                  <>
                    <Segmented label="Co zobrazit" value={mode} onChange={(m) => update({ mode: m, group: '' })} options={[['akce', 'Roční plán'], ['publikace', 'Publikace']]} hints={HELP} />
                    <Segmented label="Řádky podle" value={groupKey} onChange={(group) => update({ group })} options={GROUPS[mode as 'akce' | 'publikace']} />
                  </>
                )}
                {view === 'seznam' && (
                  <>
                    <Segmented label="Co zobrazit" value={mode} onChange={(m) => update({ mode: m })} options={[['akce', 'Roční plán'], ['publikace', 'Publikace'], ['vse', 'Vše']]} hints={HELP} />
                    <Button variant="ghost" onClick={() => (isDemo ? toast('V ukázce se soubory nestahují, v ostré verzi ano.') : exportCsv(listRows(mode, fa, fp), year, akceById, lists, today, money ? shownFinance : undefined))}>
                      <Download className="size-4" /> Excel
                    </Button>
                  </>
                )}
                {(view === 'kalendar' || view === 'rok') && <LayersControl layers={state.layers} onChange={setLayers} />}
                {/* The timeline has the most controls; a shorter search keeps them on one line on a laptop. */}
                <label className={cx('relative min-w-36 flex-1 sm:flex-none', view === 'rok' ? 'sm:w-36' : 'sm:w-56')}>
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-faint" />
                  <input className={cx(inputClass, 'pl-8')} type="search" value={filters.q} onChange={(e) => update({ filters: { ...filters, q: e.target.value } })} placeholder="Hledat…" aria-label="Hledat" />
                </label>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
              Nemám přístup k datům: {error}. Pokud se to děje všem, zkontroluj, že jsou ve Firebase nasazená pravidla z <code>firestore.rules</code>.
            </div>
          )}

          {view === 'nastaveni' ? (
            <SettingsView key={JSON.stringify(lists)} lists={lists} templates={templates} akce={allAkce} person={person} year={year} access={access} money={money} />
          ) : view === 'marketing' || view === 'konkurence' ? (
            // One instance for both pages, so going between the plan and the competition does not read the spreadsheet again.
            <MarketingView person={person} only={view === 'konkurence' ? 'konkurence' : undefined} onCompetitors={openCompetitors} />
          ) : view === 'avengers' ? (
            access === null ? (
              <Spinner />
            ) : !money ? (
              <div className="rounded-2xl bg-surface px-5 py-6 text-sm text-muted ring-1 ring-line">
                <p className="font-semibold text-ink">Avengers jsou jen pro lidi s přístupem k financím.</p>
                <p className="mt-1">Přístup přidává správce v Nastavení, v části „Kdo vidí peníze“.</p>
              </div>
            ) : (
              <AvengersView person={person} />
            )
          ) : loading && !error ? (
            <Spinner />
          ) : view === 'dashboard' ? (
            <>
              <EvaluationAlert pending={pending} onOpen={openAkce} />
              {access === null || (money && metricsLive.data === null && !metricsLive.error) ? (
                <Spinner />
              ) : !money ? (
                <div className="rounded-2xl bg-surface px-5 py-6 text-sm text-muted ring-1 ring-line">
                  <p className="font-semibold text-ink">Dashboard je jen pro lidi s přístupem k financím.</p>
                  <p className="mt-1">Přístup přidává správce v Nastavení, v části „Kdo vidí peníze“.</p>
                </div>
              ) : metricsLive.error ? (
                <div className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">Data pro dashboard se nepodařilo načíst: {metricsLive.error}</div>
              ) : metricsLive.data && (
                <Dashboard
                  metrics={metricsLive.data}
                  akce={allAkce}
                  finance={finance}
                  auto={auto}
                  pending={pendingIds}
                  dash={state.dash}
                  onDash={(patch) => update({ dash: { ...state.dash, ...patch } })}
                  onOpenAkce={openAkce}
                />
              )}
            </>
          ) : view === 'report' ? (
            access === null || (money && metricsLive.data === null && !metricsLive.error) ? (
              <Spinner />
            ) : !money ? (
              <div className="rounded-2xl bg-surface px-5 py-6 text-sm text-muted ring-1 ring-line">
                <p className="font-semibold text-ink">Report je jen pro lidi s přístupem k financím.</p>
                <p className="mt-1">Přístup přidává správce v Nastavení, v části „Kdo vidí peníze“.</p>
              </div>
            ) : metricsLive.error ? (
              <div className="rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">Data pro report se nepodařilo načíst: {metricsLive.error}</div>
            ) : metricsLive.data && (
              <Report
                metrics={metricsLive.data}
                akce={allAkce}
                finance={finance}
                auto={auto}
                pending={pendingIds}
                templates={templates}
                lists={lists}
                person={person}
                dash={state.dash}
                onDash={(patch) => update({ dash: { ...state.dash, ...patch } })}
                onOpenAkce={openAkce}
              />
            )
          ) : (
            <>
              {allPubs.length === 0 && allAkce.length === 0 && !error && (
                <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-accent-soft px-5 py-4 text-sm text-ink">
                  <Logo />
                  <span className="flex-1">Plán je zatím prázdný. Začni importem dat ze staré appky a doplněním významných dnů.</span>
                  <Button variant="primary" onClick={() => update({ view: 'nastaveni' })}>Otevřít nastavení</Button>
                </div>
              )}
              <EvaluationAlert pending={pending} onOpen={openAkce} />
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
                    onEdit={edit}
                    onNew={(d) => newPublikace(d)}
                    onMove={move}
                    onLegend={legendClick}
                    activeLegend={state.colors === 'kanal' ? filters.channels : state.colors === 'znacka' ? filters.brands : []}
                    layers={state.layers}
                    overlay={overlay}
                    onOpenMarketing={openMarketing}
                  />
                  <Agenda
                    className="max-md:order-first 2xl:sticky 2xl:top-6 2xl:max-h-[calc(100vh-3rem)] 2xl:overflow-y-auto 2xl:pr-1"
                    today={today}
                    publikace={agendaPubs}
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
                  items={timelineItems(mode === 'publikace' ? 'publikace' : 'akce', groupKey, fa, fp, akceById, today, lists)}
                  groupOrder={groupOrder(mode === 'publikace' ? 'publikace' : 'akce', groupKey, fa, fp, lists, akceById)}
                  groupHue={(g) => groupHue(groupKey, g)}
                  significant={fa.filter((a) => a.type === SIGNIFICANT_DAY)}
                  compact={mode === 'publikace'}
                  emptyText={groupKey === 'prodejna' ? 'V tomto roce zatím nic není přiřazené ke konkrétní prodejně. Prodejny vybereš ve formuláři publikace nebo akce.' : undefined}
                  onOpen={open}
                  layers={state.layers}
                  overlay={overlay}
                  onOpenMarketing={openMarketing}
                />
              )}
              {view === 'seznam' && (
                <ListView year={year} today={today} rows={listRows(mode, fa, fp)} akceById={akceById} allDomains={lists.domains} allStores={lists.stores} finance={money ? shownFinance : undefined} pending={pendingIds} onOpen={open} onEdit={edit} />
              )}
            </>
          )}
        </main>
      </div>

      {dialog?.kind === 'view' && (() => {
        const item = dialog.target === 'akce' ? akceById.get(dialog.id) : findPublikace(dialog.id)
        if (!item) return null
        return (
          <ItemDetail
            key={dialog.key}
            target={dialog.target === 'akce' ? { kind: 'akce', item: item as Akce } : { kind: 'publikace', item: item as Publikace }}
            lists={lists}
            today={today}
            akceById={akceById}
            publikace={allPubs}
            onEdit={() => edit(dialog.target, dialog.id)}
            onOpen={open}
            onClose={closeDialog}
          />
        )
      })()}
      {dialog?.kind === 'p' && (
        <PublikaceModal
          key={dialog.key}
          draft={dialog.draft}
          lists={lists}
          templates={templates}
          templateId={dialog.templateId}
          akce={allAkce}
          person={person}
          today={today}
          onClose={closeDialog}
          onDuplicate={(draft) => setDialog({ kind: 'p', draft, key: ++dialogKey })}
          onOpenAkce={openAkce}
        />
      )}
      {dialog?.kind === 'a' && (
        <AkceModal
          key={dialog.key}
          draft={dialog.draft}
          lists={lists}
          publikace={allPubs}
          person={person}
          today={today}
          finance={money ? finance.get(dialog.draft.id ?? '') ?? emptyFinance() : undefined}
          invoices={invoiceAdmin ? { invoices, usedElsewhere: invoicesUsedElsewhere(dialog.draft.id ?? '') } : undefined}
          auto={money ? counted.get(dialog.draft.id ?? '') : undefined}
          onClose={closeDialog}
          onOpenPublikace={openPublikace}
          onAddPublikace={(akceId, a) => newPublikace(a.dateFrom, { dateTo: a.dateTo, domains: a.domains, stores: a.stores, akceId })}
        />
      )}
    </div>
  )
}

function listRows(mode: Mode, akce: Akce[], pubs: Publikace[]): Row[] {
  return [
    ...(mode !== 'publikace' ? akce.map((item): Row => ({ kind: 'akce', item })) : []),
    ...(mode !== 'akce' ? pubs.map((item): Row => ({ kind: 'publikace', item })) : []),
  ]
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

const MONEY_COLUMNS = ['Náklady Brand', 'Náklady Performance', 'Náklady přímé', 'Náklady vedlejší', 'Náklady celkem', 'Tržby bez DPH', 'Objednávky', 'Návštěvy', 'Zhlédnutí', 'PNO %', 'Vyhodnoceno']

/** Costs and results of a plan item as export cells; empty for publications and items without any. */
function moneyCells(f: Finance | undefined): (string | number)[] {
  if (!f) return MONEY_COLUMNS.map(() => '')
  const t = costTotals(f.costs)
  const pno = kpis(f).pno
  const { revenue, orders, sessions, views } = f.results
  return [t.Brand || '', t.Performance || '', t.direct || '', t.indirect || '', t.total || '', revenue ?? '', orders ?? '', sessions ?? '', views ?? '', pno === null ? '' : (pno * 100).toFixed(1).replace('.', ','), f.evaluated ? 'ano' : f.skipped ? 'nevyhodnocuje se' : '']
}

function exportCsv(rows: Row[], year: number, akceById: Map<string, Akce>, lists: Lists, today: ISODate, finance?: Map<string, Finance>) {
  const header = ['Záznam', 'Stav', 'Název', 'Od', 'Do', 'Typ / kanály', 'Domény', 'Prodejny', 'Akce', 'Dárek / benefit', 'Popis / info', 'Basecamp', 'Soupis produktů', 'Rodný list', 'Grafika', 'SMS', ...(finance ? MONEY_COLUMNS : [])]
  const body = groupByMonth(rows, year).flatMap(([, rs]) => rs).map((r) => {
    const i = r.item
    return [
      r.kind === 'akce' ? 'Roční plán' : 'Publikace',
      STATUS[statusOf(i, today)].label,
      i.name,
      formatDate(i.dateFrom),
      formatDate(i.dateTo),
      r.kind === 'akce' ? r.item.type : r.item.channels.join(', '),
      domainSummary(i.domains, lists.domains),
      storeSummary(i.stores, lists.stores),
      r.kind === 'publikace' && r.item.akceId ? akceById.get(r.item.akceId)?.name ?? '' : '',
      r.kind === 'akce' ? r.item.benefit : '',
      r.kind === 'akce' ? r.item.info : r.item.description,
      i.links.basecamp, i.links.products, i.links.birthSheet, i.links.graphics, i.links.sms,
      ...(finance ? moneyCells(r.kind === 'akce' ? finance.get(i.id) : undefined) : []),
    ]
  })
  download(`publikacni-plan-${year}.csv`, toCsv([header, ...body]))
}
