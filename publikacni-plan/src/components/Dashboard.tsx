import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Minus, TriangleAlert } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { daysInMonth, formatDate, formatRange, iso, MONTHS, overlaps, weekday, WEEKDAYS } from '../lib/dates'
import { type AutoResults, autoFields, change, costTotals, emptyFinance, type Finance, formatCount, formatMoney, formatPercent, isCampaign, isEmptyFinance, kpis, lastYearOf, withAuto } from '../lib/finance'
import {
  channelGaps, channelMarkets, type ChannelStat, channelStats, compare, type Comparison, costLines, dailyMonths, formatDelta, formatPoints, formatShortCount, formatShortMoney,
  type MetricKey, METRICS, type Metrics, month0Of, monthsOf, mtd, refreshState, type Scope, scopesOf, shiftMonth, type Span, type YearAlign, yearOfMonth, yearSeries,
} from '../lib/metrics'
import { type Akce } from '../lib/model'
import { type ViewState } from '../lib/urlState'
import { BarCell, Legend, LineChart, type LineSeries, SplitBar } from './charts'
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
  const first = useMemo(() => metrics.months.reduce((a, r) => (r.m < a ? r.m : a), metrics.lastMonth), [metrics])
  const last = metrics.lastMonth
  const month = dash.month && dash.month >= first && dash.month <= last ? dash.month : last
  const months = useMemo(() => monthsOf(month, dash.span), [month, dash.span])
  const cmp = useMemo(() => compare(metrics, scope, months), [metrics, scope, months])
  const preliminary = months.filter((m) => m > metrics.closedThrough)

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight text-ink sm:text-4xl">Dashboard</h1>
          <p className="mt-1.5 text-sm text-muted">
            {metrics.asOf && <>Data k {formatDate(metrics.asOf)}</>}
            {metrics.closedThrough && <> · účetně uzavřeno do: {monthName(metrics.closedThrough)} {yearOfMonth(metrics.closedThrough)}</>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Trh" className={cx(inputClass, 'w-full sm:w-64')} value={scope.id} onChange={(e) => onDash({ scope: e.target.value })}>
            {scopes.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <div className="flex items-center rounded-lg bg-surface ring-1 ring-line">
            <button type="button" disabled={month <= first} onClick={() => onDash({ month: shiftMonth(month, -1) })} className="rounded-l-lg p-1.5 text-muted hover:bg-raised hover:text-ink disabled:opacity-40" aria-label="Předchozí měsíc"><ChevronLeft className="size-5" /></button>
            <span className="min-w-32 border-x border-line px-2.5 py-1 text-center text-[13px] font-bold text-ink">{monthName(month)} {yearOfMonth(month)}</span>
            <button type="button" disabled={month >= last} onClick={() => onDash({ month: shiftMonth(month, 1) === last ? '' : shiftMonth(month, 1) })} className="rounded-r-lg p-1.5 text-muted hover:bg-raised hover:text-ink disabled:opacity-40" aria-label="Další měsíc"><ChevronRight className="size-5" /></button>
          </div>
          <Segmented label="Období" value={dash.span} onChange={(span) => onDash({ span })} options={[['month', 'Měsíc'], ['ytd', 'Od ledna']]} />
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

      <MtdCard metrics={metrics} scope={scope} />

      <section aria-label={`Hlavní čísla za období ${periodLabel(month, dash.span)}`}>
        <SectionTitle note={`${periodLabel(month, dash.span)} · proti stejnému období loni`}>Hlavní čísla</SectionTitle>
        <Tiles cmp={cmp} />
        <Notes>
          {cmp.missing.length > 0 && <li>Bez trhů, za které za toto období zatím nejsou data: {cmp.missing.join(', ')}.</li>}
          {preliminary.length > 0 && <li>{preliminary.map((m) => `${monthName(m)} ${yearOfMonth(m)}`).join(', ')}: před účetní uzávěrkou, čísla se ještě můžou změnit.</li>}
          {!scope.whole && scope.shared.length === 0 && <li>Náklady jsou jen ty, které má finanční plán přiřazené přímo k tomuto trhu. Společné náklady (rádio, dárky, externisté) jsou vidět ve výběru „Všechny e-shopy“.</li>}
          {cmp.mixed && <li>U menších trhů jsou za první půlrok 2025 k dispozici jen tržby za zboží (bez služeb a dopravy), meziroční růst tržeb proto vychází o něco vyšší.</li>}
        </Notes>
      </section>

      <TrendCard metrics={metrics} scope={scope} year={yearOfMonth(month)} metric={dash.metric} onMetric={(metric) => onDash({ metric })} />
      <ChannelsCard metrics={metrics} scope={scope} months={months} period={periodLabel(month, dash.span)} />
      <CostCard metrics={metrics} scope={scope} cmp={cmp} months={months} period={periodLabel(month, dash.span)} />
      <CampaignsCard akce={akce} finance={finance} auto={auto} pending={pending} scope={scope} months={months} period={periodLabel(month, dash.span)} onOpen={onOpenAkce} />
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
  delta: ReactNode
  before: string
  extra?: ReactNode
}

function Tile({ label, help, value, exact, delta, before, extra }: TileProps) {
  return (
    <div className="rounded-xl bg-surface p-3.5 ring-1 ring-line">
      <p className="flex items-center gap-1 text-xs font-semibold text-muted">{label}{help && <HelpDot text={help} label={`${label}: jak se počítá`} />}</p>
      <p className="mt-1 font-display text-2xl leading-tight font-semibold text-ink tabular-nums" title={exact}>{value}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted">{delta}<span>loni {before}</span></p>
      {extra && <p className="mt-0.5 text-xs text-muted">{extra}</p>}
    </div>
  )
}

function Tiles({ cmp }: { cmp: Comparison }) {
  const { now, before } = cmp
  const fulfilment = now.target && now.targetRevenue !== null ? now.targetRevenue / now.target : null
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Tile
        label="Tržby bez DPH" value={formatShortMoney(now.revenue)} exact={formatMoney(now.revenue)}
        delta={<Delta diff={change(now.revenue, before.revenue)} />} before={formatShortMoney(before.revenue)}
        extra={fulfilment !== null && <>plán {formatShortMoney(now.target)} · plnění <strong className="text-ink">{formatPercent(fulfilment, 1)}</strong></>}
      />
      <Tile label="Objednávky" value={formatCount(now.orders)} delta={<Delta diff={change(now.orders, before.orders)} />} before={formatCount(before.orders)} />
      <Tile label="Návštěvy" help="Sessions z GA4 se souhlasem (stejné číslo jako v měsíčním reportu)." value={formatShortCount(now.sessions)} exact={formatCount(now.sessions)} delta={<Delta diff={change(now.sessions, before.sessions)} />} before={formatShortCount(before.sessions)} />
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

// ---------- month to date ----------

function MtdCard({ metrics, scope }: { metrics: Metrics; scope: Scope }) {
  const months = useMemo(() => dailyMonths(metrics), [metrics])
  const [picked, setPicked] = useState<string | null>(null)
  const [view, setView] = useState<'total' | 'day'>('total')
  const [align, setAlign] = useState<YearAlign>('weekday')
  const month = picked && months.includes(picked) ? picked : months.at(-1)
  const data = useMemo(() => (month ? mtd(metrics, scope, month, align) : null), [metrics, scope, month, align])
  if (!month) return null
  const title = `${monthName(month)[0].toUpperCase()}${monthName(month).slice(1)} ${yearOfMonth(month)} po dnech`
  const picker = months.length > 1 && (
    <Segmented label="Měsíc po dnech" value={month} onChange={setPicked} options={months.map((m): [string, string] => [m, monthName(m)])} />
  )
  if (!data) {
    return (
      <Card label={title}>
        <SectionTitle action={picker}>{title}</SectionTitle>
        <p className="text-sm text-muted">Denní čísla jsou jen za e-shopy Růžový Slon a Kondomshop. Pro tento výběr nejsou.</p>
      </Card>
    )
  }
  const complete = data.through === data.points.at(-1)?.d
  const daily = view === 'day'
  const labels = data.points.map((p) => `${WEEKDAYS[weekday(p.d)]} ${formatDate(p.d, false)}`)
  const series: LineSeries[] = [
    { key: 'now', label: 'Letos', color: THIS_YEAR, primary: true, values: data.points.map((p) => (daily ? p.revenue : p.cumRevenue)) },
    { key: 'plan', label: 'Plán', color: PLAN, dashed: true, values: data.points.map((p) => (daily ? p.plan : p.cumPlan)) },
    { key: 'before', label: 'Loni', color: LAST_YEAR, values: data.points.map((p) => (daily ? p.lastYear : p.cumLastYear)) },
  ]
  const sameDays = align === 'date' ? 'stejným datům' : 'stejným dnům'
  const stat = 'rounded-xl bg-raised px-3 py-2.5'
  return (
    <Card label={title}>
      <SectionTitle
        note={`Tržby bez DPH ${daily ? 'za jednotlivé dny' : complete ? 'nasčítané den po dni' : 'od začátku měsíce (MTD)'}, ${complete ? 'celý měsíc' : `data k ${formatDate(data.through, false)}`}`}
        action={picker}
      >
        {title}
      </SectionTitle>
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-5">
          <div className={stat}>
            <dt className="text-xs font-semibold text-muted">{complete ? 'Tržby za měsíc' : 'Tržby od začátku měsíce'}</dt>
              <dd className="font-display text-2xl leading-tight font-semibold text-ink tabular-nums" title={formatMoney(data.revenue)}>{formatShortMoney(data.revenue)}</dd>
            {data.orders && <dd className="text-xs text-muted">{formatCount(data.orders.value)} objednávek</dd>}
          </div>
          <div className={stat}>
            <dt className="text-xs font-semibold text-muted">{complete ? 'Proti plánu' : 'Proti plánu k datu'}</dt>
            <dd className="text-lg"><Delta diff={change(data.revenue, data.planToDate)} /></dd>
            <dd className="text-xs text-muted">plán {formatShortMoney(data.planToDate)}</dd>
          </div>
          <div className={stat}>
            <dt className="text-xs font-semibold text-muted">{complete ? 'Proti loňsku' : `Proti ${sameDays} loni`}</dt>
            <dd className="text-lg"><Delta diff={change(data.revenue, data.lastYearToDate)} /></dd>
            <dd className="text-xs text-muted">loni {formatShortMoney(data.lastYearToDate)}</dd>
          </div>
          {!complete && (
            <div className={stat}>
              <dt className="flex items-center gap-1 text-xs font-semibold text-muted">Výhled měsíce <HelpDot text="Plán měsíce násobený tím, jak se zatím plní denní plán. Počítá se od třetího dne měsíce." label="Výhled měsíce: jak se počítá" /></dt>
              <dd className="text-lg font-semibold text-ink tabular-nums">{data.outlook === null ? '–' : formatShortMoney(data.outlook)}</dd>
              <dd className="text-xs text-muted">plán měsíce {formatShortMoney(data.monthPlan)}{data.lastYearMonth !== null && <> · loni {formatShortMoney(data.lastYearMonth)}</>}</dd>
            </div>
          )}
          {data.sessions && (
            <div className={stat}>
              <dt className="text-xs font-semibold text-muted">Návštěvy</dt>
              <dd className="text-lg font-semibold text-ink tabular-nums">{formatShortCount(data.sessions.value)}</dd>
              {data.sessions.through !== data.through && <dd className="text-xs text-muted">k {formatDate(data.sessions.through, false)}</dd>}
            </div>
          )}
        </dl>
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Segmented label="Zobrazení tržeb" value={view} onChange={setView} options={[['total', 'Nasčítaně'], ['day', 'Po dnech']]} />
            <Segmented label="Srovnání s loňskem" value={align} onChange={setAlign} options={[['weekday', 'Pondělí na pondělí'], ['date', 'Datum na datum']]} />
          </div>
          <Legend series={series} />
          <div className="mt-2">
            <LineChart
              series={series} labels={labels}
              ticks={data.points.map((_, i) => (i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : ''))}
              format={formatShortMoney} axisFormat={axisMoney} height={260}
              label={`${title}: tržby ${daily ? 'za jednotlivé dny' : 'nasčítané po dnech'}, letos, plán a loni`}
            />
          </div>
        </div>
      </div>
      <Notes>
        {data.missing.length > 0 && <li>Denní čísla nejsou pro: {data.missing.join(', ')}.</li>}
        {align === 'weekday'
          ? <li>Loni = stejné dny v týdnu před rokem (o 364 dní dřív), aby se víkendy srovnávaly s víkendy.</li>
          : <li>Loni = stejné datum před rokem. Dny v týdnu se nekryjí, víkend letos může vycházet proti všednímu dni loni.</li>}
        {align === 'date' && data.lastYearMonth === null && (
          <li>
            {data.points.every((p) => p.lastYear === null)
              ? 'Loňská čísla podle data zatím v datech nejsou. Doplní je příští obnova dat.'
              : 'Pro srovnání podle data chybí loňská čísla některého dne, proto není součet za loňsko.'}
          </li>
        )}
        <li>Den se započítá až dva dny po svém konci, do té doby k němu dobíhají faktury. I potom se ještě asi o 4 % zvedne.</li>
      </Notes>
    </Card>
  )
}

const axisMoney = (v: number) => (v >= 1e6 ? `${(v / 1e6).toLocaleString('cs-CZ')} mil.` : v >= 1e3 ? `${Math.round(v / 1e3).toLocaleString('cs-CZ')} tis.` : v.toLocaleString('cs-CZ'))
const axisCount = axisMoney
const axisPercent = (v: number) => `${(v * 100).toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} %`

// ---------- trend ----------

function TrendCard({ metrics, scope, year, metric, onMetric }: { metrics: Metrics; scope: Scope; year: number; metric: string; onMetric: (m: string) => void }) {
  const key: MetricKey = metric in METRICS ? (metric as MetricKey) : 'revenue'
  const def = METRICS[key]
  const data = useMemo(() => yearSeries(metrics, scope, year, key), [metrics, scope, year, key])
  const format = (v: number | null) => (def.kind === 'percent' ? formatPercent(v, def.digits ?? 1) : def.kind === 'count' ? formatCount(v) : def.digits ? formatMoney(v) : formatShortMoney(v))
  const series: LineSeries[] = [
    { key: 'now', label: String(year), color: THIS_YEAR, primary: true, values: data.now },
    { key: 'before', label: String(year - 1), color: LAST_YEAR, values: data.before },
  ]
  return (
    <Card label="Vývoj po měsících">
      <SectionTitle
        note={`${def.label}, ${year} proti ${year - 1}`}
        action={(
          <div className="w-56 max-w-full">
            <select aria-label="Metrika" className={inputClass} value={key} onChange={(e) => onMetric(e.target.value === 'revenue' ? '' : e.target.value)}>
              {(Object.keys(METRICS) as MetricKey[]).map((k) => <option key={k} value={k}>{METRICS[k].label}</option>)}
            </select>
          </div>
        )}
      >
        Vývoj po měsících
      </SectionTitle>
      <Legend series={series} />
      <div className="mt-2">
        <LineChart
          series={series} labels={MONTHS} ticks={MONTHS.map((_, i) => String(i + 1))}
          format={format} axisFormat={def.kind === 'percent' ? axisPercent : def.kind === 'count' ? axisCount : axisMoney}
          label={`${def.label} po měsících, ${year} a ${year - 1}`}
        />
      </div>
    </Card>
  )
}

// ---------- channels ----------

type SortKey = 'sessions' | 'revenue' | 'orders' | 'cost' | 'pno' | 'costPerSession' | 'conversion'

function ChannelsCard({ metrics, scope, months, period }: { metrics: Metrics; scope: Scope; months: string[]; period: string }) {
  const [by, setBy] = useState<'channel' | 'group'>('channel')
  const [group, setGroup] = useState('')
  const [sort, setSort] = useState<SortKey>('sessions')
  const available = useMemo(() => channelMarkets(metrics), [metrics])
  const markets = useMemo(() => scope.markets.filter((mk) => available.includes(mk)), [scope, available])
  const all = useMemo(() => channelStats(metrics, markets, months, by), [metrics, markets, months, by])
  const groups = useMemo(() => channelStats(metrics, markets, months, 'group').map((g) => g.channel), [metrics, markets, months])
  const gaps = useMemo(() => channelGaps(metrics, markets, months), [metrics, markets, months])
  if (markets.length === 0) {
    return (
      <Card label="Kanály">
        <SectionTitle>Kanály</SectionTitle>
        <p className="text-sm text-muted">Rozpad na kanály mají zdrojová data jen pro {available.join(' a ') || 'některé trhy'}. Vyber je nahoře ve výběru trhu.</p>
      </Card>
    )
  }
  if (gaps.length === months.length) {
    const newest = metrics.channels.reduce((a, c) => (markets.includes(c.market) && c.m > a ? c.m : a), '')
    return (
      <Card label="Kanály">
        <SectionTitle note={`${markets.join(' + ')} · ${period}`}>Kanály</SectionTitle>
        <p className="text-sm text-muted">Za toto období zdrojová tabulka rozpad na kanály nemá{newest ? `, poslední je za ${monthName(newest)} ${yearOfMonth(newest)}` : ''}. Tržby a návštěvy celkem jsou nahoře v hlavních číslech.</p>
      </Card>
    )
  }
  const shown = (by === 'channel' && group ? all.filter((c) => c.group === group) : all)
    .slice().sort((a, b) => (b[sort] ?? -1) - (a[sort] ?? -1))
  const max = Math.max(0, ...shown.map((c) => c.sessions))
  const total = shown.reduce((a, c) => ({ sessions: a.sessions + c.sessions, orders: a.orders + c.orders, revenue: a.revenue + c.revenue, cost: a.cost + c.cost }), { sessions: 0, orders: 0, revenue: 0, cost: 0 })
  const head = (key: SortKey, label: string) => (
    <th scope="col" aria-sort={sort === key ? 'descending' : undefined} className="px-2.5 py-2 text-right font-semibold whitespace-nowrap">
      <button type="button" onClick={() => setSort(key)} className={cx('rounded px-1 hover:text-ink', sort === key && 'text-ink underline decoration-2 underline-offset-4')}>{label}</button>
    </th>
  )
  return (
    <Card label="Kanály">
      <SectionTitle
        note={`${markets.join(' + ')} · ${period} · klik na záhlaví sloupce řadí`}
        action={(
          <div className="flex flex-wrap items-center gap-2">
            <Segmented label="Úroveň" value={by} onChange={(v) => { setBy(v); setGroup('') }} options={[['channel', 'Kanály'], ['group', 'Skupiny']]} />
            {by === 'channel' && (
              <div className="w-44">
                <select aria-label="Skupina kanálů" className={inputClass} value={group} onChange={(e) => setGroup(e.target.value)}>
                  <option value="">Všechny skupiny</option>
                  {groups.map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
            )}
          </div>
        )}
      >
        Kanály
      </SectionTitle>
      <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
        <table className="w-full min-w-[860px] text-[13px]">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th scope="col" className="sticky left-0 bg-surface py-2 pr-3 text-left font-semibold">{by === 'channel' ? 'Kanál' : 'Skupina'}</th>
              {head('sessions', 'Návštěvy')}
              <th scope="col" className="px-2.5 py-2 text-right font-semibold">Podíl</th>
              <th scope="col" className="px-2.5 py-2 text-right font-semibold">Meziročně</th>
              {head('orders', 'Objednávky')}
              {head('conversion', 'Konverze')}
              {head('revenue', 'Tržby')}
              <th scope="col" className="px-2.5 py-2 text-right font-semibold">Meziročně</th>
              {head('cost', 'Náklady')}
              {head('pno', 'PNO')}
              {head('costPerSession', 'Cena za návštěvu')}
            </tr>
          </thead>
          <tbody>
            {shown.map((c) => <ChannelRowView key={c.channel} c={c} max={max} />)}
          </tbody>
          <tfoot>
            <tr className="border-t border-line-strong font-semibold text-ink">
              <th scope="row" className="sticky left-0 bg-surface py-2 pr-3 text-left">Celkem</th>
              <td className="px-2.5 py-2 text-right tabular-nums">{formatCount(total.sessions)}</td>
              <td colSpan={2} />
              <td className="px-2.5 py-2 text-right tabular-nums">{formatCount(total.orders)}</td>
              <td className="px-2.5 py-2 text-right tabular-nums">{formatPercent(total.sessions > 0 ? total.orders / total.sessions : null, 2)}</td>
              <td className="px-2.5 py-2 text-right tabular-nums">{formatShortMoney(total.revenue)}</td>
              <td />
              <td className="px-2.5 py-2 text-right tabular-nums">{formatShortMoney(total.cost)}</td>
              <td className="px-2.5 py-2 text-right tabular-nums">{formatPercent(total.revenue > 0 ? total.cost / total.revenue : null, 1)}</td>
              <td className="px-2.5 py-2 text-right tabular-nums">{formatMoney(total.sessions > 0 ? total.cost / total.sessions : null)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <Notes>
        {gaps.length > 0 && <li className="text-warn">Rozpad na kanály chybí za: {gaps.map((m) => `${monthName(m)} ${yearOfMonth(m)}`).join(', ')}. Tabulka sčítá jen zbylé měsíce období, s hlavními čísly nahoře proto nesedí.</li>}
        <li>Náklady v této tabulce = útrata v reklamních systémech (Google Ads, Sklik, srovnávače). Newsletter, SMS, sociální sítě a affiliate tu náklady nemají, ty jsou níž v části Brand a Performance.</li>
        <li>Tržby kanálu = tržby e-shopu rozdělené podle podílu kanálu v GA4.</li>
      </Notes>
    </Card>
  )
}

function ChannelRowView({ c, max }: { c: ChannelStat; max: number }) {
  const cell = 'px-2.5 py-1.5 text-right text-ink tabular-nums'
  return (
    <tr className="border-b border-line last:border-0">
      <th scope="row" className="sticky left-0 bg-surface py-1.5 pr-3 text-left font-medium text-ink">
        {c.channel}
        {c.group !== c.channel && <span className="block text-[11px] font-normal text-faint">{c.group}</span>}
      </th>
      <td className="px-2.5 py-1.5"><BarCell value={c.sessions} max={max}>{formatCount(c.sessions)}</BarCell></td>
      <td className={cell}>{formatPercent(c.share, 1)}</td>
      <td className="px-2.5 py-1.5 text-right"><Delta diff={c.sessionsChange} /></td>
      <td className={cell}>{formatCount(c.orders)}</td>
      <td className={cell}>{formatPercent(c.conversion, 2)}</td>
      <td className={cell}>{formatShortMoney(c.revenue)}</td>
      <td className="px-2.5 py-1.5 text-right"><Delta diff={c.revenueChange} /></td>
      <td className={cell}>{c.cost > 0 ? formatShortMoney(c.cost) : '–'}</td>
      <td className={cell}>{formatPercent(c.pno, 1)}</td>
      <td className={cell}>{formatMoney(c.costPerSession)}</td>
    </tr>
  )
}

// ---------- Brand and Performance ----------

function CostCard({ metrics, scope, cmp, months, period }: { metrics: Metrics; scope: Scope; cmp: Comparison; months: string[]; period: string }) {
  const lines = useMemo(() => costLines(metrics, cmp.markets, scope.shared, months, scope.whole), [metrics, cmp.markets, scope, months])
  const withPlan = lines.some((l) => (l.plan ?? 0) > 0)
  const of = (tag: string) => lines.filter((l) => l.tag === tag)
  const total = (tag: string, key: 'actual' | 'before' | 'plan') => of(tag).reduce((a, l) => a + (l[key] ?? 0), 0)
  if (lines.length === 0) {
    return (
      <Card label="Brand a Performance">
        <SectionTitle>Brand a Performance</SectionTitle>
        <p className="text-sm text-muted">Pro tento výběr nejsou ve finančním plánu žádné náklady.</p>
      </Card>
    )
  }
  const cell = 'px-2.5 py-1.5 text-right tabular-nums'
  const row = (label: ReactNode, actual: number, plan: number | null, before: number, strong = false) => (
    <>
      <th scope="row" className={cx('py-1.5 pr-3 text-left', strong ? 'font-bold text-ink' : 'pl-5 font-medium text-ink')}>{label}</th>
      <td className={cx(cell, 'text-ink', strong && 'font-bold')}>{formatMoney(actual)}</td>
      {withPlan && <td className={cx(cell, 'text-muted')}>{plan ? formatMoney(plan) : '–'}</td>}
      {withPlan && <td className={cx(cell, 'text-muted')}>{plan ? formatPercent(actual / plan, 0) : '–'}</td>}
      <td className={cx(cell, 'text-muted')}>{before ? formatMoney(before) : '–'}</td>
      <td className="px-2.5 py-1.5 text-right"><Delta diff={change(actual, before || null)} good="none" /></td>
    </>
  )
  return (
    <Card label="Brand a Performance">
      <SectionTitle note={`Náklady na reklamu podle finančního plánu marketingu · ${period}`}>Brand a Performance</SectionTitle>
      <SplitBar
        label="Rozdělení nákladů na reklamu" format={formatShortMoney}
        segments={[
          { key: 'Brand', label: 'Brand', value: total('Brand', 'actual'), color: BRAND },
          { key: 'Performance', label: 'Performance', value: total('Performance', 'actual'), color: PERFORMANCE },
        ]}
      />
      <div className="-mx-4 mt-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
        <table className="w-full min-w-[560px] text-[13px]">
          <thead className="text-xs text-muted">
            <tr className="border-b border-line">
              <th scope="col" className="py-2 pr-3 text-left font-semibold">Položka</th>
              <th scope="col" className="px-2.5 py-2 text-right font-semibold">Skutečnost</th>
              {withPlan && <th scope="col" className="px-2.5 py-2 text-right font-semibold">Plán</th>}
              {withPlan && <th scope="col" className="px-2.5 py-2 text-right font-semibold">Čerpání</th>}
              <th scope="col" className="px-2.5 py-2 text-right font-semibold">Loni</th>
              <th scope="col" className="px-2.5 py-2 text-right font-semibold">Meziročně</th>
            </tr>
          </thead>
          {(['Brand', 'Performance'] as const).map((tag) => of(tag).length > 0 && (
            <tbody key={tag}>
              <tr className="border-b border-line bg-raised/60">
                {row(<span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: tag === 'Brand' ? BRAND : PERFORMANCE }} aria-hidden />{tag}</span>, total(tag, 'actual'), withPlan ? total(tag, 'plan') : null, total(tag, 'before'), true)}
              </tr>
              {of(tag).map((l) => <tr key={l.line} className="border-b border-line">{row(l.line, l.actual, l.plan, l.before)}</tr>)}
            </tbody>
          ))}
          {of('Ostatní').length > 0 && (
            <tbody>
              <tr className="text-muted">
                {row(<span className="font-medium text-muted">Mimo reklamu</span>, total('Ostatní', 'actual'), withPlan ? total('Ostatní', 'plan') : null, total('Ostatní', 'before'))}
              </tr>
            </tbody>
          )}
        </table>
      </div>
      <Notes>
        <li>Štítky Brand a Performance jsou převzaté z finančního plánu marketingu. PNO se počítá jen z Brand + Performance.</li>
        {of('Ostatní').length > 0 && <li>Mimo reklamu: {of('Ostatní').map((l) => l.line).join(', ')}. Do PNO se nepočítá.</li>}
        {withPlan && <li>Plán = finanční plán na ten rok. Je vedený po účtech, ne po zemích, proto se ukazuje jen u výběru za všechny e-shopy nebo celou firmu.</li>}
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
  months: string[]
  period: string
  onOpen: (id: string) => void
}

function CampaignsCard({ akce, finance, auto, pending, scope, months, period, onOpen }: CampaignsProps) {
  const from = iso(yearOfMonth(months[0]), month0Of(months[0]), 1)
  const lastMonth = months[months.length - 1]
  const to = iso(yearOfMonth(lastMonth), month0Of(lastMonth), daysInMonth(yearOfMonth(lastMonth), month0Of(lastMonth)))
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
            <li><strong className="text-ink">Cena za návštěvu</strong>: Performance náklady děleno návštěvami (GA4 se souhlasem).</li>
            <li><strong className="text-ink">Meziročně</strong>: stejné období loni, jen za trhy, které mají data v obou obdobích.</li>
            <li><strong className="text-ink">Zhlédnutí a dosah</strong>: zdrojové tabulky je neobsahují. Cena za zhlédnutí se počítá u kampaní z čísel vyplněných ve vyhodnocení.</li>
            <li><strong className="text-ink">Kampaně</strong>: tržby, objednávky a návštěvy za dny kampaně v jejích zemích se počítají samy z denních dat. Jakmile je někdo zapíše do vyhodnocení ručně, počítá se jen s ručními čísly.</li>
          </ul>
        </div>
      </div>
    </details>
  )
}
