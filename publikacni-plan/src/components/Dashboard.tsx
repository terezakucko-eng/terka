import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Minus, TriangleAlert } from 'lucide-react'
import { Fragment, useMemo, useState, type ReactNode } from 'react'
import { formatDate, formatRange, type ISODate, isISODate, MONTHS, overlaps, weekday, WEEKDAYS } from '../lib/dates'
import { type AutoResults, autoFields, change, costTotals, emptyFinance, type Finance, formatCount, formatMoney, formatPercent, isCampaign, isEmptyFinance, kpis, lastYearOf, withAuto } from '../lib/finance'
import {
  CHANNEL_SECTIONS, channelCoverage, channelGaps, channelMarkets, type ChannelStat, type ChannelTree, channelTree, compare, compareDays, type Comparison, costLines, DAILY_METRICS, dailySpan, dayRun, daySeries,
  formatDelta, formatPoints, formatShortCount, formatShortMoney, type MetricKey, METRICS, type Metrics, month0Of, monthEnd, monthsOf, type Mtd, mtd, pickDays,
  refreshState, type Scope, scopesOf, shiftMonth, type Span, type YearAlign, yearOfMonth, yearSeries,
} from '../lib/metrics'
import { type Akce } from '../lib/model'
import { type ViewState } from '../lib/urlState'
import { BarCell, Legend, LineChart, type LineSeries, MixBars, SplitBar } from './charts'
import { cx, HelpDot, inputClass, Segmented } from './ui'

type Dash = ViewState['dash']

interface Props {
  metrics: Metrics
  akce: Akce[]
  finance: Map<string, Finance>
  /** What the daily numbers say about campaigns; shown where nobody typed a result. */
  auto: Map<string, AutoResults>
  /** Campaigns waiting for an evaluation. */
  pending: Set<string>
  dash: Dash
  onDash: (patch: Partial<Dash>) => void
  onOpenAkce: (id: string) => void
}

const THIS_YEAR = 'var(--viz-1)'
const LAST_YEAR = 'var(--faint)'
const PLAN = 'var(--muted)'
const BRAND = 'var(--viz-2)'
const PERFORMANCE = 'var(--viz-3)'

const monthName = (m: string) => MONTHS[month0Of(m)]
const periodLabel = (m: string, span: Span) =>
  span === 'month' || month0Of(m) === 0 ? `${monthName(m)} ${yearOfMonth(m)}` : `leden–${monthName(m)} ${yearOfMonth(m)}`

export function Dashboard(props: Props) {
  const { metrics } = props
  if (!metrics.lastMonth || metrics.months.length === 0) {
    return (
      <>
        <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">Dashboard</h1>
        <div className="rounded-2xl bg-surface px-5 py-6 text-sm text-muted ring-1 ring-line">
          <p className="font-semibold text-ink">Data pro dashboard zatím nejsou nahraná.</p>
          <p className="mt-1">Čísla se do něj kopírují z reportingových tabulek (Power BI, finanční plán, Avengers). Po prvním nahrání se tu objeví.</p>
        </div>
      </>
    )
  }
  return <Body {...props} />
}

const dateTime = (ms: number) => new Date(ms).toLocaleString('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' })

