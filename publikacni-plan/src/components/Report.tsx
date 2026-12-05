import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, CircleCheck, Hourglass, Minus, Printer, TriangleAlert, Trophy } from 'lucide-react'
import { Fragment, type ReactNode, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { saveReportNotes, usePublikace, useReportNotes } from '../data/store'
import { formatDate, formatRange, type ISODate, todayISO, weekday, WEEKDAYS } from '../lib/dates'
import { type AutoResults, change, type Finance, formatCount, formatMoney, formatPercent } from '../lib/finance'
import { domainSummary, personLine } from '../lib/format'
import {
  CHANNEL_SECTIONS, channelCoverage, channelGaps, channelMarkets, type ChannelStat, channelTree, compare, compareDays, type Comparison, type CostLine, costLines, formatDelta,
  formatShortCount, formatShortMoney, type Metrics, month0Of, monthEnd, monthsOf, type Mtd, mtd, type Scope, scopesOf, shiftMonth, type Totals, yearBefore, yearOfMonth,
} from '../lib/metrics'
import { type Akce, type Lists, type Person, STATUS, statusOf, type Template } from '../lib/model'
import {
  type Bridge, type CampaignRow, campaignRows, type CostPlan, costPlan, emptyNotes, extremes, type MarketRow, marketRows, marketsWithoutPlan, monthLabel, monthTotals, newlyMeasured,
  NOTE_FIELDS, OTHER_TEAM, planGap, type PlanPair, plannedPno, planWords, pnoRanking, pointWords, type PublicationCount, publicationCounts, type ReportNotes, reportNotesId,
  reportPeriod, revenueBridge, revenuePlan, signedMoney, trendMonths, type Variance, verdict, yearWords,
} from '../lib/report'
import { type ViewState } from '../lib/urlState'
import { BarCell, Legend, LineChart, type LineSeries, MixBars, SplitBar } from './charts'
import { BulletChart, type BulletRow, Sparkline, Waterfall, type WaterfallStep } from './reportCharts'
import './report.css'
import { Button, cx, HelpDot, inputClass, useToast } from './ui'

type Dash = ViewState['dash']

interface Props {
  metrics: Metrics
  akce: Akce[]
  finance: Map<string, Finance>
  /** What the daily numbers say about campaigns; shown where nobody typed a result. */
  auto: Map<string, AutoResults>
  /** Campaigns waiting for an evaluation. */
  pending: Set<string>
  templates: Template[]
  lists: Lists
  person: Person
  /** The report shares the month and the markets with the dashboard. */
  dash: Dash
  onDash: (patch: Partial<Dash>) => void
  onOpenAkce: (id: string) => void
}

const THIS_YEAR = 'var(--viz-1)'
const LAST_YEAR = 'var(--faint)'
const PLAN = 'var(--muted)'
const BRAND = 'var(--viz-2)'
const PERFORMANCE = 'var(--viz-3)'
// Sections of channels wear the colours they have on the dashboard.
const SECTION_COLORS = [PERFORMANCE, BRAND, THIS_YEAR, 'var(--viz-4)']
const sectionColor = (section: string): string => SECTION_COLORS[CHANNEL_SECTIONS.indexOf(section)] ?? THIS_YEAR

// A phone has room for every other month under a chart of thirteen. Paper keeps what the screen had, because a chart
// is not drawn again for print.
const narrowScreen = () => window.matchMedia('(max-width: 639px)')
const onNarrowScreen = (changed: () => void) => {
  const query = narrowScreen()
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}
let wasNarrow = false
const isNarrowScreen = () => {
  if (!window.matchMedia('print').matches) wasNarrow = narrowScreen().matches
  return wasNarrow
}
const useNarrowScreen = () => useSyncExternalStore(onNarrowScreen, isNarrowScreen)

const shortMonth = (m: string) => `${month0Of(m) + 1}/${String(yearOfMonth(m)).slice(2)}`
const thousands = (v: number | null) => (v === null ? '–' : Math.round(v / 1000).toLocaleString('cs-CZ'))
const whole = (v: number | null) => (v === null ? null : Math.round(v))
const axisMoney = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString('cs-CZ')} mil.` : v >= 1e3 ? `${(v / 1e3).toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} tis.` : v.toLocaleString('cs-CZ'))

export function Report(props: Props) {
  const { metrics } = props
  if (!metrics.lastMonth || metrics.months.length === 0) {
    return (
      <>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Report</h1>
        <div className="rounded-2xl bg-surface px-5 py-6 text-sm text-muted ring-1 ring-line">
          <p className="font-semibold text-ink">Data pro report zatím nejsou nahraná.</p>
          <p className="mt-1">Report se skládá ze stejných čísel jako dashboard. Jakmile se do něj nahrají, objeví se i tady.</p>
        </div>
      </>
    )
  }
  return <Body {...props} />
}

function Body({ metrics, akce, finance, auto, pending, templates, lists, person, dash, onDash, onOpenAkce }: Props) {
  const scopes = useMemo(() => scopesOf(metrics), [metrics])
  const scope = scopes.find((s) => s.id === dash.scope) ?? scopes[0]
  const period = useMemo(() => reportPeriod(metrics, scope, dash.month), [metrics, scope, dash.month])
  const { month, through } = period
  const running = through !== ''
  const label = monthLabel(month)
  const months = useMemo(() => [month], [month])
  const cmp = useMemo(
    () => (through ? compareDays(metrics, scope, `${month}-01`, through) : compare(metrics, scope, months)),
    [metrics, scope, month, through, months],
  )
  const run = useMemo(() => mtd(metrics, scope, month), [metrics, scope, month])
  // What runs over more months (the trend, the year so far) ends with the last whole month.
  const lastWhole = running ? metrics.lastMonth : month
  const trendOf = useMemo(() => trendMonths(lastWhole), [lastWhole])
  const trend = useMemo(() => monthTotals(metrics, scope, trendOf), [metrics, scope, trendOf])

  // A month still running has no settled set of markets yet: its costs are those of the whole selection, as on the dashboard.
  const costMarkets = running ? scope.markets : cmp.markets
  const lines = useMemo(() => costLines(metrics, costMarkets, scope.shared, months, scope.whole), [metrics, costMarkets, scope, months])
  const costs = useMemo(() => costPlan(lines), [lines])
  const adSpend = running ? (lines.some((l) => l.tag !== 'Ostatní') ? costs.total.actual : null) : cmp.now.ads
  const revPlan = revenuePlan(cmp.now)
  const withoutPlan = useMemo(() => marketsWithoutPlan(metrics, cmp.markets, months), [metrics, cmp, months])
  const pnoPlan = running ? null : plannedPno(costs.total.plan, revPlan, withoutPlan)
  const bridge = useMemo(() => (running ? null : revenueBridge(metrics, cmp.markets, months)), [running, metrics, cmp, months])
  const markets = useMemo(
    () => marketRows(scope, (one) => (through ? compareDays(metrics, one, `${month}-01`, through) : compare(metrics, one, months))),
    [scope, metrics, month, through, months],
  )

  // Channels: of the markets that have them in this month. The running month has them once the daily overview does.
  const channelsThrough = running && metrics.runningThrough.slice(0, 7) === month ? metrics.runningThrough : ''
  const channelSets = useMemo(() => {
    const available = channelMarkets(metrics)
    const inScope = scope.markets.filter((mk) => available.includes(mk))
    return { available, inScope, covered: running && !channelsThrough ? [] : channelCoverage(metrics, inScope, months) }
  }, [metrics, scope, months, running, channelsThrough])
  const tree = useMemo(() => channelTree(metrics, channelSets.covered, months, !running), [metrics, channelSets, months, running])

  const movers = useMemo(() => {
    if (running) return null
    if (scope.markets.length > 1) {
      const found = extremes(markets.filter((r) => !r.missing).map((r) => ({ name: r.market, now: r.cmp.now.revenue, before: r.cmp.before.revenue })))
      return found && { of: 'market' as const, ...found }
    }
    const before = tree && channelTree(metrics, channelSets.covered, months.map(yearBefore), false)
    const found = tree && before ? extremes(tree.sections.map((s) => ({ name: s.channel, now: s.revenue, before: before.sections.find((b) => b.channel === s.channel)?.revenue ?? null }))) : null
    return found && { of: 'group' as const, ...found }
  }, [running, scope, markets, tree, metrics, channelSets, months])

  const sentences = useMemo(() => verdict({
    period: label, through,
    revenue: cmp.now.revenue, revenueBefore: cmp.before.revenue, revenuePlan: revPlan, bridge,
    costs: adSpend, costsPlan: costs.total.plan, pno: cmp.now.pno, pnoPlan, pnoBefore: cmp.before.pno, movers,
  }), [label, through, cmp, revPlan, bridge, adSpend, costs, pnoPlan, movers])

  // The file a browser saves the PDF into is named after the page.
  useEffect(() => {
    const before = document.title
    document.title = `Marketingový report ${label} – ${scope.label}`
    return () => { document.title = before }
  }, [label, scope.label])

  // A market whose numbers come later than the others: the last month it has them for.
  const empty = !running && cmp.now.revenue === null
  const lastFilled = empty ? trendOf.findLast((_, i) => trend[i]?.revenue != null) ?? '' : ''
  const preliminary = !running && month > metrics.closedThrough
  const state = running ? `měsíc ještě běží, data k ${formatDate(through, false)}` : preliminary ? 'před účetní uzávěrkou' : 'účetně uzavřený'
  const next = shiftMonth(month, 1)

  return (
    <div className="report-root mx-auto max-w-[880px] space-y-4 print:max-w-none">
      <style>{'@page { size: A4 portrait; margin: 12mm 10mm 13mm; }'}</style>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <div className="flex items-center rounded-lg bg-surface ring-1 ring-line">
          <button type="button" disabled={month <= period.first} onClick={() => onDash({ month: shiftMonth(month, -1) })} className="rounded-l-lg p-1.5 text-muted hover:bg-raised hover:text-ink disabled:opacity-40" aria-label="Předchozí měsíc"><ChevronLeft className="size-5" /></button>
          <span className="min-w-32 border-x border-line px-2.5 py-1 text-center text-[13px] font-bold text-ink">{label}</span>
          {/* the last whole month is the report's default, so it stays out of the address */}
          <button type="button" disabled={month >= period.newest} onClick={() => onDash({ month: next === metrics.lastMonth ? '' : next })} className="rounded-r-lg p-1.5 text-muted hover:bg-raised hover:text-ink disabled:opacity-40" aria-label="Další měsíc"><ChevronRight className="size-5" /></button>
        </div>
        <select aria-label="Trh" className={cx(inputClass, 'w-full sm:w-64')} value={scope.id} onChange={(e) => onDash({ scope: e.target.value })}>
          {scopes.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        <Button variant="primary" className="ml-auto" onClick={() => window.print()}><Printer className="size-4" aria-hidden /> Vytisknout / uložit PDF</Button>
      </div>

      <article className="report-sheet rounded-2xl bg-surface p-4 shadow-panel ring-1 ring-line sm:p-8 lg:p-10 print:ring-0">
        <div className="@container space-y-8">
          <header>
            <p className="text-xs font-bold tracking-[0.08em] text-accent uppercase">Publikační plán</p>
            <h1 className="mt-1 font-display text-3xl leading-tight font-semibold tracking-tight text-ink @2xl:text-4xl">Marketingový report · {label}</h1>
            <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 border-t-2 border-accent pt-3 text-sm @md:grid-cols-3">
              {[['Trhy', scope.label], ['Data k', metrics.asOf ? formatDate(metrics.asOf) : '–'], ['Stav měsíce', state]].map(([name, value]) => (
                <div key={name}>
                  <dt className="text-[11px] font-bold tracking-[0.08em] text-faint uppercase">{name}</dt>
                  <dd className="font-semibold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-faint @2xl:hidden print:hidden">Report je stavěný na šířku papíru A4. Na telefonu jde širší tabulky posouvat do strany.</p>
            {empty && (
              <div role="status" className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-4 py-3 text-sm text-ink" style={{ background: 'color-mix(in oklab, var(--warn) 12%, var(--surface))' }}>
                <p className="flex min-w-0 flex-1 basis-64 items-start gap-2">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
                  <span>
                    <strong>Za {label} tu pro tento výběr zatím nejsou tržby ani objednávky.</strong>
                    {lastFilled ? ` Poslední měsíc s daty je ${monthLabel(lastFilled)}.` : ' Ve zdrojích nejsou ani za měsíce předtím.'}
                  </span>
                </p>
                {lastFilled && lastFilled !== month && <Button variant="ghost" className="print:hidden" onClick={() => onDash({ month: lastFilled })}>Ukázat {monthLabel(lastFilled)}</Button>}
              </div>
            )}
            {running && (
              <p role="status" className="mt-4 flex items-start gap-2 rounded-xl px-4 py-3 text-sm text-ink" style={{ background: 'color-mix(in oklab, var(--warn) 12%, var(--surface))' }}>
                <Hourglass className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
                <span>
                  <strong>Report je průběžný, {label} ještě běží.</strong> Tržby, objednávky a návštěvy jsou z denních dat (k {formatDate(through, false)}),
                  náklady jsou to, co je zatím zaúčtované nebo utracené v reklamních systémech. Celý report bude hotový po skončení měsíce.
                </span>
              </p>
            )}
          </header>

          <Summary
            cmp={cmp} label={label} through={through} run={run} adSpend={adSpend} costs={costs} revPlan={revPlan} pnoPlan={pnoPlan} withoutPlan={withoutPlan}
            trend={trend} trendOf={trendOf} sentences={sentences} scope={scope} preliminary={preliminary}
            newVisits={running ? [] : newlyMeasured(metrics, cmp.markets, months)}
          />
          <PlanSection metrics={metrics} scope={scope} label={label} through={through} run={run} revPlan={revPlan} costs={costs} lastWhole={lastWhole} />
          <BridgeSection bridge={bridge} month={month} running={running} hasLastYear={cmp.before.revenue !== null} />
          <ChannelsSection metrics={metrics} scope={scope} months={months} label={label} tree={tree} sets={channelSets} through={channelsThrough} running={running} />
          <CostsSection lines={lines} costs={costs} scope={scope} label={label} running={running} through={channelsThrough} trend={trend} trendOf={trendOf} />
          <MarketsSection rows={markets} total={cmp} label={label} running={running} />
          <CampaignsSection akce={akce} finance={finance} auto={auto} pending={pending} scope={scope} month={month} label={label} lists={lists} onOpen={onOpenAkce} />
          <PublicationsSection scope={scope} month={month} label={label} templates={templates} />
          <NotesSection key={reportNotesId(month, scope.id)} id={reportNotesId(month, scope.id)} person={person} />
          <Appendix metrics={metrics} run={run} label={label} month={month} trend={trend} trendOf={trendOf} />

          <p className="border-t border-line pt-3 text-xs text-faint">
            {scope.label} · {label} · data k {metrics.asOf ? formatDate(metrics.asOf) : '–'} · sestaveno {formatDate(todayISO())} v Publikačním plánu ze stejných čísel jako dashboard.
          </p>
        </div>
      </article>
    </div>
  )
}

// ---------- building blocks ----------

function Section({ title, note, children, className }: { title: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={cx('border-t border-line pt-6', className)}>
      <div className="report-lead mb-4">
        <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
        {note && <p className="mt-0.5 text-[13px] text-muted">{note}</p>}
      </div>
      {children}
    </section>
  )
}

function Sub({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="report-lead mb-2.5">
      <h3 className="text-sm font-semibold text-ink">{children}</h3>
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  )
}

function Notes({ children }: { children: ReactNode }) {
  return <ul className="mt-3 space-y-0.5 text-xs text-muted empty:hidden">{children}</ul>
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>
}

type Good = 'up' | 'down' | 'none'
const toneOf = (direction: Variance['direction'], good: Good) =>
  good === 'none' || direction === 'flat' ? 'text-muted' : (direction === 'up') === (good === 'up') ? 'text-ok' : 'text-danger'

function Arrow({ direction, className }: { direction: Variance['direction']; className: string }) {
  const Icon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus
  return <Icon className={className} aria-hidden />
}

/**
 * A comparison in words with an arrow, and in brackets the number it is compared with. Colour only adds to the words,
 * and only where a direction is good or bad. `missing`: what to say when there is nothing to compare with.
 */
function Versus({ v, good = 'up', missing, children }: { v: Variance | null; good?: Good; missing: string; children?: ReactNode }) {
  if (!v) return <span className="block text-faint">– {missing}</span>
  return (
    <span className="block">
      <span className={cx('font-semibold', toneOf(v.direction, good))}>
        <Arrow direction={v.direction} className="mr-0.5 -mt-0.5 inline size-3.5" />{v.text}
      </span>
      {children && <span className="text-muted"> ({children})</span>}
    </span>
  )
}

/** Change against the year before for a table cell: an arrow and the signed number. */
function Delta({ diff, good = 'up' }: { diff: number | null; good?: Good }) {
  if (diff === null) return <span className="text-faint">–</span>
  const direction = diff > 0.0005 ? 'up' : diff < -0.0005 ? 'down' : 'flat'
  return (
    <span className={cx('inline-flex items-center gap-0.5 font-semibold whitespace-nowrap tabular-nums', toneOf(direction, good))}>
      <Arrow direction={direction} className="size-3.5 shrink-0" />{formatDelta(diff)}
    </span>
  )
}

const th = 'px-2 py-2 text-right font-semibold whitespace-nowrap'
const thLeft = 'py-2 pr-3 text-left font-semibold'
const td = 'px-2 py-1.5 text-right text-ink tabular-nums'

function Table({ children, minWidth }: { children: ReactNode; minWidth: string }) {
  return (
    <div className="report-scroll -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <table className={cx('w-full text-[13px]', minWidth)}>{children}</table>
    </div>
  )
}

// ---------- summary ----------

const VISITS_HELP = 'Odhad všech návštěv z Power BI: měřené návštěvy vynásobené koeficientem souhlasu s cookies. Trhy mimo Růžový Slon CZ a SK ho nemají, u nich jsou to měřené návštěvy.'

interface Card {
  key: string
  label: string
  help?: string
  value: string
  /** Full value for the title attribute, when the tile shows a shortened one. */
  exact?: string
  versus: ReactNode
  values: (number | null)[]
  format: (v: number | null) => string
}

interface SummaryProps {
  cmp: Comparison
  label: string
  through: ISODate | ''
  run: Mtd | null
  adSpend: number | null
  costs: CostPlan
  revPlan: PlanPair | null
  pnoPlan: number | null
  withoutPlan: string[]
  trend: (Totals | null)[]
  trendOf: string[]
  sentences: string[]
  scope: Scope
  preliminary: boolean
  newVisits: string[]
}

function Summary({ cmp, label, through, run, adSpend, costs, revPlan, pnoPlan, withoutPlan, trend, trendOf, sentences, scope, preliminary, newVisits }: SummaryProps) {
  const { now, before } = cmp
  const running = through !== ''
  const of = (key: keyof Totals) => trend.map((t) => t?.[key] ?? null)
  const labels = trendOf.map(monthLabel)
  const yearMissing = running ? 's loňskem až za celý měsíc' : 'loňské číslo není'
  const money = (v: number | null) => formatMoney(whole(v))
  const revenue: Card = {
    key: 'revenue', label: running ? `Tržby bez DPH k ${formatDate(through, false)}` : 'Tržby bez DPH', value: formatShortMoney(now.revenue), exact: formatMoney(now.revenue),
    values: of('revenue'), format: formatShortMoney,
    versus: (
      <>
        <Versus v={revPlan && planWords(revPlan.actual, revPlan.plan)} missing="plán tržeb není">{running ? 'plán na ty dny ' : ''}{formatShortMoney(revPlan?.plan ?? null)}</Versus>
        <Versus v={yearWords(now.revenue, before.revenue)} missing="loňské číslo není">{running ? 'stejné dny v týdnu ' : ''}{formatShortMoney(before.revenue)}</Versus>
      </>
    ),
  }
  const cards: Card[] = [
    {
      key: 'orders', label: 'Objednávky', value: formatCount(now.orders), values: of('orders'), format: formatCount,
      versus: <Versus v={yearWords(now.orders, before.orders)} missing={yearMissing}>{formatCount(before.orders)}</Versus>,
    },
    {
      key: 'sessions', label: 'Návštěvy', help: VISITS_HELP, value: formatShortCount(now.sessions), exact: formatCount(now.sessions), values: of('sessions'), format: formatShortCount,
      versus: <Versus v={yearWords(now.sessions, before.sessions)} missing={yearMissing}>{formatShortCount(before.sessions)}</Versus>,
    },
    {
      key: 'conversion', label: 'Konverze', help: 'Objednávky děleno návštěvami.', value: formatPercent(now.conversion, 2), values: of('conversion'), format: (v) => formatPercent(v, 2),
      versus: <Versus v={pointWords(now.conversion, before.conversion, 'year', 2)} missing={yearMissing}>{formatPercent(before.conversion, 2)}</Versus>,
    },
    {
      key: 'aov', label: 'Průměrná objednávka', help: 'Tržby děleno objednávkami.', value: money(now.aov), values: of('aov'), format: money,
      versus: <Versus v={yearWords(now.aov, before.aov)} missing={yearMissing}>{money(before.aov)}</Versus>,
    },
    {
      key: 'ads', label: running ? 'Náklady na marketing zatím' : 'Náklady na marketing', help: 'Brand + Performance z finančního plánu marketingu, bez mezd, externistů a IT. Na dashboardu se jmenují Náklady na reklamu.',
      value: formatShortMoney(adSpend), exact: formatMoney(adSpend), values: of('ads'), format: formatShortMoney,
      versus: running ? (
        <span className="block text-muted">
          {costs.total.plan !== null && adSpend !== null
            ? <><strong className="text-ink">{formatPercent(adSpend / costs.total.plan, 0)}</strong> z plánu celého měsíce ({formatShortMoney(costs.total.plan)})</>
            : '– plán nákladů není'}
        </span>
      ) : (
        <>
          <Versus v={planWords(adSpend, costs.total.plan)} good="down" missing="plán nákladů není">{formatShortMoney(costs.total.plan)}</Versus>
          <Versus v={yearWords(adSpend, before.ads)} good="none" missing="loňské číslo není">{formatShortMoney(before.ads)}</Versus>
        </>
      ),
    },
    {
      key: 'pno', label: 'PNO', help: 'Náklady na marketing (Brand + Performance) děleno tržbami. Čím nižší, tím líp.', value: formatPercent(now.pno, 1), values: of('pno'), format: (v) => formatPercent(v, 1),
      versus: running ? <span className="block text-faint">– až za celý měsíc</span> : (
        <>
          <Versus v={pointWords(now.pno, pnoPlan, 'plan')} good="down" missing="plán PNO není">{formatPercent(pnoPlan, 1)}</Versus>
          <Versus v={pointWords(now.pno, before.pno, 'year')} good="down" missing="loňské číslo není">{formatPercent(before.pno, 1)}</Versus>
        </>
      ),
    },
  ]
  const span = `${labels[0]} – ${labels[labels.length - 1]}`
  return (
    <Section title="Shrnutí" note={`${label} proti plánu a proti ${running ? 'stejným dnům v týdnu loni' : 'stejnému měsíci loni'}`}>
      <div className="report-keep rounded-xl p-4 ring-1 ring-line @2xl:grid @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] @2xl:items-end @2xl:gap-8 @2xl:p-5">
        <div>
          <p className="text-[13px] font-semibold text-muted">{revenue.label}</p>
          <p className="mt-1 font-display text-5xl leading-none font-semibold tracking-tight text-ink @2xl:text-[56px]" title={revenue.exact}>{revenue.value}</p>
          <p className="mt-3 space-y-0.5 text-[13px]">{revenue.versus}</p>
        </div>
        <div className="mt-4 @2xl:mt-0">
          <Sparkline values={revenue.values} labels={labels} format={revenue.format} label="Tržby za posledních 13 měsíců" className="h-20" />
          <p className="mt-1 flex justify-between px-1.5 text-[11px] text-faint"><span>{shortMonth(trendOf[0])}</span><span>tržby po měsících</span><span>{shortMonth(trendOf[trendOf.length - 1])}</span></p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-3 @xs:grid-cols-2 @2xl:grid-cols-3">
        {cards.map((c) => (
          <div key={c.key} className="report-keep flex flex-col rounded-xl p-3.5 ring-1 ring-line">
            <p className="flex items-center gap-1 text-xs font-semibold text-muted">{c.label}{c.help && <span className="print:hidden"><HelpDot text={c.help} label={`${c.label}: jak se počítá`} /></span>}</p>
            <p className="mt-1 font-display text-2xl leading-tight font-semibold text-ink" title={c.exact}>{c.value}</p>
            <p className="mt-1 mb-2 space-y-0.5 text-xs">{c.versus}</p>
            <Sparkline values={c.values} labels={labels} format={c.format} label={`${c.label} za posledních 13 měsíců`} className="mt-auto h-9" />
          </div>
        ))}
      </div>
      <div className="report-keep mt-4 rounded-xl bg-accent-soft px-4 py-3.5 @2xl:px-5">
        <h3 className="text-xs font-bold tracking-[0.08em] text-accent uppercase">Jak měsíc dopadl</h3>
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink">{sentences.join(' ')}</p>
      </div>
      <Notes>
        <li>Křivka u každého čísla ukazuje posledních 13 celých měsíců ({span}), tečka je poslední z nich. Čísla za jednotlivé měsíce jsou v příloze.</li>
        <li>Shrnutí „Jak měsíc dopadl“ se skládá samo z čísel v tomto reportu.</li>
        {!running && <li>Plán mají ve zdrojích jen tržby a náklady. Objednávky, návštěvy, konverze a průměrná objednávka se proto srovnávají jen s loňskem.</li>}
        {running && <li>Loňské srovnání mají po dnech jen tržby. Objednávky, návštěvy, konverze, průměrná objednávka a PNO se s loňskem srovnají, až měsíc skončí.</li>}
        {running && <li>Den se započítá až dva dny po svém konci, do té doby k němu dobíhají faktury. I potom se ještě asi o 4 % zvedne.</li>}
        {cmp.missing.length > 0 && <li>{running ? 'Bez trhů, které denní čísla nemají' : 'Bez trhů, za které za tento měsíc zatím nejsou data'}: {cmp.missing.join(', ')}.</li>}
        {revPlan && withoutPlan.length > 0 && <li>Plnění plánu tržeb je jen za trhy, které plán mají. Bez plánu: {withoutPlan.join(', ')}.</li>}
        {!running && pnoPlan === null && costs.total.plan !== null && revPlan && withoutPlan.length > 0 && <li>PNO podle plánu nejde spočítat: plán nákladů je za celý výběr, plán tržeb jen za část trhů.</li>}
        {costs.source === 'mkt' && <li>Náklady se srovnávají s plánem marketingu (na dashboardu Plán MKT). Finanční plán je vedený jen za všechny e-shopy a celou firmu.</li>}
        {!scope.whole && scope.shared.length === 0 && <li>Náklady jsou jen ty, které má finanční plán přiřazené přímo k tomuto trhu. Společné náklady (rádio, dárky, externisté) jsou ve výběru „Všechny e-shopy“.</li>}
        {newVisits.length > 0 && before.sessions !== null && <li>Návštěvy za loňsko nemají: {newVisits.join(', ')}. Meziroční změna návštěv a konverze proto vychází o něco vyšší, než byla.</li>}
        {!running && now.revenue !== null && (before.revenue === null || before.orders === null || before.sessions === null) && <li>Kde je „loňské číslo není“, zdroje to číslo za stejný měsíc loni pro tento výběr nemají.</li>}
        {cmp.mixed && <li>U menších trhů jsou za první půlrok 2025 k dispozici jen tržby za zboží (bez služeb a dopravy), meziroční růst tržeb proto vychází o něco vyšší.</li>}
        {preliminary && <li>Měsíc je před účetní uzávěrkou, čísla se ještě můžou změnit.</li>}
        {running && run?.outlook != null && <li>Výhled na konec měsíce podle toho, jak se zatím plní denní plán: {formatShortMoney(run.outlook)} (plán měsíce {formatShortMoney(run.monthPlan)}).</li>}
      </Notes>
    </Section>
  )
}

// ---------- plan against actual ----------

/** How a number stands against its plan, as an icon with words. For costs of a month still running: how much of the month's plan is used. */
function PlanNote({ pair, kind, soFar = false }: { pair: PlanPair | null; kind: 'revenue' | 'cost'; soFar?: boolean }) {
  if (!pair) return <span className="text-faint">– plán není</span>
  if (soFar && kind === 'cost') return <span>zatím {formatPercent(pair.actual / pair.plan, 0)} plánu celého měsíce</span>
  const v = planWords(pair.actual, pair.plan)
  if (!v) return null
  const good = kind === 'revenue' ? v.direction !== 'down' : v.direction !== 'up'
  const Icon = good ? CircleCheck : TriangleAlert
  const gap = planGap(pair, kind, soFar)
  return (
    <span className="inline-flex items-start gap-1">
      <Icon className={cx('mt-0.5 size-3.5 shrink-0', good ? 'text-ok' : 'text-danger')} aria-hidden />
      <span><strong className={good ? 'text-ok' : 'text-danger'}>{v.text}{soFar && ' na ty dny'}</strong>{gap && `, ${gap}`}</span>
    </span>
  )
}

const pairOf = (side: { actual: number; plan: number | null }): PlanPair | null => (side.plan === null ? null : { actual: side.actual, plan: side.plan })

function planRows(revenue: PlanPair | null, revenueValue: number | null, costs: CostPlan, soFar: boolean): BulletRow[] {
  const cost = (key: string, name: string, side: CostPlan['total'], segments: BulletRow['segments'], indent = false): BulletRow => ({
    key, name, indent, segments, plan: side.plan, label: name,
    value: formatShortMoney(side.actual), planText: formatShortMoney(side.plan), note: <PlanNote pair={pairOf(side)} kind="cost" soFar={soFar} />,
  })
  const brand = { key: 'Brand', label: 'Brand', value: costs.brand.actual, color: BRAND }
  const performance = { key: 'Performance', label: 'Performance', value: costs.performance.actual, color: PERFORMANCE }
  return [
    {
      key: 'revenue', name: 'Tržby', label: soFar ? 'Tržby zatím' : 'Tržby', plan: revenue?.plan ?? null,
      segments: [{ key: 'revenue', label: 'Tržby', value: revenue?.actual ?? 0, color: THIS_YEAR }],
      value: formatShortMoney(revenue?.actual ?? revenueValue), planText: formatShortMoney(revenue?.plan ?? null), note: <PlanNote pair={revenue} kind="revenue" soFar={soFar} />,
    },
    cost('ads', soFar ? 'Náklady zatím' : 'Náklady na marketing', costs.total, [brand, performance]),
    cost('brand', 'z toho Brand', costs.brand, [brand], true),
    cost('performance', 'z toho Performance', costs.performance, [performance], true),
  ]
}

interface PlanProps {
  metrics: Metrics
  scope: Scope
  label: string
  through: ISODate | ''
  run: Mtd | null
  revPlan: PlanPair | null
  costs: CostPlan
  lastWhole: string
}

function PlanSection({ metrics, scope, label, through, run, revPlan, costs, lastWhole }: PlanProps) {
  const running = through !== ''
  const ytdMonths = useMemo(() => monthsOf(lastWhole, 'ytd'), [lastWhole])
  const ytd = useMemo(() => compare(metrics, scope, ytdMonths), [metrics, scope, ytdMonths])
  const ytdCosts = useMemo(() => costPlan(costLines(metrics, ytd.markets, scope.shared, ytdMonths, scope.whole)), [metrics, ytd, scope, ytdMonths])
  // The running month is held against the plan of the days it has behind it.
  const monthRevenue = running ? (run && run.planToDate ? { actual: run.revenue, plan: run.planToDate } : null) : revPlan
  const ytdLabel = ytdMonths.length > 1 ? `leden–${monthLabel(lastWhole)}` : monthLabel(lastWhole)
  const legend = [[THIS_YEAR, 'Tržby'], [BRAND, 'Brand'], [PERFORMANCE, 'Performance']]
  return (
    <Section title="Plnění plánu" note="Tržby a náklady na marketing proti plánu: za měsíc a od začátku roku">
      <ul className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
        {legend.map(([color, name]) => <li key={name} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: color }} /> {name}</li>)}
        <li className="flex items-center gap-1.5"><span className="h-3.5 w-0.5 rounded-full bg-ink" /> plán</li>
      </ul>
      <div className="space-y-6">
        <div className="report-keep">
          <Sub note={running ? `data k ${formatDate(through, false)}, měsíc ještě běží` : undefined}>Měsíc: {label}</Sub>
          <BulletChart label={`Plnění plánu za ${label}`} rows={planRows(monthRevenue, run?.revenue ?? null, costs, running)} />
        </div>
        <div className="report-keep">
          <Sub>Od začátku roku: {ytdLabel}</Sub>
          <BulletChart label={`Plnění plánu za ${ytdLabel}`} rows={planRows(revenuePlan(ytd.now), ytd.now.revenue, ytdCosts, false)} />
        </div>
      </div>
      <Notes>
        <li>Délka pruhu je podíl plánu, svislá čárka je plán. Pruh za čárkou znamená, že skutečnost plán přesáhla.</li>
        {ytd.missing.length > 0 && <li>Od začátku roku bez trhů, které nemají data za všechny měsíce: {ytd.missing.join(', ')}.</li>}
        {costs.source === 'fp' && <li>Plán nákladů = finanční plán na ten rok (na dashboardu Plán FP).</li>}
        {costs.source === 'mkt' && <li>Plán nákladů = plán marketingu (na dashboardu Plán MKT). Finanční plán je jen za všechny e-shopy a celou firmu.</li>}
        {costs.source === null && <li>Plán nákladů pro tento výběr a měsíc ve zdrojích není.</li>}
        {running && <li>U běžícího měsíce se tržby srovnávají s plánem na dny, které už proběhly. Náklady se srovnávají s plánem celého měsíce.</li>}
      </Notes>
    </Section>
  )
}

// ---------- where the change in revenue came from ----------

function BridgeSection({ bridge, month, running, hasLastYear }: { bridge: Bridge | null; month: string; running: boolean; hasLastYear: boolean }) {
  const title = 'Z čeho se složila změna tržeb'
  if (!bridge?.drivers) {
    return (
      <Section title={title}>
        <Empty>
          {running
            ? 'Rozklad změny tržeb je jen za celé měsíce. Loňské návštěvy a objednávky po dnech zdroje nemají.'
            : !hasLastYear || !bridge
              ? 'Tržby za stejný měsíc loni ve zdrojích nejsou, takže není s čím srovnávat.'
              : 'Změnu nejde rozložit: žádný trh z výběru nemá návštěvy a objednávky letos i loni.'}
        </Empty>
      </Section>
    )
  }
  const { before: b, now: n } = bridge.drivers
  const steps: WaterfallStep[] = [
    { key: 'sessions', label: 'Návštěvy', value: bridge.sessions, detail: `${formatShortCount(b.sessions)} → ${formatShortCount(n.sessions)} (${formatDelta(change(n.sessions, b.sessions))})` },
    { key: 'conversion', label: 'Konverze', value: bridge.conversion, detail: `${formatPercent(b.conversion, 2)} → ${formatPercent(n.conversion, 2)}` },
    { key: 'aov', label: 'Průměrná objednávka', value: bridge.aov, detail: `${formatMoney(whole(b.aov))} → ${formatMoney(whole(n.aov))}` },
    ...(bridge.unsplit.length > 0 ? [{ key: 'other', label: 'Trhy mimo rozklad', value: bridge.other, detail: bridge.unsplit.join(', ') }] : []),
  ]
  const total = bridge.now - bridge.before
  return (
    <Section title={title} note="Tržby = návštěvy × konverze × průměrná objednávka. Graf ukazuje, kolik korun která z nich proti loňsku přidala nebo ubrala.">
      <div className="report-keep">
        <Waterfall
          label="Rozklad meziroční změny tržeb" format={signedMoney} steps={steps}
          start={{ label: `Tržby ${monthLabel(yearBefore(month))}`, text: formatShortMoney(bridge.before) }}
          end={{ label: `Tržby ${monthLabel(month)}`, text: formatShortMoney(bridge.now) }}
        />
        <p className="mt-2 text-[13px] text-muted">
          Změna celkem <strong className="text-ink tabular-nums">{signedMoney(total)}</strong> ({formatDelta(change(bridge.now, bridge.before))}).
        </p>
      </div>
      <Notes>
        <li>Počítá se postupně v pevném pořadí: nejdřív návštěvy, pak konverze, nakonec průměrná objednávka. V jiném pořadí by se stejná změna rozdělila trochu jinak.</li>
        {bridge.unsplit.length > 0 && <li>Trhy mimo rozklad nemají návštěvy nebo objednávky letos nebo loni, proto je u nich jen změna tržeb jako celek. Návštěvy, konverze a průměrná objednávka v grafu jsou za ostatní trhy.</li>}
      </Notes>
    </Section>
  )
}

// ---------- channels ----------

interface ChannelsProps {
  metrics: Metrics
  scope: Scope
  months: string[]
  label: string
  tree: ReturnType<typeof channelTree>
  sets: { available: string[]; inScope: string[]; covered: string[] }
  /** Day the channels of a running month count through. */
  through: ISODate | ''
  running: boolean
}

function ChannelsSection({ metrics, scope, months, label, tree, sets, through, running }: ChannelsProps) {
  const byMarket = useMemo(
    () => (sets.covered.length > 1 ? sets.covered.flatMap((market) => {
      const one = channelTree(metrics, [market], months, !running)
      return one ? [{ market, tree: one }] : []
    }) : []),
    [metrics, sets, months, running],
  )
  const title = 'Kanály'
  if (sets.inScope.length === 0) {
    return <Section title={title}><Empty>Rozpad na kanály mají zdrojová data jen pro tyto trhy: {sets.available.join(', ') || 'zatím žádné'}. Pro tento výběr ho proto ukázat nejde.</Empty></Section>
  }
  if (!tree) {
    const have = [...new Set(metrics.channels.filter((c) => sets.inScope.includes(c.market)).map((c) => c.m))].sort()
    const span = have.length <= 3 ? have.map(monthLabel).join(', ') : `${monthLabel(have[0])} – ${monthLabel(have[have.length - 1])}`
    return (
      <Section title={title}>
        <Empty>
          {running && !through
            ? 'Rozpad na kanály za měsíc, který ještě běží, v denním přehledu trhů zatím není.'
            : `Za ${label} rozpad na kanály pro tento výběr ve zdrojích není, je jen za: ${span}. Tržby a návštěvy celkem jsou ve shrnutí.`}
        </Empty>
      </Section>
    )
  }
  const left = sets.inScope.filter((mk) => !sets.covered.includes(mk))
  const outside = scope.markets.filter((mk) => !sets.inScope.includes(mk))
  const who = sets.covered.length > 3 ? `${sets.covered.length} trhů: ${sets.covered.join(', ')}` : sets.covered.join(' + ')
  const whole = !running
  const gaps = channelGaps(metrics, sets.covered, months)
  const segments = (t: NonNullable<typeof tree>) => CHANNEL_SECTIONS.map((name) => ({ key: name, label: name, color: sectionColor(name), value: t.sections.find((s) => s.channel === name)?.sessions ?? 0 }))
  const max = Math.max(0, ...tree.sections.flatMap((s) => s.channels).map((c) => c.sessions))
  // Nine columns on a sheet 800 px wide: tighter cells than in the other tables.
  const head = 'px-1.5 py-2 text-right font-semibold whitespace-nowrap'
  const row = (c: ChannelStat, kind: 'section' | 'channel' | 'total', name: ReactNode) => {
    const strong = kind !== 'channel'
    const cell = cx('px-1.5 py-1.5 text-right text-ink tabular-nums', strong && 'font-semibold')
    return (
      <tr key={`${kind}|${c.channel}`} className={cx('align-top', kind === 'total' ? 'border-t border-line-strong' : 'border-b border-line', kind === 'section' && 'bg-raised/60')}>
        <th scope="row" className={cx('py-1.5 pr-2 text-left text-ink', strong ? 'font-semibold' : 'pl-[1.125rem] font-medium', kind === 'section' && 'pl-1.5')}>{name}</th>
        {kind === 'channel'
          ? <td className="px-1.5 py-1.5"><BarCell value={c.sessions} max={max} color={sectionColor(c.section)}>{formatCount(c.sessions)}</BarCell></td>
          : <td className={cell}>{formatCount(c.sessions)}</td>}
        <td className={cell}>{kind === 'total' ? '' : formatPercent(c.share, 1)}</td>
        {whole && <td className="px-1.5 py-1.5 text-right"><Delta diff={c.sessionsChange} /></td>}
        <td className={cell}>{formatCount(c.orders)}</td>
        <td className={cell}>{formatShortMoney(c.revenue)}</td>
        {whole && <td className="px-1.5 py-1.5 text-right"><Delta diff={c.revenueChange} /></td>}
        <td className={cell}>{c.cost > 0 ? formatShortMoney(c.cost) : '–'}</td>
        <td className={cell}>{formatPercent(c.pno, 1)}</td>
      </tr>
    )
  }
  return (
    <Section title={title} note={<>Tabulka je za: <strong className="text-ink">{who}</strong> · {through ? `${label}, data k ${formatDate(through, false)}` : label}</>}>
      <div className="report-keep mb-4">
        <Sub>Z čeho se skládají návštěvy</Sub>
        <MixBars
          label="Návštěvy podle skupin kanálů" format={formatCount}
          rows={[
            ...byMarket.map(({ market, tree: one }) => ({ key: market, label: market, total: formatCount(one.total.sessions), segments: segments(one) })),
            { key: '', label: byMarket.length ? 'Dohromady' : who, total: formatCount(tree.total.sessions), segments: segments(tree) },
          ]}
        />
      </div>
      <Table minWidth="min-w-[720px]">
        <thead className="text-xs text-muted">
          <tr className="border-b border-line">
            <th scope="col" className={thLeft}>Skupina a kanál</th>
            <th scope="col" className={head}>Návštěvy</th>
            <th scope="col" className={head}>Podíl</th>
            {whole && <th scope="col" className={head}>Meziročně</th>}
            <th scope="col" className={head}>Objednávky</th>
            <th scope="col" className={head}>Tržby</th>
            {whole && <th scope="col" className={head}>Meziročně</th>}
            <th scope="col" className={head}>Náklady</th>
            <th scope="col" className={head}>PNO</th>
          </tr>
        </thead>
        <tbody>
          {tree.sections.map((s) => (
            <Fragment key={s.channel}>
              {row(s, 'section', <span className="inline-flex items-baseline gap-1.5"><span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: sectionColor(s.channel) }} aria-hidden />{s.channel}</span>)}
              {s.channels.map((c) => row(c, 'channel', c.channel))}
            </Fragment>
          ))}
        </tbody>
        <tfoot>{row(tree.total, 'total', 'Celkem')}</tfoot>
      </Table>
      <Notes>
        {(left.length > 0 || outside.length > 0) && <li>Ostatní trhy z výběru rozpad na kanály za tento měsíc nemají: {[...left, ...outside].join(', ')}. Součet tabulky proto nesedí s tržbami ve shrnutí.</li>}
        {gaps.length > 0 && <li>Rozpad na kanály chybí za: {gaps.map(monthLabel).join(', ')}.</li>}
        <li>Podíl je z návštěv všech kanálů v tabulce. Tržby kanálu = tržby e-shopu rozdělené podle podílu kanálu v GA4.</li>
        {whole
          ? <li>Náklady v této tabulce = útrata v reklamních systémech (Google Ads, Sklik, srovnávače). Newsletter, SMS, sociální sítě a affiliate tu náklady nemají, proto u nich není ani PNO. Všechny náklady jsou v části Brand a Performance.</li>
          : <li>Měsíc ještě běží: čísla jsou z denního přehledu trhů a meziroční srovnání kanálů bude až za celý měsíc. Náklady = útrata z reklamních systémů, provize affiliate a rozesílky SMS.</li>}
        <li>Skupiny a pořadí kanálů jsou stejné jako v denním přehledu trhů. Brand organic = Google a Seznam organic brand dohromady.</li>
      </Notes>
    </Section>
  )
}

// ---------- Brand and Performance ----------

interface CostsProps {
  lines: CostLine[]
  costs: CostPlan
  scope: Scope
  label: string
  running: boolean
  through: ISODate | ''
  trend: (Totals | null)[]
  trendOf: string[]
}

function CostsSection({ lines, costs, scope, label, running, through, trend, trendOf }: CostsProps) {
  const title = 'Brand a Performance'
  const narrow = useNarrowScreen()
  const of = (tag: string) => lines.filter((l) => l.tag === tag)
  const planned = (l: CostLine) => (costs.source === 'fp' ? l.plan ?? 0 : costs.source === 'mkt' ? l.forecast : 0)
  const sum = (ls: CostLine[], pick: (l: CostLine) => number) => ls.reduce((a, l) => a + pick(l), 0)
  const series: LineSeries[] = [
    { key: 'Brand', label: 'Brand', color: BRAND, values: trend.map((t) => t?.brand ?? null) },
    { key: 'Performance', label: 'Performance', color: PERFORMANCE, values: trend.map((t) => t?.performance ?? null) },
  ]
  const hasTrend = series.some((s) => s.values.some((v) => v !== null))
  const span = `${monthLabel(trendOf[0])} – ${monthLabel(trendOf[trendOf.length - 1])}`
  const ads = lines.filter((l) => l.tag !== 'Ostatní')
  const row = (key: string, name: ReactNode, actual: number, plan: number, before: number, kind: 'tag' | 'line' | 'total' | 'other') => (
    <tr key={key} className={cx(kind === 'total' ? 'border-t border-line-strong' : 'border-b border-line', kind === 'tag' && 'bg-raised/60', kind === 'other' && 'text-muted')}>
      <th scope="row" className={cx('py-1.5 pr-3 text-left', kind === 'line' ? 'pl-[1.125rem] font-medium text-ink' : kind === 'other' ? 'font-medium' : 'font-semibold text-ink', kind === 'tag' && 'pl-1.5')}>{name}</th>
      <td className={cx(td, (kind === 'tag' || kind === 'total') && 'font-semibold', kind === 'other' && 'text-muted')}>{formatMoney(actual)}</td>
      {costs.source && <td className="px-2 py-1.5 text-right text-muted tabular-nums">{plan ? formatMoney(plan) : '–'}</td>}
      {costs.source && <td className="px-2 py-1.5 text-right text-muted tabular-nums">{plan ? formatPercent(actual / plan, 0) : '–'}</td>}
      <td className="px-2 py-1.5 text-right text-muted tabular-nums">{before ? formatMoney(before) : '–'}</td>
      {!running && <td className="px-2 py-1.5 text-right"><Delta diff={change(actual, before || null)} good="none" /></td>}
    </tr>
  )
  return (
    <Section title={title} note={`Náklady na marketing podle finančního plánu marketingu · ${running ? `${label}, měsíc ještě běží` : label}`}>
      {lines.length === 0 ? <Empty>Pro tento výběr a měsíc nejsou ve finančním plánu žádné náklady.</Empty> : (
        <>
          <div className="report-keep">
            <SplitBar
              label={running ? 'Rozdělení dosavadních nákladů' : 'Rozdělení nákladů na marketing'} format={formatShortMoney}
              segments={[{ key: 'Brand', label: 'Brand', value: costs.brand.actual, color: BRAND }, { key: 'Performance', label: 'Performance', value: costs.performance.actual, color: PERFORMANCE }]}
            />
          </div>
          <div className="mt-4">
            <Table minWidth="min-w-[600px]">
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className={thLeft}>Položka</th>
                  <th scope="col" className={th}>{running ? 'Zatím' : 'Skutečnost'}</th>
                  {costs.source && <th scope="col" className={th}>{running ? 'Plán měsíce' : 'Plán'}</th>}
                  {costs.source && <th scope="col" className={th}>Čerpání</th>}
                  <th scope="col" className={th}>{running ? 'Loni celý měsíc' : 'Loni'}</th>
                  {!running && <th scope="col" className={th}>Meziročně</th>}
                </tr>
              </thead>
              <tbody>
                {(['Brand', 'Performance'] as const).map((tag) => of(tag).length > 0 && (
                  <Fragment key={tag}>
                    {row(tag, <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: tag === 'Brand' ? BRAND : PERFORMANCE }} aria-hidden />{tag}</span>, sum(of(tag), (l) => l.actual), sum(of(tag), planned), sum(of(tag), (l) => l.before), 'tag')}
                    {of(tag).map((l) => row(`${tag}|${l.line}`, l.line, l.actual, planned(l), l.before, 'line'))}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                {row('total', 'Náklady na marketing celkem', sum(ads, (l) => l.actual), sum(ads, planned), sum(ads, (l) => l.before), 'total')}
                {of('Ostatní').length > 0 && row('other', 'Mimo reklamu', sum(of('Ostatní'), (l) => l.actual), sum(of('Ostatní'), planned), sum(of('Ostatní'), (l) => l.before), 'other')}
              </tfoot>
            </Table>
          </div>
        </>
      )}
      {hasTrend && (
        <div className="report-keep mt-6">
          <Sub note={`Náklady po měsících, ${span}`}>Brand a Performance za posledních 13 měsíců</Sub>
          <Legend series={series} />
          <div className="report-linechart mt-2">
            <LineChart
              series={series} labels={trendOf.map(monthLabel)} ticks={trendOf.map((m, i) => (narrow && i % 2 ? '' : shortMonth(m)))} format={formatShortMoney} axisFormat={axisMoney} height={200}
              label={`Náklady Brand a Performance po měsících, ${span}`}
            />
          </div>
          <Table minWidth="min-w-[720px]">
            <caption className="pb-1 text-left text-xs text-muted">Čísla z grafu, v tisících Kč</caption>
            <thead className="text-[11px] text-muted">
              <tr className="border-b border-line">
                <th scope="col" className="py-1 pr-2 text-left font-semibold">Měsíc</th>
                {trendOf.map((m) => <th key={m} scope="col" className="px-1 py-1 text-right font-semibold">{shortMonth(m)}</th>)}
              </tr>
            </thead>
            <tbody className="text-[11px]">
              {([['Brand', 'brand'], ['Performance', 'performance'], ['Celkem', 'ads']] as const).map(([name, key]) => (
                <tr key={key} className={key === 'ads' ? 'font-semibold' : 'border-b border-line'}>
                  <th scope="row" className="py-1 pr-2 text-left font-medium text-ink">{name}</th>
                  {trend.map((t, i) => <td key={trendOf[i]} className="px-1 py-1 text-right text-ink tabular-nums">{thousands(t?.[key] ?? null)}</td>)}
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
      <Notes>
        {running && <li>Zatím = schválené faktury z finančního plánu{through ? `, u reklamních systémů útrata k ${formatDate(through, false)}, když je vyšší` : ''}. TV, rádio a billboardy se objeví až s fakturou.</li>}
        {costs.source === 'fp' && <li>Plán = finanční plán na ten rok (na dashboardu Plán FP). Je vedený po účtech, ne po zemích, proto je jen u výběru za všechny e-shopy nebo celou firmu.</li>}
        {costs.source === 'mkt' && <li>Plán = plán marketingu ze stejné tabulky (na dashboardu Plán MKT).</li>}
        {costs.source === null && lines.length > 0 && <li>Plán nákladů pro tento výběr a měsíc ve zdrojích není, proto chybí sloupce Plán a Čerpání.</li>}
        <li>Štítky Brand a Performance jsou převzaté z finančního plánu marketingu. PNO se počítá jen z Brand + Performance.</li>
        {of('Ostatní').length > 0 && <li>Mimo reklamu: {of('Ostatní').map((l) => l.line).join(', ')}. Do nákladů na marketing ani do PNO se nepočítá.</li>}
        {!scope.whole && scope.shared.length === 0 && <li>U jednoho trhu jsou to jen náklady, které má finanční plán přiřazené přímo k němu.</li>}
      </Notes>
    </Section>
  )
}

// ---------- markets ----------

function MarketsSection({ rows, total, label, running }: { rows: MarketRow[]; total: Comparison; label: string; running: boolean }) {
  const max = Math.max(0, ...rows.map((r) => r.cmp.now.revenue ?? 0))
  const fulfilment = (t: Totals) => (t.target && t.targetRevenue !== null ? t.targetRevenue / t.target : null)
  const cells = (c: Comparison, strong: boolean, bar: boolean) => {
    const { now, before } = c
    const cell = cx(td, strong && 'font-semibold')
    return (
      <>
        {bar && now.revenue !== null
          ? <td className="px-2 py-1.5"><BarCell value={now.revenue} max={max}>{formatShortMoney(now.revenue)}</BarCell></td>
          : <td className={cell}>{formatShortMoney(now.revenue)}</td>}
        <td className="px-2 py-1.5 text-right"><Delta diff={change(now.revenue, before.revenue)} /></td>
        <td className={cell}>{formatPercent(fulfilment(now), 1)}</td>
        <td className={cell}>{formatCount(now.orders)}</td>
        <td className={cell}>{formatShortCount(now.sessions)}</td>
        <td className={cell}>{formatPercent(now.conversion, 2)}</td>
        <td className={cell}>{formatMoney(whole(now.aov))}</td>
      </>
    )
  }
  const missing = rows.filter((r) => r.missing).map((r) => r.market)
  const noPlan = rows.filter((r) => !r.missing && fulfilment(r.cmp.now) === null).map((r) => r.market)
  const noVisits = rows.filter((r) => !r.missing && r.cmp.now.sessions === null).map((r) => r.market)
  const noLastYear = rows.filter((r) => !r.missing && r.cmp.before.revenue === null).map((r) => r.market)
  return (
    <Section title="Trhy" note={`${label} · tržby bez DPH, ${running ? 'proti stejným dnům v týdnu loni' : 'proti stejnému měsíci loni'}`}>
      <Table minWidth="min-w-[700px]">
        <thead className="text-xs text-muted">
          <tr className="border-b border-line">
            <th scope="col" className={thLeft}>Trh</th>
            <th scope="col" className={th}>Tržby</th>
            <th scope="col" className={th}>Meziročně</th>
            <th scope="col" className={th}>Plnění plánu</th>
            <th scope="col" className={th}>Objednávky</th>
            <th scope="col" className={th}>Návštěvy</th>
            <th scope="col" className={th}>Konverze</th>
            <th scope="col" className={th}>Prům. objednávka</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.market} className="border-b border-line align-top">
              <th scope="row" className="py-1.5 pr-3 text-left font-medium whitespace-nowrap text-ink">{r.market}</th>
              {cells(r.cmp, false, true)}
            </tr>
          ))}
        </tbody>
        {rows.length > 1 && (
          <tfoot>
            <tr className="border-t border-line-strong">
              <th scope="row" className="py-1.5 pr-3 text-left font-semibold text-ink">Celkem</th>
              {cells(total, true, false)}
            </tr>
          </tfoot>
        )}
      </Table>
      <Notes>
        {rows.length > 1 && <li>Řádek Celkem jsou stejná čísla jako ve shrnutí: jen trhy, které mají za měsíc data.</li>}
        {running && <li>Plnění plánu = tržby proti plánu na dny, které už proběhly.</li>}
        {missing.length > 0 && <li>Bez dat za tento měsíc: {missing.join(', ')}.</li>}
        {noPlan.length > 0 && <li>Plán tržeb nemá: {noPlan.join(', ')}.</li>}
        {noVisits.length > 0 && <li>Návštěvy (a tím ani konverzi) zdroje nemají pro: {noVisits.join(', ')}.</li>}
        {noLastYear.length > 0 && <li>{running ? 'Loňské dny' : 'Loňský měsíc'} pro srovnání nemá: {noLastYear.join(', ')}.</li>}
      </Notes>
    </Section>
  )
}

// ---------- campaigns of the month ----------

interface CampaignsProps {
  akce: Akce[]
  finance: Map<string, Finance>
  auto: Map<string, AutoResults>
  pending: Set<string>
  scope: Scope
  month: string
  label: string
  lists: Lists
  onOpen: (id: string) => void
}

function CampaignsSection({ akce, finance, auto, pending, scope, month, label, lists, onOpen }: CampaignsProps) {
  const today = todayISO()
  const rows = useMemo(() => campaignRows(akce, finance, auto, scope, `${month}-01`, monthEnd(month)), [akce, finance, auto, scope, month])
  const ranking = useMemo(() => pnoRanking(rows), [rows])
  const filled = rows.filter((r) => r.filled)
  const waiting = rows.filter((r) => pending.has(r.akce.id))
  const counted = rows.some((r) => r.auto.length > 0)
  const best = new Set(ranking.best.map((r) => r.akce.id))
  const worst = new Set(ranking.worst.map((r) => r.akce.id))
  const state = (r: CampaignRow): ReactNode => {
    if (r.finance.evaluated) return <span className="inline-flex items-center gap-1 text-ok"><CircleCheck className="size-3.5 shrink-0" aria-hidden />Vyhodnoceno</span>
    if (r.finance.skipped) return 'Bez vyhodnocení'
    if (pending.has(r.akce.id)) return <span className="inline-flex items-center gap-1 text-accent"><Hourglass className="size-3.5 shrink-0" aria-hidden />Čeká na vyhodnocení</span>
    return STATUS[statusOf(r.akce, today)].label
  }
  const where = (r: CampaignRow) => domainSummary(r.akce.domains, lists.domains) || 'všechny trhy'
  const name = (r: CampaignRow) => <button type="button" onClick={() => onOpen(r.akce.id)} className="rounded text-left font-semibold text-ink hover:text-accent">{r.akce.name}</button>
  const dates = (r: CampaignRow) => `${r.akce.type} · ${formatRange(r.akce.dateFrom, r.akce.dateTo)}`
  const cost = (amount: number) => (amount > 0 ? formatShortMoney(amount) : '–')
  // Rows of three lines of text: a little more air than in the other tables.
  const cell = 'px-2 py-2 text-right text-ink tabular-nums'
  const podium = (title: string, Icon: typeof Trophy, tone: string, list: CampaignRow[]) => (
    <div className="report-keep rounded-xl p-3.5 ring-1 ring-line">
      <h3 className={cx('flex items-center gap-1.5 text-xs font-bold tracking-[0.06em] uppercase', tone)}><Icon className="size-3.5 shrink-0" aria-hidden />{title}</h3>
      <ol className="mt-2 space-y-1.5 text-[13px]">
        {list.map((r, i) => (
          <li key={r.akce.id} className="flex items-baseline gap-2">
            <span className="w-4 shrink-0 text-faint tabular-nums">{i + 1}.</span>
            <span className="min-w-0 flex-1 truncate font-medium text-ink">{r.akce.name}</span>
            <span className="shrink-0 text-muted tabular-nums">PNO <strong className="text-ink">{formatPercent(r.pno, 1)}</strong></span>
          </li>
        ))}
      </ol>
    </div>
  )
  return (
    <Section title="Kampaně měsíce" note={`Kampaně z ročního plánu s termínem v měsíci ${label}`}>
      {rows.length === 0 ? <Empty>V ročním plánu není pro tento výběr žádná kampaň s termínem v tomto měsíci.</Empty> : (
        <>
          {ranking.best.length > 0 && (
            <div className="mb-4 grid grid-cols-1 gap-3 @2xl:grid-cols-2">
              {podium('Nejlepší podle PNO', Trophy, 'text-ok', ranking.best)}
              {podium('Nejslabší podle PNO', TriangleAlert, 'text-warn', ranking.worst)}
            </div>
          )}
          {filled.length === 0 ? (
            <Table minWidth="min-w-[560px]">
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className={thLeft}>Kampaň</th>
                  <th scope="col" className={cx(thLeft, 'pl-2')}>Trhy</th>
                  <th scope="col" className={cx(thLeft, 'pl-2')}>Stav</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.akce.id} className="border-b border-line align-top last:border-0">
                    <th scope="row" className="py-1.5 pr-3 text-left">
                      {name(r)}
                      <span className="block text-xs font-normal text-muted">{dates(r)}</span>
                    </th>
                    <td className="px-2 py-1.5 text-muted">{where(r)}</td>
                    <td className="px-2 py-1.5 whitespace-nowrap text-muted">{state(r)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <Table minWidth="min-w-[700px]">
              <thead className="text-xs text-muted">
                <tr className="border-b border-line">
                  <th scope="col" className={thLeft}>Kampaň</th>
                  <th scope="col" className={th}>Brand</th>
                  <th scope="col" className={th}>Performance</th>
                  <th scope="col" className={th}>Náklady celkem</th>
                  <th scope="col" className={th}>Tržby</th>
                  <th scope="col" className={th}>Meziročně</th>
                  <th scope="col" className={th}>PNO</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.akce.id} className="border-b border-line align-top last:border-0">
                    <th scope="row" className="py-2 pr-3 text-left">
                      {name(r)}
                      <span className="block text-xs font-normal text-muted">{dates(r)} · {where(r)}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-normal text-muted">
                        <span>{state(r)}</span>
                        {best.has(r.akce.id) && <span className="inline-flex items-center gap-1 font-semibold text-ok"><Trophy className="size-3 shrink-0" aria-hidden />Nejlepší PNO</span>}
                        {worst.has(r.akce.id) && <span className="inline-flex items-center gap-1 font-semibold text-warn"><TriangleAlert className="size-3 shrink-0" aria-hidden />Nejslabší PNO</span>}
                      </span>
                    </th>
                    <td className={cell}>{cost(r.costs.Brand)}</td>
                    <td className={cell}>{cost(r.costs.Performance)}</td>
                    <td className={cx(cell, 'font-semibold')}>
                      {cost(r.costs.total)}
                      {r.costs.indirect > 0 && <span className="block text-[11px] font-normal text-muted">z toho vedlejší {formatShortMoney(r.costs.indirect)}</span>}
                    </td>
                    <td className={cell}>
                      {formatShortMoney(r.finance.results.revenue)}
                      {r.auto.includes('revenue') && <span className="block text-[11px] text-muted">z denních dat</span>}
                    </td>
                    <td className="px-2 py-2 text-right"><Delta diff={change(r.finance.results.revenue, r.revenueBefore)} /></td>
                    <td className={cx(cell, 'font-semibold')}>{formatPercent(r.pno, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </>
      )}
      {waiting.length > 0 && (
        <p className="report-keep mt-3 flex items-start gap-2 rounded-xl bg-accent-soft px-4 py-3 text-[13px] text-ink">
          <Hourglass className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
          <span><strong>Čeká na vyhodnocení ({waiting.length}):</strong> {waiting.map((r) => r.akce.name).join(', ')}.</span>
        </p>
      )}
      <Notes>
        {rows.length > 0 && filled.length === 0 && <li>Náklady ani výsledky zatím u žádné z těchto kampaní nejsou. Náklady se doplňují v detailu kampaně, tržby se dopočítají samy z denních dat. PNO a pořadí kampaní se tu objeví potom.</li>}
        {filled.length > 0 && filled.length < rows.length && <li>Kampaní v měsíci celkem {rows.length}, s náklady nebo výsledky {filled.length}. U ostatních je pomlčka, protože je nikdo nevyplnil.</li>}
        {filled.length > 0 && ranking.best.length === 0 && <li>Pořadí podle PNO se ukáže, až budou mít náklady i tržby aspoň dvě kampaně.</li>}
        {counted && <li>„Z denních dat“ = tržby celého e-shopu v zemích kampaně za její dny, ne jen prodeje přes kampaň. Meziročně se srovnávají se stejnými dny loni.</li>}
        {filled.some((r) => r.finance.results.revenue !== null && r.revenueBefore === null) && <li>Meziroční srovnání chybí tam, kde v plánu není loňská kampaň se zadanými tržbami.</li>}
        {filled.length > 0 && <li>PNO kampaně = její náklady děleno jejími tržbami. Čím nižší, tím líp.</li>}
      </Notes>
    </Section>
  )
}

// ---------- what went out in the publication plan ----------

function PublicationsSection({ scope, month, label, templates }: { scope: Scope; month: string; label: string; templates: Template[] }) {
  // The month before January is in the same load: a year of publications comes with the last months of the year before.
  const live = usePublikace(yearOfMonth(month), true)
  const counts = useMemo(() => (live.data ? publicationCounts(live.data, scope, month, templates) : null), [live.data, scope, month, templates])
  const before = monthLabel(shiftMonth(month, -1))
  const title = 'Co vyšlo v plánu'
  if (!counts) return <Section title={title}><Empty>{live.error ? `Publikace se nepodařilo načíst: ${live.error}` : 'Načítám publikace…'}</Empty></Section>
  const max = Math.max(0, ...counts.teams.flatMap((t) => t.channels).map((c) => Math.max(c.now, c.before)))
  const diff = (c: PublicationCount) => {
    const d = c.now - c.before
    return <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-muted"><Arrow direction={d > 0 ? 'up' : d < 0 ? 'down' : 'flat'} className="size-3.5 shrink-0" />{d === 0 ? 'stejně' : `o ${Math.abs(d)} ${d > 0 ? 'víc' : 'míň'}`}</span>
  }
  return (
    <Section title={title} note={`Publikace z publikačního plánu s termínem v měsíci ${label}, proti měsíci ${before}`}>
      {counts.now === 0 && counts.before === 0 ? <Empty>V publikačním plánu není pro tento výběr za {label} ani za {before} žádná publikace.</Empty> : (
        <>
          <p className="report-lead mb-3 flex flex-wrap items-baseline gap-x-2 text-sm text-ink">
            <span>Celkem <strong className="font-display text-2xl font-semibold tabular-nums">{counts.now}</strong> {counts.now >= 1 && counts.now <= 4 ? 'publikace' : 'publikací'}</span>
            <span className="text-muted">{counts.now === counts.before ? 'stejně jako' : `o ${Math.abs(counts.now - counts.before)} ${counts.now > counts.before ? 'víc' : 'míň'} než`} měsíc předtím ({before}: {counts.before})</span>
          </p>
          <Table minWidth="min-w-[480px]">
            <thead className="text-xs text-muted">
              <tr className="border-b border-line">
                <th scope="col" className={thLeft}>Tým a kanál</th>
                <th scope="col" className={th}>{label}</th>
                <th scope="col" className={th}>{before}</th>
                <th scope="col" className={th}>Změna</th>
              </tr>
            </thead>
            <tbody>
              {counts.teams.map((t) => (
                <Fragment key={t.name}>
                  <tr className="border-b border-line bg-raised/60">
                    <th scope="row" className="py-1.5 pr-3 pl-1.5 text-left font-semibold text-ink">{t.name}</th>
                    <td className={cx(td, 'font-semibold')}>{t.now}</td>
                    <td className={cx(td, 'text-muted')}>{t.before}</td>
                    <td className="px-2 py-1.5 text-right">{diff(t)}</td>
                  </tr>
                  {t.channels.map((c) => (
                    <tr key={c.name} className="border-b border-line align-top">
                      <th scope="row" className="py-1.5 pr-3 pl-[1.125rem] text-left font-medium text-ink">{c.name}</th>
                      <td className="px-2 py-1.5"><BarCell value={c.now} max={max}>{c.now}</BarCell></td>
                      <td className="px-2 py-1.5 text-right text-muted tabular-nums">{c.before}</td>
                      <td className="px-2 py-1.5 text-right">{diff(c)}</td>
                    </tr>
                  ))}
                </Fragment>
              ))}
            </tbody>
          </Table>
        </>
      )}
      <Notes>
        <li>Publikace s více kanály se počítá u každého z nich, v týmu a v součtu nahoře jen jednou. Součet kanálů proto může být vyšší než počet publikací.</li>
        <li>Kanál patří k týmu podle šablon publikací v Nastavení. Kanály, které žádná šablona nemá, jsou pod „{OTHER_TEAM}“.</li>
        {!scope.whole && <li>Počítají se publikace pro vybrané trhy a ty, které nemají trh určený.</li>}
      </Notes>
    </Section>
  )
}

// ---------- commentary ----------

const NOTE_LABELS: Record<(typeof NOTE_FIELDS)[number], [string, string]> = {
  what: ['Co se stalo', 'Hlavní události měsíce: kampaně, výpadky, změny na webu, počasí, konkurence…'],
  why: ['Proč', 'Co za čísly stojí. Co fungovalo, co ne a jak to víš.'],
  next: ['Co dál', 'Co z toho plyne na příští měsíc: co zopakovat, co změnit, co vyzkoušet.'],
}

function NotesSection({ id, person }: { id: string; person: Person }) {
  const toast = useToast()
  const live = useReportNotes(id, true)
  // null: nothing typed since the last save, the fields show what is stored
  const [draft, setDraft] = useState<ReportNotes | null>(null)
  const [saving, setSaving] = useState(false)
  const stored = live.data ?? emptyNotes()
  const shown = draft ?? stored
  const dirty = draft !== null && NOTE_FIELDS.some((k) => draft[k].trim() !== stored[k])
  const anything = NOTE_FIELDS.some((k) => shown[k].trim() !== '')
  const save = async () => {
    setSaving(true)
    try {
      await saveReportNotes(id, shown, person)
      setDraft(null)
      toast('Komentář je uložený')
    } catch (e) {
      toast(`Komentář se nepodařilo uložit: ${(e as Error).message}`, 'error')
    } finally {
      setSaving(false)
    }
  }
  const author = personLine('Naposledy uložil(a)', stored.updatedBy, stored.updatedAt)
  return (
    <Section
      title="Komentář a další kroky" className={anything ? undefined : 'print:hidden'}
      note={<><span className="print:hidden">Tvůj komentář k číslům. Uloží se k tomuto měsíci a výběru trhů a vytiskne se s reportem.</span>{author && <span className="hidden print:inline">{author}</span>}</>}
    >
      {live.error && <p className="mb-3 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">Komentář se nepodařilo načíst: {live.error}</p>}
      <div className="space-y-4">
        {NOTE_FIELDS.map((k) => (
          <div key={k} className={cx('report-keep', shown[k].trim() === '' && 'print:hidden')}>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-ink">{NOTE_LABELS[k][0]}</span>
              <textarea
                className={cx(inputClass, 'field-sizing-content min-h-20 resize-y leading-relaxed print:hidden')} rows={3} placeholder={NOTE_LABELS[k][1]} maxLength={5000}
                disabled={live.data === null} value={shown[k]} onChange={(e) => setDraft({ ...shown, [k]: e.target.value })}
              />
            </label>
            <p className="hidden text-sm leading-relaxed whitespace-pre-wrap text-ink print:block">{shown[k].trim()}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 print:hidden">
        <Button variant="primary" disabled={!dirty || saving} onClick={() => void save()}>{saving ? 'Ukládám…' : 'Uložit komentář'}</Button>
        {dirty ? <span className="text-xs font-semibold text-warn">Neuložené změny</span> : author && <span className="text-xs text-muted">{author}</span>}
      </div>
    </Section>
  )
}

// ---------- appendix ----------

const GLOSSARY: [string, string][] = [
  ['PNO', 'Podíl nákladů na obratu: kolik korun z každé stokoruny tržeb stál marketing. PNO 10 % znamená 10 Kč nákladů na 100 Kč tržeb. Čím nižší, tím líp.'],
  ['Konverze', 'Kolik návštěv ze sta skončilo objednávkou. Počítá se jako objednávky děleno návštěvami.'],
  ['Průměrná objednávka', 'Tržby bez DPH děleno počtem objednávek.'],
  ['Brand', 'Náklady, které budují značku a vyplatí se postupně: TV, rádio, billboardy, influenceři, PR, obsah.'],
  ['Performance', 'Náklady, které přivádějí návštěvy a objednávky hned: Google Ads, Sklik, srovnávače, affiliate, SMS, newsletter.'],
  ['p. b.', 'Procentní bod: rozdíl dvou procent. Když PNO klesne z 12 % na 10 %, je to o 2 p. b. míň.'],
  ['Meziročně', 'Proti stejnému měsíci loni, jen za trhy, které mají data v obou letech.'],
]

interface AppendixProps {
  metrics: Metrics
  run: Mtd | null
  label: string
  month: string
  trend: (Totals | null)[]
  trendOf: string[]
}

function Appendix({ metrics, run, label, month, trend, trendOf }: AppendixProps) {
  const since = metrics.days.reduce((a, d) => (d.d < a || a === '' ? d.d : a), '')
  const complete = run !== null && run.through === run.points.at(-1)?.d
  const series: LineSeries[] = run ? [
    { key: 'now', label: 'Letos', color: THIS_YEAR, primary: true, values: run.points.map((p) => p.revenue) },
    { key: 'plan', label: 'Plán', color: PLAN, dashed: true, values: run.points.map((p) => p.plan) },
    { key: 'before', label: 'Stejný den v týdnu loni', color: LAST_YEAR, values: run.points.map((p) => p.lastYear) },
  ] : []
  // Three tables side by side on paper: ten or eleven days each.
  const third = run ? Math.ceil(run.points.length / 3) : 0
  const blocks = run ? [run.points.slice(0, third), run.points.slice(third, 2 * third), run.points.slice(2 * third)].filter((b) => b.length > 0) : []
  return (
    <Section title="Příloha">
      <div>
        <Sub note={run ? `Tržby bez DPH po dnech, ${complete ? 'všechny dny měsíce' : `data k ${formatDate(run.through, false)}`}` : undefined}>Denní tržby: {label}</Sub>
        {!run ? <Empty>Denní čísla za tento měsíc pro tento výběr nejsou{since ? `, začínají ${formatDate(since)}` : ''}.</Empty> : (
          <>
            <div className="report-keep">
              <Legend series={series} />
              <div className="report-linechart mt-2">
                <LineChart
                  series={series} labels={run.points.map((p) => `${WEEKDAYS[weekday(p.d)]} ${formatDate(p.d, false)}`)}
                  ticks={run.points.map((p, i) => {
                    const n = Number(p.d.slice(8, 10))
                    return n % 5 === 0 || i === 0 ? String(n) : ''
                  })}
                  format={formatShortMoney} axisFormat={axisMoney} height={240} label={`Denní tržby za ${label}: letos, plán a stejné dny v týdnu loni`}
                />
              </div>
            </div>
            <p className="report-lead mt-3 mb-1 text-xs text-muted">Čísla z grafu, v tisících Kč</p>
            <div className="report-keep grid grid-cols-1 gap-x-6 gap-y-3 @2xl:grid-cols-3">
              {blocks.map((block, at) => (
                <table key={block[0].d} className="w-full self-start text-[11px]">
                  <thead className="text-muted">
                    <tr className="border-b border-line">
                      <th scope="col" className="py-1 pr-2 text-left font-semibold">Den</th>
                      <th scope="col" className="px-1 py-1 text-right font-semibold">Letos</th>
                      <th scope="col" className="px-1 py-1 text-right font-semibold">Plán</th>
                      <th scope="col" className="py-1 pl-1 text-right font-semibold">Loni</th>
                    </tr>
                  </thead>
                  <tbody>
                    {block.map((p) => (
                      <tr key={p.d} className="border-b border-line">
                        <th scope="row" className="py-0.5 pr-2 text-left font-medium whitespace-nowrap text-ink">{WEEKDAYS[weekday(p.d)]} {formatDate(p.d, false)}</th>
                        <td className="px-1 py-0.5 text-right text-ink tabular-nums">{thousands(p.revenue)}</td>
                        <td className="px-1 py-0.5 text-right text-muted tabular-nums">{thousands(p.plan)}</td>
                        <td className="py-0.5 pl-1 text-right text-muted tabular-nums">{thousands(p.lastYear)}</td>
                      </tr>
                    ))}
                  </tbody>
                  {at === blocks.length - 1 && (
                    <tfoot>
                      <tr className="font-semibold">
                        <th scope="row" className="py-1 pr-2 text-left text-ink">{complete ? 'Celkem' : `Do ${formatDate(run.through, false)}`}</th>
                        <td className="px-1 py-1 text-right text-ink tabular-nums">{thousands(run.revenue)}</td>
                        <td className="px-1 py-1 text-right text-ink tabular-nums">{thousands(run.planToDate)}</td>
                        <td className="py-1 pl-1 text-right text-ink tabular-nums">{thousands(run.lastYearToDate)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              ))}
            </div>
            <Notes>
              <li>Loni = stejný den v týdnu před rokem (o 364 dní dřív), aby se víkendy srovnávaly s víkendy.</li>
              <li>Den se započítá až dva dny po svém konci, do té doby k němu dobíhají faktury. Součet dnů proto může být o pár procent nižší než tržby měsíce ve shrnutí.</li>
              {run.missing.length > 0 && <li>Denní čísla nejsou pro: {run.missing.join(', ')}.</li>}
            </Notes>
          </>
        )}
      </div>

      <div className="report-keep mt-8">
        <Sub note={`${monthLabel(trendOf[0])} – ${monthLabel(trendOf[trendOf.length - 1])}; z těchto čísel jsou křivky ve shrnutí`}>Hlavní čísla za posledních 13 měsíců</Sub>
        <Table minWidth="min-w-[700px]">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th scope="col" className={thLeft}>Měsíc</th>
              <th scope="col" className={th}>Tržby</th>
              <th scope="col" className={th}>Objednávky</th>
              <th scope="col" className={th}>Návštěvy</th>
              <th scope="col" className={th}>Konverze</th>
              <th scope="col" className={th}>Prům. objednávka</th>
              <th scope="col" className={th}>Náklady</th>
              <th scope="col" className={th}>PNO</th>
            </tr>
          </thead>
          <tbody>
            {trendOf.map((m, i) => {
              const t = trend[i]
              const cell = cx('px-2 py-1 text-right text-ink tabular-nums', m === month && 'font-semibold')
              return (
                <tr key={m} className="border-b border-line last:border-0">
                  <th scope="row" className={cx('py-1 pr-3 text-left whitespace-nowrap text-ink', m === month ? 'font-semibold' : 'font-medium')}>{monthLabel(m)}</th>
                  <td className={cell}>{formatShortMoney(t?.revenue ?? null)}</td>
                  <td className={cell}>{formatCount(t?.orders ?? null)}</td>
                  <td className={cell}>{formatShortCount(t?.sessions ?? null)}</td>
                  <td className={cell}>{formatPercent(t?.conversion ?? null, 2)}</td>
                  <td className={cell}>{formatMoney(whole(t?.aov ?? null))}</td>
                  <td className={cell}>{formatShortMoney(t?.ads ?? null)}</td>
                  <td className={cell}>{formatPercent(t?.pno ?? null, 1)}</td>
                </tr>
              )
            })}
          </tbody>
        </Table>
        <Notes>
          <li>Každý měsíc je za trhy, které za něj mají data. Pomlčka znamená, že číslo ve zdrojích není.</li>
        </Notes>
      </div>

      <div className="report-keep mt-8 grid grid-cols-1 gap-x-10 gap-y-6 @2xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div>
          <Sub>Slovníček</Sub>
          <dl className="space-y-2 text-[13px]">
            {GLOSSARY.map(([term, text]) => (
              <div key={term} className="report-keep">
                <dt className="font-semibold text-ink">{term}</dt>
                <dd className="text-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <Sub>Odkud čísla jsou</Sub>
          <ul className="space-y-2 text-[13px] text-muted">
            {metrics.sources.map((s) => <li key={s.name}><strong className="text-ink">{s.name}</strong> ({s.range})</li>)}
            <li>Kampaně a publikace jsou z ročního a publikačního plánu v této appce.</li>
            <li>Jak se která čísla počítají, je dole na dashboardu v části „Odkud čísla jsou a jak se počítají“.</li>
          </ul>
        </div>
      </div>
    </Section>
  )
}