function Body({ metrics, akce, finance, auto, pending, dash, onDash, onOpenAkce }: Props) {
  const [now] = useState(() => Date.now())
  const refresh = refreshState(metrics.status, now)
  const scopes = useMemo(() => scopesOf(metrics), [metrics])
  const scope = scopes.find((s) => s.id === dash.scope) ?? scopes[0]
  const [align, setAlign] = useState<YearAlign>('weekday')
  const first = useMemo(() => metrics.months.reduce((a, r) => (r.m < a ? r.m : a), metrics.lastMonth), [metrics])
  // Days are offered only to a selection that has them.
  const daily = useMemo(() => dailySpan(metrics, scope.markets), [metrics, scope])
  const last = metrics.lastMonth
  // The month that is still running exists in the daily numbers only; it is the newest thing to look at.
  const running = daily && daily.through.slice(0, 7) > last ? daily.through.slice(0, 7) : ''
  const span: Span = dash.span === 'ytd' ? 'ytd' : 'month'
  const newest = span === 'ytd' || !running ? last : running
  const month = dash.month && dash.month >= first && dash.month <= newest ? dash.month : newest
  const range = dash.span === 'range' && daily ? pickDays(dash.from, dash.to, daily, month) : null
  // One period for the whole page: whole months, or days out of the daily numbers.
  const dayFrom = range ? range.from : month === running && daily ? `${month}-01` : ''
  const dayTo = range ? range.to : month === running && daily ? daily.through : ''
  const byDays = dayFrom !== ''
  const label = range
    ? formatRange(range.from, range.to)
    : byDays ? `${monthName(month)} ${yearOfMonth(month)}, data k ${formatDate(dayTo, false)}` : periodLabel(month, span)
  const months = useMemo(() => (byDays ? [] : monthsOf(month, span)), [byDays, month, span])
  const cmp = useMemo(
    () => (byDays ? compareDays(metrics, scope, dayFrom, dayTo, align) : compare(metrics, scope, months)),
    [metrics, scope, byDays, dayFrom, dayTo, align, months],
  )
  // The chart by days: the picked days, otherwise the month the period ends with.
  const rangeFrom = range?.from ?? ''
  const rangeTo = range?.to ?? ''
  const run = useMemo(
    () => (rangeFrom ? dayRun(metrics, scope, rangeFrom, rangeTo, align) : mtd(metrics, scope, month, align)),
    [metrics, scope, rangeFrom, rangeTo, month, align],
  )
  const preliminary = months.filter((m) => m > metrics.closedThrough)
  const from = byDays ? dayFrom : `${months[0]}-01`
  const to = byDays ? dayTo : monthEnd(months[months.length - 1])
  const toLastMonth = () => onDash({ span: 'month', month: last })
  // The running month has channels and ad spend of its own, counted through a day the source names.
  const soFar = byDays && !range
  const channelsSoFar = soFar && metrics.runningThrough.slice(0, 7) === month ? metrics.runningThrough : ''

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight text-ink sm:text-4xl">Dashboard</h1>
          <p className="mt-1.5 text-sm text-muted">
            {metrics.asOf && <>Data k {formatDate(metrics.asOf)}</>}
            {metrics.closedThrough && <> · účetně uzavřeno do: {monthName(metrics.closedThrough)} {yearOfMonth(metrics.closedThrough)}</>}
          </p>
          {range && daily && <p className="mt-0.5 text-xs text-muted">Denní čísla jsou za {formatRange(daily.from, daily.through)}, z nich jde vybírat.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto sm:justify-end">
          <select aria-label="Trh" className={cx(inputClass, 'w-full sm:w-64')} value={scope.id} onChange={(e) => onDash({ scope: e.target.value })}>
            {scopes.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          {range && daily ? (
            <div className="flex items-center gap-1 rounded-lg bg-surface px-1.5 ring-1 ring-line">
              <input
                type="date" aria-label="Od" className={dateClass} value={range.from} min={daily.from} max={range.to}
                onChange={(e) => { if (isISODate(e.target.value)) onDash({ from: e.target.value }) }}
              />
              <span className="text-muted" aria-hidden>–</span>
              <input
                type="date" aria-label="Do" className={dateClass} value={range.to} min={range.from} max={daily.through}
                onChange={(e) => { if (isISODate(e.target.value)) onDash({ to: e.target.value }) }}
              />
            </div>
          ) : (
            <div className="flex items-center rounded-lg bg-surface ring-1 ring-line">
              <button type="button" disabled={month <= first} onClick={() => onDash({ month: shiftMonth(month, -1) })} className="rounded-l-lg p-1.5 text-muted hover:bg-raised hover:text-ink disabled:opacity-40" aria-label="Předchozí měsíc"><ChevronLeft className="size-5" /></button>
              <span className="min-w-32 border-x border-line px-2.5 py-1 text-center text-[13px] font-bold text-ink">{monthName(month)} {yearOfMonth(month)}</span>
              <button type="button" disabled={month >= newest} onClick={() => onDash({ month: shiftMonth(month, 1) === newest ? '' : shiftMonth(month, 1) })} className="rounded-r-lg p-1.5 text-muted hover:bg-raised hover:text-ink disabled:opacity-40" aria-label="Další měsíc"><ChevronRight className="size-5" /></button>
            </div>
          )}
          <Segmented
            label="Období" value={range ? 'range' : span}
            onChange={(v) => onDash(v === 'range' && daily ? { span: v, ...pickDays(dash.from, dash.to, daily, month) } : { span: v })}
            options={daily ? [['month', 'Měsíc'], ['ytd', 'Od ledna'], ['range', 'Vlastní']] : [['month', 'Měsíc'], ['ytd', 'Od ledna']]}
          />
        </div>
      </header>

      {metrics.status && (refresh === 'failed' || refresh === 'overdue') && (
        <div role="status" className="rounded-xl px-4 py-3 text-sm text-ink" style={{ background: 'color-mix(in oklab, var(--warn) 12%, var(--surface))' }}>
          <p className="flex items-start gap-2 font-semibold">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
            {refresh === 'failed'
              ? `Automatické obnovení dat se ${dateTime(metrics.status.checkedAt)} nepovedlo. Vidíš poslední dobrá data${metrics.asOf ? ` (k ${formatDate(metrics.asOf)})` : ''}.`
              : `Data se mají obnovovat sama každé ráno, ale naposledy se to povedlo ${dateTime(metrics.status.checkedAt)}. Čísla můžou být starší, než čekáš.`}
          </p>
          {refresh === 'failed' && metrics.status.problems.map((p) => <p key={p} className="mt-1 pl-6 text-muted">{p}</p>)}
        </div>
      )}

      <section aria-label={`Hlavní čísla za období ${label}`}>
        <SectionTitle note={`${label} · proti ${!byDays ? 'stejnému období loni' : align === 'date' ? 'stejným datům loni' : 'stejným dnům v týdnu loni'}`}>Hlavní čísla</SectionTitle>
        <Tiles cmp={cmp} byDays={byDays} month={byDays && !range ? run : null} />
        <Notes>
          {cmp.missing.length > 0 && <li>{byDays ? 'Bez trhů, které denní čísla nemají' : 'Bez trhů, za které za toto období zatím nejsou data'}: {cmp.missing.join(', ')}.</li>}
          {byDays && <li>Čísla jsou z denních dat. Den se započítá až dva dny po svém konci, do té doby k němu dobíhají faktury. I potom se ještě asi o 4 % zvedne.</li>}
          {byDays && <li>Loňské srovnání mají po dnech jen tržby. Náklady, PNO a cena za návštěvu jsou jen za celé měsíce.</li>}
          {preliminary.length > 0 && <li>{preliminary.map((m) => `${monthName(m)} ${yearOfMonth(m)}`).join(', ')}: před účetní uzávěrkou, čísla se ještě můžou změnit.</li>}
          {!byDays && !scope.whole && scope.shared.length === 0 && <li>Náklady jsou jen ty, které má finanční plán přiřazené přímo k tomuto trhu. Společné náklady (rádio, dárky, externisté) jsou vidět ve výběru „Všechny e-shopy“.</li>}
          {cmp.mixed && <li>U menších trhů jsou za první půlrok 2025 k dispozici jen tržby za zboží (bez služeb a dopravy), meziroční růst tržeb proto vychází o něco vyšší.</li>}
        </Notes>
      </section>

      <TrendCard
        metrics={metrics} scope={scope} year={yearOfMonth(range ? range.to.slice(0, 7) : month)} metric={dash.metric} onMetric={(metric) => onDash({ metric })}
        run={run} days={range ? formatRange(range.from, range.to) : `${monthName(month)} ${yearOfMonth(month)}`} since={daily?.from ?? null} long={span === 'ytd' && !range}
        align={align} onAlign={setAlign}
      />
      {channelsSoFar
        ? <ChannelsCard metrics={metrics} scope={scope} months={[month]} period={`${monthName(month)} ${yearOfMonth(month)}, data k ${formatDate(channelsSoFar, false)}`} through={channelsSoFar} />
        : byDays
          ? <WholeMonthsOnly title="Kanály" text={range ? 'Rozpad na kanály je po měsících. Za vlastní výběr dnů ho zdroje nemají.' : 'Rozpad na kanály za měsíc, který ještě běží, v denním přehledu trhů zatím není.'} last={last} onMonth={toLastMonth} />
          : <ChannelsCard metrics={metrics} scope={scope} months={months} period={label} />}
      {range
        ? <WholeMonthsOnly title="Brand a Performance" text="Náklady vede finanční plán po měsících. Za vlastní výběr dnů je ukázat nejde." last={last} onMonth={toLastMonth} />
        : soFar
          ? <CostCard metrics={metrics} scope={scope} markets={scope.markets} months={[month]} period={`${monthName(month)} ${yearOfMonth(month)}, měsíc ještě běží`} running through={channelsSoFar} />
          : <CostCard metrics={metrics} scope={scope} markets={cmp.markets} months={months} period={label} />}
      <CampaignsCard akce={akce} finance={finance} auto={auto} pending={pending} scope={scope} from={from} to={to} period={label} onOpen={onOpenAkce} />
      <SourcesCard metrics={metrics} />
    </>
  )
}

// ---------- building blocks ----------

function Card({ children, className, label }: { children: ReactNode; className?: string; label: string }) {
  return <section aria-label={label} className={cx('rounded-2xl bg-surface p-4 ring-1 ring-line sm:p-5', className)}>{children}</section>
}

function SectionTitle({ children, note, action }: { children: ReactNode; note?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">{children}</h2>
        {note && <p className="text-xs text-muted">{note}</p>}
      </div>
      {action}
    </div>
  )
}

const dateClass = 'rounded-md border-0 bg-transparent px-1 py-1.5 text-[13px] font-bold text-ink focus:ring-2 focus:ring-accent focus:outline-none'

const titled = (text: string) => `${text[0].toUpperCase()}${text.slice(1)}`

/** Stands in for a card whose numbers the sources keep by whole months, when the page shows days. */
function WholeMonthsOnly({ title, text, last, onMonth }: { title: string; text: string; last: string; onMonth: () => void }) {
  return (
    <Card label={title}>
      <SectionTitle>{title}</SectionTitle>
      <p className="text-sm text-muted">{text}</p>
      <button type="button" onClick={onMonth} className="mt-3 rounded-lg px-3 py-1.5 text-[13px] font-semibold text-ink ring-1 ring-line-strong hover:bg-raised">
        Ukázat {monthName(last)} {yearOfMonth(last)}
      </button>
    </Card>
  )
}

function Notes({ children }: { children: ReactNode }) {
  return <ul className="mt-2.5 space-y-0.5 text-xs text-muted empty:hidden">{children}</ul>
}

/** Change against the comparison: an arrow with the number; green or red only where a direction is good or bad. */
function Delta({ diff, text, good = 'up' }: { diff: number | null; text?: string; good?: 'up' | 'down' | 'none' }) {
  if (diff === null) return <span className="text-faint">–</span>
  const up = diff > 0.0005
  const down = diff < -0.0005
  const tone = good === 'none' || (!up && !down) ? 'text-muted' : up === (good === 'up') ? 'text-ok' : 'text-danger'
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus
  return (
    <span className={cx('inline-flex items-center gap-0.5 font-semibold whitespace-nowrap tabular-nums', tone)}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {text ?? formatDelta(diff)}
    </span>
  )
}

const pointsDiff = (now: number | null, before: number | null) => (now === null || before === null ? null : now - before)

interface TileProps {
  label: string
  help?: string
  value: string
  /** Full value for the title attribute, when the tile shows a shortened one. */
  exact?: string
  /** Change against last year and last year's value; left out where the sources have no last year. */
  delta?: ReactNode
  before?: string
  extra?: ReactNode
}

function Tile({ label, help, value, exact, delta, before, extra }: TileProps) {
  return (
    <div className="rounded-xl bg-surface p-3.5 ring-1 ring-line">
      <p className="flex items-center gap-1 text-xs font-semibold text-muted">{label}{help && <HelpDot text={help} label={`${label}: jak se počítá`} />}</p>
      <p className="mt-1 font-display text-2xl leading-tight font-semibold text-ink tabular-nums" title={exact}>{value}</p>
      {before !== undefined && <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">{delta}<span>loni {before}</span></p>}
      {extra && <p className="mt-0.5 text-xs text-muted">{extra}</p>}
    </div>
  )
}

/** `byDays`: the numbers come from the daily rows, which have no costs and of last year only the revenue. `month`: the running month, for its outlook. */
const VISITS_HELP = 'Odhad všech návštěv z Power BI (Estimated): měřené návštěvy vynásobené koeficientem souhlasu s cookies. Trhy mimo Růžový Slon CZ a SK ho nemají, u nich jsou to měřené návštěvy.'

function Tiles({ cmp, byDays, month }: { cmp: Comparison; byDays: boolean; month: Mtd | null }) {
  const { now, before } = cmp
  const fulfilment = now.target && now.targetRevenue !== null ? now.targetRevenue / now.target : null
  if (byDays) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile
          label="Tržby bez DPH" value={formatShortMoney(now.revenue)} exact={formatMoney(now.revenue)}
          delta={<Delta diff={change(now.revenue, before.revenue)} />} before={formatShortMoney(before.revenue)}
          extra={(
            <>
              {fulfilment !== null && <span className="block">plán na ty dny {formatShortMoney(now.target)} · plnění <strong className="text-ink">{formatPercent(fulfilment, 1)}</strong></span>}
              {month && month.monthPlan !== null && (
                <span className="block">
                  plán měsíce {formatShortMoney(month.monthPlan)}
                  {month.outlook !== null && <> · výhled <strong className="text-ink">{formatShortMoney(month.outlook)}</strong> <HelpDot text="Plán měsíce násobený tím, jak se zatím plní denní plán. Počítá se od třetího dne měsíce." label="Výhled měsíce: jak se počítá" /></>}
                </span>
              )}
            </>
          )}
        />
        <Tile label="Objednávky" value={formatCount(now.orders)} />
        <Tile label="Návštěvy" help={`${VISITS_HELP} Dny a běžící měsíc se počítají koeficientem posledního měsíce, který Power BI má.`} value={formatShortCount(now.sessions)} exact={formatCount(now.sessions)} />
        <Tile label="Konverze" help="Objednávky děleno návštěvami." value={formatPercent(now.conversion, 2)} />
        <Tile label="Průměrná objednávka" help="Tržby děleno objednávkami." value={formatMoney(now.aov === null ? null : Math.round(now.aov))} />
      </div>
    )
  }
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile
        label="Tržby bez DPH" value={formatShortMoney(now.revenue)} exact={formatMoney(now.revenue)}
        delta={<Delta diff={change(now.revenue, before.revenue)} />} before={formatShortMoney(before.revenue)}
        extra={fulfilment !== null && <>plán {formatShortMoney(now.target)} · plnění <strong className="text-ink">{formatPercent(fulfilment, 1)}</strong></>}
      />
      <Tile label="Objednávky" value={formatCount(now.orders)} delta={<Delta diff={change(now.orders, before.orders)} />} before={formatCount(before.orders)} />
      <Tile label="Návštěvy" help={VISITS_HELP} value={formatShortCount(now.sessions)} exact={formatCount(now.sessions)} delta={<Delta diff={change(now.sessions, before.sessions)} />} before={formatShortCount(before.sessions)} />
      <Tile
        label="Konverze" help="Objednávky děleno návštěvami." value={formatPercent(now.conversion, 2)}
        delta={<Delta diff={pointsDiff(now.conversion, before.conversion)} text={formatPoints(now.conversion, before.conversion, 2)} />} before={formatPercent(before.conversion, 2)}
      />
      <Tile label="Průměrná objednávka" help="Tržby děleno objednávkami." value={formatMoney(now.aov === null ? null : Math.round(now.aov))} delta={<Delta diff={change(now.aov, before.aov)} />} before={formatMoney(before.aov === null ? null : Math.round(before.aov))} />
      <Tile
        label="Náklady na reklamu" help="Brand + Performance z finančního plánu marketingu. Bez mezd, externistů a IT."
        value={formatShortMoney(now.ads)} exact={formatMoney(now.ads)}
        delta={<Delta diff={change(now.ads, before.ads)} good="none" />} before={formatShortMoney(before.ads)}
        extra={now.adsPlan ? <>plán {formatShortMoney(now.adsPlan)} · čerpání <strong className="text-ink">{formatPercent(now.ads === null ? null : now.ads / now.adsPlan, 0)}</strong></> : undefined}
      />
      <Tile
        label="PNO" help="Náklady na reklamu (Brand + Performance) děleno tržbami." value={formatPercent(now.pno, 1)}
        delta={<Delta diff={pointsDiff(now.pno, before.pno)} text={formatPoints(now.pno, before.pno)} good="down" />} before={formatPercent(before.pno, 1)}
      />
      <Tile
        label="Cena za návštěvu" help="Performance náklady děleno návštěvami." value={formatMoney(now.costPerSession)}
        delta={<Delta diff={change(now.costPerSession, before.costPerSession)} good="down" />} before={formatMoney(before.costPerSession)}
      />
    </div>
  )
}

// ---------- trend: the days of the period, or its year month by month ----------

const axisMoney = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString('cs-CZ')} mil.` : v >= 1e3 ? `${(v / 1e3).toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} tis.` : v.toLocaleString('cs-CZ'))
const axisCount = axisMoney
const axisPercent = (v: number) => `${(v * 100).toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} %`

type Grain = 'day' | 'month'

interface TrendProps {
  metrics: Metrics
  scope: Scope
  /** Year of the chart by months. */
  year: number
  metric: string
  onMetric: (m: string) => void
  /** The days to draw; null when the daily numbers do not cover them. */
  run: Mtd | null
  /** What those days are called: "listopad 2026", "10. 11. – 20. 11. 2026". */
  days: string
  /** First day the daily numbers have; null when there are none at all. */
  since: ISODate | null
  /** The period is longer than a month, so months are the first look. */
  long: boolean
  align: YearAlign
  onAlign: (a: YearAlign) => void
}

function TrendCard({ metrics, scope, year, metric, onMetric, run, days, since, long, align, onAlign }: TrendProps) {
  const [picked, setPicked] = useState<{ grain: Grain; period: string } | null>(null)
  const [view, setView] = useState<'total' | 'day'>('total')
  const period = `${long ? 'ytd ' : ''}${days}`
  // Months can always be shown; days asked for elsewhere do not carry over to a period that may not have them.
  const kept = picked && (picked.grain === 'month' || picked.period === period) ? picked.grain : null
  const grain: Grain = !since ? 'month' : kept ?? (run && !long ? 'day' : 'month')
  const wanted: MetricKey = metric in METRICS ? (metric as MetricKey) : 'revenue'
  // Costs are kept by months, so the days fall back to revenue for a metric that needs them.
  const key: MetricKey = grain === 'day' && !DAILY_METRICS.includes(wanted) ? 'revenue' : wanted
  const def = METRICS[key]
  const yearly = useMemo(() => yearSeries(metrics, scope, year, key), [metrics, scope, year, key])
  const format = (v: number | null) => (def.kind === 'percent' ? formatPercent(v, def.digits ?? 1) : def.kind === 'count' ? formatCount(v) : def.digits ? formatMoney(v) : formatShortMoney(v))
  const axisFormat = def.kind === 'percent' ? axisPercent : def.kind === 'count' ? axisCount : axisMoney
  const controls = (
    <div className="flex flex-wrap items-center gap-2">
      {since && <Segmented label="Po dnech nebo po měsících" value={grain} onChange={(g) => setPicked({ grain: g, period })} options={[['day', 'Dny'], ['month', 'Měsíce']]} />}
      <div className="w-52 max-w-full">
        <select aria-label="Metrika" className={inputClass} value={key} onChange={(e) => onMetric(e.target.value === 'revenue' ? '' : e.target.value)}>
          {(Object.keys(METRICS) as MetricKey[]).filter((k) => grain === 'month' || DAILY_METRICS.includes(k)).map((k) => <option key={k} value={k}>{METRICS[k].label}</option>)}
        </select>
      </div>
    </div>
  )

  if (grain === 'month') {
    const series: LineSeries[] = [
      { key: 'now', label: String(year), color: THIS_YEAR, primary: true, values: yearly.now },
      { key: 'before', label: String(year - 1), color: LAST_YEAR, values: yearly.before },
    ]
    return (
      <Card label="Vývoj po měsících">
        <SectionTitle note={`${def.label}, ${year} proti ${year - 1}`} action={controls}>Vývoj po měsících</SectionTitle>
        <Legend series={series} />
        <div className="mt-2">
          <LineChart series={series} labels={MONTHS} ticks={MONTHS.map((_, i) => String(i + 1))} format={format} axisFormat={axisFormat} label={`${def.label} po měsících, ${year} a ${year - 1}`} />
        </div>
      </Card>
    )
  }

  const title = `${titled(days)} po dnech`
  if (!run) {
    return (
      <Card label={title}>
        <SectionTitle action={controls}>{title}</SectionTitle>
        <p className="text-sm text-muted">Denní čísla za toto období nejsou{since ? `, začínají ${formatDate(since)}` : ''}. Vývoj po měsících ukáže přepínač „Měsíce“.</p>
      </Card>
    )
  }
  const complete = run.through === run.points.at(-1)?.d
  const byDay = view === 'day'
  const revenue = key === 'revenue'
  const few = run.points.length <= 10
  const series: LineSeries[] = [
    { key: 'now', label: 'Letos', color: THIS_YEAR, primary: true, values: daySeries(run, key, !byDay) },
    ...(revenue ? [
      { key: 'plan', label: 'Plán', color: PLAN, dashed: true, values: run.points.map((p) => (byDay ? p.plan : p.cumPlan)) },
      { key: 'before', label: 'Loni', color: LAST_YEAR, values: run.points.map((p) => (byDay ? p.lastYear : p.cumLastYear)) },
    ] : []),
  ]
  const how = byDay ? 'jednotlivé dny' : 'nasčítaně od prvního dne'
  return (
    <Card label={title}>
      <SectionTitle note={`${revenue ? 'Tržby bez DPH' : def.label}: ${how}, ${complete ? 'všechny dny' : `data k ${formatDate(run.through, false)}`}`} action={controls}>
        {title}
      </SectionTitle>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented label="Součet nebo jednotlivé dny" value={view} onChange={setView} options={[['total', 'Nasčítaně'], ['day', 'Po dnech']]} />
        {revenue && <Segmented label="Srovnání s loňskem" value={align} onChange={onAlign} options={[['weekday', 'Pondělí na pondělí'], ['date', 'Datum na datum']]} />}
      </div>
      {series.length > 1 && <Legend series={series} />}
      <div className="mt-2">
        <LineChart
          series={series} labels={run.points.map((p) => `${WEEKDAYS[weekday(p.d)]} ${formatDate(p.d, false)}`)}
          ticks={run.points.map((p, i) => {
            const n = Number(p.d.slice(8, 10))
            // A run over more months marks where the next one starts; the day before gives up its label to make room.
            if (n === 1 && i > 0) return formatDate(p.d, false)
            if (!few && run.points[i + 1]?.d.endsWith('-01')) return ''
            return few || n % 5 === 0 || (i === 0 && n % 5 < 4) ? String(n) : ''
          })}
          format={format} axisFormat={axisFormat} height={260}
          label={`${title}: ${def.label.toLowerCase()}, ${how}${revenue ? ', letos, plán a loni' : ''}`}
        />
      </div>
      <Notes>
        {run.missing.length > 0 && <li>Denní čísla nejsou pro: {run.missing.join(', ')}.</li>}
        {!revenue && <li>Plán a loňské dny mají v denních datech jen tržby, {def.label.toLowerCase()} proto ukazuje jen letošek.</li>}
        {revenue && (align === 'weekday'
          ? <li>Loni = stejné dny v týdnu před rokem (o 364 dní dřív), aby se víkendy srovnávaly s víkendy.</li>
          : <li>Loni = stejné datum před rokem. Dny v týdnu se nekryjí, víkend letos může vycházet proti všednímu dni loni.</li>)}
        {revenue && align === 'date' && run.lastYearMonth === null && (
          <li>
            {run.points.every((p) => p.lastYear === null)
              ? 'Loňská čísla podle data zatím v datech nejsou. Doplní je příští obnova dat.'
              : 'Pro srovnání podle data chybí loňská čísla některého dne, proto není součet za loňsko.'}
          </li>
        )}
        <li>Den se započítá až dva dny po svém konci, do té doby k němu dobíhají faktury. I potom se ještě asi o 4 % zvedne.</li>
      </Notes>
    </Card>
  )
}

// ---------- channels ----------

// Sections of channels keep the colours the page gives to Performance (paid visits) and Brand; the other two take the remaining ones.
const SECTION_COLORS = [PERFORMANCE, BRAND, THIS_YEAR, 'var(--viz-4)']
const sectionColor = (section: string): string => SECTION_COLORS[CHANNEL_SECTIONS.indexOf(section)] ?? THIS_YEAR
const MIX = { sessions: ['Návštěvy', formatCount], revenue: ['Tržby', formatShortMoney] } as const

/** What the bar of a market is split into: every section of the overview, also the ones the market has nothing in. */
const mixSegments = (tree: ChannelTree, key: keyof typeof MIX) =>
  CHANNEL_SECTIONS.map((name) => ({ key: name, label: name, color: sectionColor(name), value: tree.sections.find((s) => s.channel === name)?.[key] ?? 0 }))

/** 'tree': the order of the daily market overview. */
type SortKey = 'tree' | 'sessions' | 'revenue' | 'orders' | 'cost' | 'pno' | 'costPerSession' | 'conversion'

/**
 * Channels laid out the way the daily market overview has them: sections with their channels under them, market by market
 * or for the markets together. `through`: the period is the running month, counted through this day.
 */
function ChannelsCard({ metrics, scope, months, period, through = '' }: { metrics: Metrics; scope: Scope; months: string[]; period: string; through?: ISODate | '' }) {
  const [level, setLevel] = useState<'channel' | 'section'>('channel')
  const [split, setSplit] = useState<'markets' | 'together'>('markets')
  const [only, setOnly] = useState('')
  const [sort, setSort] = useState<SortKey>('tree')
  const [opened, setOpened] = useState<Record<string, boolean>>({})
  const [mix, setMix] = useState<keyof typeof MIX>('sessions')
  const whole = through === ''
  const available = useMemo(() => channelMarkets(metrics), [metrics])
  const inScope = useMemo(() => scope.markets.filter((mk) => available.includes(mk)), [scope, available])
  // Some markets have channels for some months only: the table says which ones it shows.
  const markets = useMemo(() => channelCoverage(metrics, inScope, months), [metrics, inScope, months])
  const together = useMemo(() => channelTree(metrics, markets, months, whole), [metrics, markets, months, whole])
  const byMarket = split === 'markets' && markets.length > 1
  const blocks = useMemo(() => {
    if (!byMarket) return together ? [{ market: '', tree: together }] : []
    return markets.flatMap((market) => {
      const tree = channelTree(metrics, [market], months, whole)
      return tree ? [{ market, tree }] : []
    })
  }, [byMarket, together, metrics, markets, months, whole])
  const gaps = useMemo(() => channelGaps(metrics, markets, months), [metrics, markets, months])
  if (inScope.length === 0) {
    return (
      <Card label="Kanály">
        <SectionTitle>Kanály</SectionTitle>
        <p className="text-sm text-muted">Rozpad na kanály mají zdrojová data jen pro tyto trhy: {available.join(', ') || 'zatím žádné'}. Vyber je nahoře ve výběru trhu.</p>
      </Card>
    )
  }
  if (!together) {
    const newest = metrics.channels.reduce((a, c) => (inScope.includes(c.market) && c.m > a ? c.m : a), '')
    return (
      <Card label="Kanály">
        <SectionTitle note={`${inScope.join(' + ')} · ${period}`}>Kanály</SectionTitle>
        <p className="text-sm text-muted">Za toto období zdrojová tabulka rozpad na kanály nemá{newest ? `, poslední je za ${monthName(newest)} ${yearOfMonth(newest)}` : ''}. Tržby a návštěvy celkem jsou nahoře v hlavních číslech.</p>
      </Card>
    )
  }
  const left = inScope.filter((mk) => !markets.includes(mk))
  const who = markets.length === scope.markets.length && markets.length > 2 ? scope.label : markets.length > 3 ? `${markets.length} trhů z výběru` : markets.join(' + ')
  const section = together.sections.some((s) => s.channel === only) ? only : ''
  const total = together.sections.find((s) => s.channel === section) ?? together.total
  // Many markets would make a very long table: only the first one starts unfolded, the rest show their totals.
  const isOpen = (market: string, at: number) => opened[market] ?? (blocks.length <= 2 || at === 0)
  const allOpen = blocks.every((b, at) => isOpen(b.market, at))
  const ordered = (channels: ChannelStat[]) => (sort === 'tree' ? channels : channels.slice().sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1)))
  const head = (key: SortKey, label: string, side: 'left' | 'right' = 'right') => (
    <th
      scope="col"
      aria-sort={sort === key ? (key === 'tree' ? 'other' : 'descending') : undefined}
      className={side === 'left' ? 'sticky left-0 bg-surface py-2 pr-3 text-left font-semibold' : 'px-2.5 py-2 text-right font-semibold whitespace-nowrap'}
    >
      <button type="button" onClick={() => setSort(key)} className={cx('rounded hover:text-ink', side === 'right' && 'px-1', sort === key && 'text-ink underline decoration-2 underline-offset-4')}>{label}</button>
    </th>
  )
  return (
    <Card label="Kanály">
      <SectionTitle
        note={`${who} · ${period} · klik na záhlaví sloupce řadí kanály ve skupině`}
        action={(
          <div className="flex flex-wrap items-center gap-2">
            {byMarket && blocks.length > 2 && (
              <button
                type="button"
                onClick={() => setOpened(Object.fromEntries(blocks.map((b) => [b.market, !allOpen])))}
                className="rounded-lg px-2.5 py-1.5 text-[13px] font-semibold text-ink ring-1 ring-line-strong hover:bg-raised"
              >
                {allOpen ? 'Sbalit trhy' : 'Rozbalit všechny trhy'}
              </button>
            )}
            {markets.length > 1 && <Segmented label="Trhy zvlášť nebo dohromady" value={split} onChange={setSplit} options={[['markets', 'Po zemích'], ['together', 'Dohromady']]} />}
            <Segmented label="Úroveň" value={level} onChange={setLevel} options={[['channel', 'Kanály'], ['section', 'Jen skupiny']]} />
            <div className="w-48">
              <select aria-label="Skupina kanálů" className={inputClass} value={section} onChange={(e) => setOnly(e.target.value)}>
                <option value="">Všechny skupiny</option>
                {together.sections.map((s) => <option key={s.channel} value={s.channel}>{s.channel}</option>)}
              </select>
            </div>
          </div>
        )}
      >
        Kanály
      </SectionTitle>
      <div className="mb-4 rounded-xl bg-canvas p-3 sm:p-4">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-ink">Z čeho se {byMarket ? 'trhy skládají' : 'výběr skládá'}</h3>
          <Segmented label="Co pruhy ukazují" value={mix} onChange={setMix} options={[['sessions', MIX.sessions[0]], ['revenue', MIX.revenue[0]]]} />
        </div>
        <MixBars
          label={`${MIX[mix][0]} podle skupin kanálů`} format={MIX[mix][1]}
          rows={blocks.map(({ market, tree }) => ({ key: market, label: market || who, total: MIX[mix][1](tree.total[mix]), segments: mixSegments(tree, mix) }))}
        />
      </div>
      <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
        <table className="w-full min-w-[880px] text-[13px]">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              {head('tree', level === 'channel' ? 'Kanál' : 'Skupina', 'left')}
              {head('sessions', 'Návštěvy')}
              <th scope="col" className="px-2.5 py-2 text-right font-semibold">Podíl</th>
              {whole && <th scope="col" className="px-2.5 py-2 text-right font-semibold">Meziročně</th>}
              {head('orders', 'Objednávky')}
              {head('conversion', 'Konverze')}
              {head('revenue', 'Tržby')}
              {whole && <th scope="col" className="px-2.5 py-2 text-right font-semibold">Meziročně</th>}
              {head('cost', 'Náklady')}
              {head('pno', 'PNO')}
              {head('costPerSession', 'Cena za návštěvu')}
            </tr>
          </thead>
          <tbody>
            {blocks.map(({ market, tree }, at) => {
              const open = !market || isOpen(market, at)
              const sections = tree.sections.filter((s) => !section || s.channel === section)
              const max = Math.max(0, ...(level === 'channel' ? sections.flatMap((s) => s.channels) : sections).map((c) => c.sessions))
              return (
                <Fragment key={market}>
                  {market && (
                    <ChannelRowView
                      kind="market"
                      c={{ ...tree.total, share: together.total.sessions > 0 ? tree.total.sessions / together.total.sessions : null }}
                      whole={whole}
                      name={(
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() => setOpened((o) => ({ ...o, [market]: !open }))}
                          className="inline-flex items-center gap-1 rounded text-left hover:text-accent"
                        >
                          <ChevronRight className={cx('size-4 shrink-0 transition-transform', open && 'rotate-90')} aria-hidden />
                          {market}
                        </button>
                      )}
                    />
                  )}
                  {open && sections.map((s) => (
                    <Fragment key={s.channel}>
                      <ChannelRowView
                        kind="section" c={s} whole={whole} max={level === 'section' ? max : 0} color={sectionColor(s.channel)}
                        name={<span className="inline-flex items-center gap-1.5"><span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: sectionColor(s.channel) }} aria-hidden />{s.channel}</span>}
                      />
                      {level === 'channel' && ordered(s.channels).map((c) => <ChannelRowView key={c.channel} kind="channel" c={c} whole={whole} max={max} color={sectionColor(s.channel)} name={c.channel} />)}
                    </Fragment>
                  ))}
                </Fragment>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-line-strong font-semibold text-ink">
              <th scope="row" className="sticky left-0 bg-surface py-2 pr-3 text-left">Celkem{section && ` ${section}`}</th>
              <td className="px-2.5 py-2 text-right tabular-nums">{formatCount(total.sessions)}</td>
              <td />
              {whole && <td className="px-2.5 py-2 text-right"><Delta diff={total.sessionsChange} /></td>}
              <td className="px-2.5 py-2 text-right tabular-nums">{formatCount(total.orders)}</td>
              <td className="px-2.5 py-2 text-right tabular-nums">{formatPercent(total.conversion, 2)}</td>
              <td className="px-2.5 py-2 text-right tabular-nums">{formatShortMoney(total.revenue)}</td>
              {whole && <td className="px-2.5 py-2 text-right"><Delta diff={total.revenueChange} /></td>}
              <td className="px-2.5 py-2 text-right tabular-nums">{formatShortMoney(total.cost)}</td>
              <td className="px-2.5 py-2 text-right tabular-nums">{formatPercent(total.pno, 1)}</td>
              <td className="px-2.5 py-2 text-right tabular-nums">{formatMoney(total.costPerSession)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Notes>
        {gaps.length > 0 && <li className="text-warn">Rozpad na kanály chybí za: {gaps.map((m) => `${monthName(m)} ${yearOfMonth(m)}`).join(', ')}. Tabulka sčítá jen zbylé měsíce období, s hlavními čísly nahoře proto nesedí.</li>}
        {left.length > 0 && <li>Bez trhů, které za toto období rozpad na kanály nemají: {left.join(', ')}.</li>}
        <li>Skupiny a pořadí kanálů jsou stejné jako v denním přehledu trhů (Avengers). Brand organic = Google a Seznam organic brand dohromady, Google organic a Seznam organic jsou bez brandu.</li>
        {byMarket && <li>Klik na trh rozbalí nebo sbalí jeho skupiny a kanály. Podíl u kanálu a skupiny je z návštěv svého trhu, u trhu ze všech zobrazených trhů.</li>}
        {whole
          ? <li>Náklady v této tabulce = útrata v reklamních systémech (Google Ads, Sklik, srovnávače). Newsletter, SMS, sociální sítě a affiliate tu náklady nemají, ty jsou níž v části Brand a Performance.</li>
          : (
            <>
              <li>Měsíc ještě běží. Čísla jsou z denního přehledu trhů (k {formatDate(through, false)}), meziroční srovnání kanálů je jen za celé měsíce.</li>
              <li>Náklady v běžícím měsíci = útrata přímo z reklamních systémů a k ní provize affiliate a rozesílky SMS. Uzavřené měsíce z Power BI mají jen reklamní systémy, proto tu může PNO vyjít jinak.</li>
            </>
          )}
        <li>Tržby kanálu = tržby e-shopu rozdělené podle podílu kanálu v GA4.</li>
      </Notes>
    </Card>
  )
}

/** One row of the channel table: a market, a section of it, or a channel of the section. `max` above zero draws the bar of visits, in `color`. */
function ChannelRowView({ kind, c, name, whole, max = 0, color }: { kind: 'market' | 'section' | 'channel'; c: ChannelStat; name: ReactNode; whole: boolean; max?: number; color?: string }) {
  const strong = kind !== 'channel'
  const band = kind === 'market' ? 'bg-raised' : 'bg-surface'
  const cell = cx('px-2.5 py-1.5 text-right text-ink tabular-nums', strong && 'font-semibold')
  return (
    <tr className={cx('border-b border-line last:border-0', kind === 'market' && 'bg-raised')}>
      <th scope="row" className={cx('sticky left-0 py-1.5 pr-3 text-left text-ink', band, strong ? 'font-semibold' : 'font-medium', kind === 'market' && 'pl-1', kind === 'channel' && 'pl-[1.125rem]')}>{name}</th>
      {max > 0
        ? <td className="px-2.5 py-1.5"><BarCell value={c.sessions} max={max} color={color}>{formatCount(c.sessions)}</BarCell></td>
        : <td className={cell}>{formatCount(c.sessions)}</td>}
      <td className={cell}>{formatPercent(c.share, 1)}</td>
      {whole && <td className="px-2.5 py-1.5 text-right"><Delta diff={c.sessionsChange} /></td>}
      <td className={cell}>{formatCount(c.orders)}</td>
      <td className={cell}>{formatPercent(c.conversion, 2)}</td>
      <td className={cell}>{formatShortMoney(c.revenue)}</td>
      {whole && <td className="px-2.5 py-1.5 text-right"><Delta diff={c.revenueChange} /></td>}
      <td className={cell}>{c.cost > 0 ? formatShortMoney(c.cost) : '–'}</td>
      <td className={cell}>{formatPercent(c.pno, 1)}</td>
      <td className={cell}>{formatMoney(c.costPerSession)}</td>
    </tr>
  )
}

// ---------- Brand and Performance ----------

/** `running`: the month is not over, so the first column is what it has cost so far; `through`: the day its ad spend counts through. */
function CostCard({ metrics, scope, markets, months, period, running = false, through = '' }: { metrics: Metrics; scope: Scope; markets: string[]; months: string[]; period: string; running?: boolean; through?: ISODate | '' }) {
  const lines = useMemo(() => costLines(metrics, markets, scope.shared, months, scope.whole), [metrics, markets, scope, months])
  const withPlan = lines.some((l) => (l.plan ?? 0) > 0)
  const withForecast = lines.some((l) => l.forecast > 0)
  const of = (tag: string) => lines.filter((l) => l.tag === tag)
  const total = (tag: string, key: 'actual' | 'before' | 'plan' | 'forecast') => of(tag).reduce((a, l) => a + (l[key] ?? 0), 0)
  if (lines.length === 0) {
    return (
      <Card label="Brand a Performance">
        <SectionTitle>Brand a Performance</SectionTitle>
        <p className="text-sm text-muted">Pro tento výběr nejsou ve finančním plánu žádné náklady.</p>
      </Card>
    )
  }
  // A month that has only begun is better split by what is planned for it than by the few invoices that have come.
  const planned = running && withForecast
  const cell = 'px-2.5 py-1.5 text-right tabular-nums'
  const row = (label: ReactNode, actual: number, plan: number | null, forecast: number, before: number, strong = false) => (
    <>
      <th scope="row" className={cx('py-1.5 pr-3 text-left', strong ? 'font-bold text-ink' : 'pl-5 font-medium text-ink')}>{label}</th>
      <td className={cx(cell, 'text-ink', strong && 'font-bold')}>{formatMoney(actual)}</td>
      {withPlan && <td className={cx(cell, 'text-muted')}>{plan ? formatMoney(plan) : '–'}</td>}
      {withPlan && <td className={cx(cell, 'text-muted')}>{plan ? formatPercent(actual / plan, 0) : '–'}</td>}
      {withForecast && <td className={cx(cell, 'text-muted')}>{forecast ? formatMoney(forecast) : '–'}</td>}
      {withForecast && <td className={cx(cell, 'text-muted')}>{forecast ? formatPercent(actual / forecast, 0) : '–'}</td>}
      <td className={cx(cell, 'text-muted')}>{before ? formatMoney(before) : '–'}</td>
      {!running && <td className="px-2.5 py-1.5 text-right"><Delta diff={change(actual, before || null)} good="none" /></td>}
    </>
  )
  return (
    <Card label="Brand a Performance">
      <SectionTitle note={`Náklady na reklamu podle finančního plánu marketingu · ${period}`}>Brand a Performance</SectionTitle>
      <SplitBar
        label={planned ? 'Rozdělení plánu marketingu na celý měsíc' : 'Rozdělení nákladů na reklamu'} format={formatShortMoney}
        segments={[
          { key: 'Brand', label: 'Brand', value: total('Brand', planned ? 'forecast' : 'actual'), color: BRAND },
          { key: 'Performance', label: 'Performance', value: total('Performance', planned ? 'forecast' : 'actual'), color: PERFORMANCE },
        ]}
      />
      {planned && <p className="mt-1.5 text-xs text-muted">Pruh ukazuje plán marketingu na celý měsíc (Plán MKT). Kolik z něj už je utraceno, je ve sloupci Zatím.</p>}
      <div className="-mx-4 mt-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
        <table className={cx('w-full text-[13px]', withPlan && withForecast ? (running ? 'min-w-[680px]' : 'min-w-[760px]') : 'min-w-[560px]')}>
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th scope="col" className="py-2 pr-3 text-left font-semibold">Položka</th>
              <th scope="col" className="px-2.5 py-2 text-right font-semibold">{running ? 'Zatím' : 'Skutečnost'}</th>
              {withPlan && <th scope="col" className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">Plán FP</th>}
              {withPlan && <th scope="col" className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">Čerpání FP</th>}
              {withForecast && <th scope="col" className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">Plán MKT</th>}
              {withForecast && <th scope="col" className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">Čerpání MKT</th>}
              <th scope="col" className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">{running ? 'Loni celý měsíc' : 'Loni'}</th>
              {!running && <th scope="col" className="px-2.5 py-2 text-right font-semibold">Meziročně</th>}
            </tr>
          </thead>
          {(['Brand', 'Performance'] as const).map((tag) => of(tag).length > 0 && (
            <tbody key={tag}>
              <tr className="border-b border-line bg-raised/60">
                {row(<span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: tag === 'Brand' ? BRAND : PERFORMANCE }} aria-hidden />{tag}</span>, total(tag, 'actual'), withPlan ? total(tag, 'plan') : null, total(tag, 'forecast'), total(tag, 'before'), true)}
              </tr>
              {of(tag).map((l) => <tr key={l.line} className="border-b border-line">{row(l.line, l.actual, l.plan, l.forecast, l.before)}</tr>)}
            </tbody>
          ))}
          {of('Ostatní').length > 0 && (
            <tbody>
              <tr className="text-muted">
                {row(<span className="font-medium text-muted">Mimo reklamu</span>, total('Ostatní', 'actual'), withPlan ? total('Ostatní', 'plan') : null, total('Ostatní', 'forecast'), total('Ostatní', 'before'))}
              </tr>
            </tbody>
          )}
        </table>
      </div>
      <Notes>
        {running && <li>Zatím = schválené faktury z finančního plánu{through ? `, u reklamních systémů (Google Ads, Sklik, srovnávače, affiliate, SMS) útrata k ${formatDate(through, false)}, když je vyšší` : ''}. TV, rádio a billboardy se tu objeví s fakturou, do té doby je jejich objednaná částka ve sloupci Plán MKT.</li>}
        <li>Štítky Brand a Performance jsou převzaté z finančního plánu marketingu. PNO se počítá jen z Brand + Performance.</li>
        {of('Ostatní').length > 0 && <li>Mimo reklamu: {of('Ostatní').map((l) => l.line).join(', ')}. Do PNO se nepočítá.</li>}
        {withPlan && <li>Plán FP = finanční plán na ten rok. Je vedený po účtech, ne po zemích, proto se ukazuje jen u výběru za všechny e-shopy nebo celou firmu.</li>}
        {withForecast && <li>Plán MKT = marketingový plán ze stejné tabulky (sloupec „MKT plán“), vedený po řádcích. Položka, kterou finanční plán nemá, má aspoň ten.</li>}
      </Notes>
    </Card>
  )
}

// ---------- campaigns ----------

interface CampaignsProps {
  akce: Akce[]
  finance: Map<string, Finance>
  auto: Map<string, AutoResults>
  pending: Set<string>
  scope: Scope
  /** First and last day of the period. */
  from: ISODate
  to: ISODate
  period: string
  onOpen: (id: string) => void
}

function CampaignsCard({ akce, finance, auto, pending, scope, from, to, period, onOpen }: CampaignsProps) {
  const inPeriod = akce.filter(isCampaign)
    .filter((a) => overlaps(a.dateFrom, a.dateTo, from, to))
    .filter((a) => scope.whole || a.domains.length === 0 || a.domains.some((d) => scope.markets.includes(d)))
    .sort((a, b) => b.dateFrom.localeCompare(a.dateFrom))
  // What people typed, and where they typed nothing, the daily numbers.
  const shown = (id: string): Finance => withAuto(finance.get(id) ?? emptyFinance(), auto.get(id))
  // A campaign that is only marked as not to be evaluated has nothing to show here.
  const filled = inPeriod.filter((a) => !isEmptyFinance({ ...shown(a.id), skipped: false }))
  const waiting = inPeriod.filter((a) => pending.has(a.id) && !filled.includes(a))
  const counted = filled.some((a) => autoFields(finance.get(a.id) ?? emptyFinance(), auto.get(a.id)).length > 0)
  return (
    <Card label="Kampaně">
      <SectionTitle note={`Kampaně z plánu, které běžely v období ${period}`}>Kampaně</SectionTitle>
      {filled.length === 0 ? (
        <p className="text-sm text-muted">
          Žádná kampaň v tomto období zatím nemá náklady ani výsledky. Náklady se doplňují v detailu akce. Tržby, objednávky a návštěvy se počítají samy tam, kde pro dny kampaně existují denní data.
        </p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {filled.map((a) => {
            const f = shown(a.id)
            const k = kpis(f)
            const costs = costTotals(f.costs)
            // The plan and last year's same days belong to the daily revenue. A typed revenue is compared with the one typed for last year's campaign.
            const daily = autoFields(finance.get(a.id) ?? emptyFinance(), auto.get(a.id)).includes('revenue') ? auto.get(a.id) : undefined
            const previous = daily ? undefined : lastYearOf(a, akce)
            const before = previous ? finance.get(previous.id)?.results.revenue ?? null : null
            const facts: [string, string][] = [
              ['Náklady', formatShortMoney(costs.total || null)],
              // the split is worth a line only when something stands on the indirect side
              ['Přímé náklady', formatShortMoney(costs.indirect ? costs.direct : null)],
              ['Vedlejší náklady', formatShortMoney(costs.indirect || null)],
              [daily && daily.through < daily.to ? `Tržby do ${formatDate(daily.through, false)}` : 'Tržby', formatShortMoney(f.results.revenue)],
              ['PNO', formatPercent(k.pno, 1)],
              ['Cena za návštěvu', formatMoney(k.costPerSession)],
              ['Cena za zhlédnutí', formatMoney(k.costPerView)],
              ['Plnění plánu', formatPercent(daily?.plan ? daily.revenue / daily.plan : null, 0)],
            ]
            return (
              <li key={a.id}>
                <button type="button" onClick={() => onOpen(a.id)} className="block w-full rounded-xl p-3.5 text-left ring-1 ring-line transition hover:ring-accent">
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{a.name}</span>
                      <span className="block text-xs text-muted">{formatRange(a.dateFrom, a.dateTo)}</span>
                    </span>
                    {f.evaluated
                      ? <span className="shrink-0 rounded-full bg-ok/15 px-2 py-0.5 text-[11px] font-semibold text-ok">Vyhodnoceno</span>
                      : f.skipped
                        ? <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 text-[11px] font-semibold text-muted">Bez vyhodnocení</span>
                        : pending.has(a.id) && <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">K vyhodnocení</span>}
                  </span>
                  {costs.total > 0 && (
                    <span className="mt-2.5 block">
                      <SplitBar label="Náklady kampaně" format={formatShortMoney} segments={[{ key: 'Brand', label: 'Brand', value: costs.Brand, color: BRAND }, { key: 'Performance', label: 'Performance', value: costs.Performance, color: PERFORMANCE }]} />
                    </span>
                  )}
                  <span className="mt-2.5 grid grid-cols-3 gap-x-3 gap-y-1.5">
                    {facts.filter(([, v]) => v !== '–').map(([label, value]) => (
                      <span key={label}>
                        <span className="block text-[11px] text-muted">{label}</span>
                        <span className="block text-sm font-semibold text-ink tabular-nums">{value}</span>
                      </span>
                    ))}
                    {before !== null && f.results.revenue !== null && (
                      <span>
                        <span className="block text-[11px] text-muted">Tržby meziročně</span>
                        <span className="block text-sm"><Delta diff={change(f.results.revenue, before)} /></span>
                      </span>
                    )}
                    {daily && daily.lastYear !== null && (
                      <span>
                        <span className="block text-[11px] text-muted">Stejné dny loni</span>
                        <span className="block text-sm"><Delta diff={change(daily.revenue, daily.lastYear)} /></span>
                      </span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <Notes>
        {counted && <li>Kde výsledky nikdo nevyplnil ručně, jsou tržby, objednávky a návštěvy z denních dat: celý e-shop v zemích kampaně za její dny, ne jen prodeje přes kampaň.</li>}
        {waiting.length > 0 && <li>Čeká na vyhodnocení bez vyplněných čísel: {waiting.map((a) => a.name).join(', ')}.</li>}
        {inPeriod.length > filled.length && <li>Kampaní v období celkem {inPeriod.length}, s náklady nebo výsledky {filled.length}.</li>}
      </Notes>
    </Card>
  )
}

// ---------- sources ----------

function SourcesCard({ metrics }: { metrics: Metrics }) {
  return (
    <details className="rounded-2xl bg-surface px-4 py-3 ring-1 ring-line sm:px-5">
      <summary className="cursor-pointer list-none text-sm font-semibold text-ink">Odkud čísla jsou a jak se počítají</summary>
      <div className="mt-3 grid gap-5 text-[13px] text-muted md:grid-cols-2">
        <div>
          <h3 className="mb-1.5 text-xs font-bold tracking-wide text-muted uppercase">Zdroje</h3>
          <ul className="space-y-2">
            {metrics.sources.map((s) => (
              <li key={s.name}><strong className="text-ink">{s.name}</strong> ({s.range})<br />{s.what}{s.updated && <><br /><span className="text-xs">Tabulka naposledy změněná {formatDate(s.updated)}.</span></>}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs">
            {metrics.status
              ? <>Data se obnovují sama každé ráno ze zdrojových tabulek. Poslední kontrola {dateTime(metrics.status.checkedAt)}{metrics.updatedAt !== null && <>, čísla se naposledy změnila {dateTime(metrics.updatedAt)}</>}.</>
              : metrics.updatedAt !== null && <>Naposledy nahráno {dateTime(metrics.updatedAt)}.</>}
          </p>
        </div>
        <div>
          <h3 className="mb-1.5 text-xs font-bold tracking-wide text-muted uppercase">Jak se počítá</h3>
          <ul className="list-disc space-y-1 pl-4">
            <li><strong className="text-ink">Tržby</strong>: bez DPH podle data zdanitelného plnění (Σ Sales v Power BI). Flagranti, prodejny a B2B mají tržby za zboží z finančního plánu.</li>
            <li><strong className="text-ink">PNO</strong>: náklady na reklamu (Brand + Performance) děleno tržbami.</li>
            <li><strong className="text-ink">Návštěvy</strong>: odhad všech návštěv z Power BI (sloupec Estimated = měřené návštěvy × koeficient souhlasu s cookies). Má ho Růžový Slon CZ a SK po měsících; dny a běžící měsíc se přepočítávají koeficientem posledního měsíce, který Power BI má. Ostatní trhy mají měřené návštěvy.</li>
            <li><strong className="text-ink">Cena za návštěvu</strong>: Performance náklady děleno návštěvami.</li>
            <li><strong className="text-ink">Meziročně</strong>: stejné období loni, jen za trhy, které mají data v obou obdobích.</li>
            <li><strong className="text-ink">Zhlédnutí a dosah</strong>: zdrojové tabulky je neobsahují. Cena za zhlédnutí se počítá u kampaní z čísel vyplněných ve vyhodnocení.</li>
            <li><strong className="text-ink">Kampaně</strong>: tržby, objednávky a návštěvy za dny kampaně v jejích zemích se počítají samy z denních dat. Jakmile je někdo zapíše do vyhodnocení ručně, počítá se jen s ručními čísly.</li>
          </ul>
        </div>
      </div>
    </details>
  )
}
