import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { HISTORY_SHEETS, loadCompetitorHistory, ORDER_TABS, sheetUrl, SOV_TABS, type CompetitorHistory, type HistoryReader, type HistorySheet } from '../data/competitorHistory'
import { isOwnBrand, manualPromos, type Promo } from '../lib/competitorHistory'
import {
  byName, discountCoverage, discountPeriods, filterLog, heatBounds, heatmap, marketsOf, MIN_FOR_MEDIAN, monthRange, monthsText, orderChart, ORDER_LINES, orderMarkets, orderTable, OUR_GROUP, pct, plural,
  profiles, shorten, sovChart, sovMarkets, sovSlots, sovTable, summarize, withOurGroup, yearsOf, type OrderRow, type SovSeries,
} from '../lib/competitorReport'
import { formatDate, formatRange, MONTHS, yearOf, type ISODate } from '../lib/dates'
import { Empty, Toggle } from './common'
import { DepthBars, heatLegend, HeatMap, Legend, monthLong, oneDecimal, share, SovLines } from './competitorCharts'
import { type Ctx } from './ctx'
import './competitorReport.css'

/** Filter value for records whose country cannot be told from the competitor's name. */
const NO_MARKET = '?'
const COUNTRY: Record<string, string> = { CZ: 'Česko', SK: 'Slovensko', HU: 'Maďarsko', RO: 'Rumunsko', SI: 'Slovinsko', HR: 'Chorvatsko', BG: 'Bulharsko', PL: 'Polsko', AT: 'Rakousko', DE: 'Německo' }
const IN_MONTH = ['v lednu', 'v únoru', 'v březnu', 'v dubnu', 'v květnu', 'v červnu', 'v červenci', 'v srpnu', 'v září', 'v říjnu', 'v listopadu', 'v prosinci']
/** '2026-11' → 'v listopadu 2026' */
const inMonth = (month: string): string => `${IN_MONTH[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`
/** '2026-11' → '11/2026', for narrow column heads */
const monthNumber = (month: string): string => `${Number(month.slice(5, 7))}/${month.slice(0, 4)}`
const PAGE = 50
/** Competitor lines in the share-of-voice chart that can have a colour of their own. */
const SOV_COLOURS = 5

const records = (n: number): string => `${n} ${plural(n, 'zápis', 'zápisy', 'zápisů')}`
const quoted = (tabs: string[]): string => `${tabs.length === 1 ? 'list' : 'listy'} ${tabs.map((t) => `„${t}“`).join(', ')}`

// One read of the two sheets per reader, shared by every visit of the view until somebody asks for a fresh one.
const loaded = new WeakMap<HistoryReader, Promise<CompetitorHistory>>()

function useHistory(read: HistoryReader | undefined): { history: CompetitorHistory | null; loading: boolean; reload: () => void } {
  const [state, setState] = useState<{ history: CompetitorHistory | null; loading: boolean }>({ history: null, loading: read != null })
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (!read) return
    let alive = true
    let pending = loaded.get(read)
    if (!pending) { pending = loadCompetitorHistory(read); loaded.set(read, pending) }
    pending.then((history) => { if (alive) setState({ history, loading: false }) }, () => { if (alive) setState({ history: null, loading: false }) })
    return () => { alive = false }
  }, [read, turn])
  const reload = () => {
    if (!read) return
    loaded.delete(read)
    setState((s) => ({ ...s, loading: true }))
    setTurn((t) => t + 1)
  }
  return { ...state, reload }
}

/** What a figure covers: the period, the countries and where the rows come from. */
function Scope({ period, where, source }: { period?: string; where?: string; source: string }) {
  return (
    <p className="cr-scope">
      {period && <span><b>Období:</b> {period}</span>}
      {where && <span><b>Země:</b> {where}</span>}
      <span><b>Zdroj:</b> {source}</span>
    </p>
  )
}

export function CompetitorReport({ ctx }: { ctx: Ctx }) {
  const { history, loading, reload } = useHistory(ctx.history)
  const [market, setMarket] = useState('')
  const [log, setLog] = useState<LogState>({ search: '', competitor: '', year: null })
  const logRef = useRef<HTMLDivElement>(null)

  const brands = useMemo(() => [...new Set(ctx.data.lists.markets.map((m) => m.brand).filter(Boolean))], [ctx.data.lists.markets])
  const manual = useMemo(() => manualPromos(ctx.competitors), [ctx.competitors])
  const everything = useMemo(() => [...manual, ...(history?.promos ?? [])], [manual, history])
  // The older sheet also has a column for our own shop; the report is about competitors only.
  const rivals = useMemo(() => everything.filter((p) => !isOwnBrand(p.competitor, brands)), [everything, brands])
  const markets = useMemo(() => marketsOf(rivals), [rivals])
  const unplaced = rivals.some((p) => !p.market)
  const picked = market === NO_MARKET ? unplaced : market === '' || markets.includes(market)
  const current = picked ? market : ''
  const scoped = useMemo(() => (current === '' ? rivals : rivals.filter((p) => (current === NO_MARKET ? !p.market : p.market === current))), [rivals, current])
  const watch = useMemo(() => ctx.data.lists.competitors.filter((c) => c.watch && (current === '' || c.country.trim().toUpperCase() === current)), [ctx.data.lists.competitors, current])

  if (loading) return <div className="cr"><p className="muted" role="status">Načítám starší tabulky o konkurenci…</p></div>

  const where = current === '' ? (markets.length ? `všechny (${markets.join(', ')})` : 'všechny') : current === NO_MARKET ? 'neurčená' : current
  const manualCount = scoped.filter((p) => p.origin === 'manual').length
  const source = [
    manualCount ? `ruční zápisy v plánu (${manualCount})` : '',
    scoped.length - manualCount ? `tabulka „${HISTORY_SHEETS.tracking.name}“ (${scoped.length - manualCount})` : '',
  ].filter(Boolean).join(' a ') || 'zatím žádný zápis'
  const dates = scoped.map((p) => p.from).sort()
  const span = dates.length ? formatRange(dates[0], dates[dates.length - 1]) : ''
  const problems = history?.problems ?? []
  const trackingDown = problems.some((p) => p.sheet === 'tracking')

  const pick = (competitor: string, year: number) => {
    setLog({ search: '', competitor, year })
    logRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="cr">
      <p className="cr-note">
        Report počítá jen to, co si někdo zapsal: ruční zápisy v plánu a starší tabulku „{HISTORY_SHEETS.tracking.name}“. Úplný přehled akcí konkurence to není.
        Kde zápis chybí, nikdo nic nezapsal. Neznamená to, že konkurence nic nedělala.
      </p>
      {problems.map((p) => (
        <p key={`${p.sheet}-${p.text}`} className="cr-problem">
          <span><b>{HISTORY_SHEETS[p.sheet].name}</b>, {quoted(p.tabs)}: {p.text} Zbytek reportu funguje dál bez nich.</span>
          <button type="button" className="btn small" onClick={reload}>Zkusit znovu</button>
        </p>
      ))}
      {(markets.length > 1 || unplaced) && (
        <div className="chipset">
          <span className="label">Země</span>
          <button type="button" className="chip" aria-pressed={current === ''} onClick={() => setMarket('')}>Všechny</button>
          {markets.map((m) => <button key={m} type="button" className="chip" aria-pressed={current === m} title={COUNTRY[m]} onClick={() => setMarket(current === m ? '' : m)}>{m}</button>)}
          {unplaced && <button type="button" className="chip" aria-pressed={current === NO_MARKET} title="Z názvu konkurenta nejde poznat zemi" onClick={() => setMarket(current === NO_MARKET ? '' : NO_MARKET)}>neurčená</button>}
          <span className="hint">Platí pro celý report kromě objednávek e-shopů a podílu hlasu, ty mají vlastní přepínač.</span>
        </div>
      )}

      <SummaryPanel promos={scoped} today={ctx.today} where={where} source={source} />
      <OrdersPanel key={`orders-${current}`} history={history} brands={brands} market={current} noReader={ctx.history == null} />
      <ProfilesPanel promos={scoped} watch={watch} where={where} source={source} span={span} />
      <CalendarPanel promos={scoped} today={ctx.today} where={where} source={source} onPick={pick} />
      <DepthPanel promos={scoped} where={where} source={source} span={span} />
      <SovPanel key={current} history={history} brands={brands} market={current} today={ctx.today} noReader={ctx.history == null} />
      {scoped.length > 0 && (
        <div ref={logRef} style={{ scrollMarginTop: 12 }}>
          <LogPanel promos={scoped} state={log} setState={setLog} where={where} source={source} />
        </div>
      )}
      <AboutPanel history={history} manual={manual.length} own={everything.length - rivals.length} trackingDown={trackingDown} reload={ctx.history ? reload : undefined} />
    </div>
  )
}

// ---------- 1. summary ----------

function SummaryPanel({ promos, today, where, source }: { promos: Promo[]; today: ISODate; where: string; source: string }) {
  const s = useMemo(() => summarize(promos, today), [promos, today])
  return (
    <div className="panel">
      <div className="head"><h2>Shrnutí</h2></div>
      <p className="cr-lead">{s.headline}</p>
      <div className="cr-windows">
        {s.lines.map((l) => (
          <div key={l.key} className={`cr-window${l.count ? '' : ' none'}`}>
            <div className="k">{l.label} <span className="when">{l.period}</span></div>
            <div>{l.text}</div>
          </div>
        ))}
      </div>
      <div className="cr-ahead">
        <h3>Co dělali loni v příštích 6 týdnech <span className="when">příštích 6 týdnů je {s.ahead.period}</span></h3>
        <p>{s.ahead.text}</p>
        {s.ahead.years.map((y) => (
          <div key={y.yearsBack} className="cr-ahead-year">
            <div><b>{y.label}</b> <span className="when">{y.period}</span></div>
            <div>{y.text}</div>
            {y.examples.length > 0 && (
              <ul>
                {y.examples.map((p, i) => (
                  <li key={i}>
                    <span className="num">{formatRange(p.from, p.to)}</span> · <b>{p.competitor}</b>{p.discount != null && <> · až {pct(p.discount)}</>} · <span className="muted">{shorten(p.what, 110)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      <Scope period={`počítáno k ${formatDate(today)}, přesné dny jsou u každé věty`} where={where} source={source} />
    </div>
  )
}

// ---------- 2. who we watch ----------

function ProfilesPanel({ promos, watch, where, source, span }: { promos: Promo[]; watch: { name: string; country: string }[]; where: string; source: string; span: string }) {
  const list = useMemo(() => profiles(promos, watch), [promos, watch])
  const ys = yearsOf(promos)
  const years = ys.length ? Array.from({ length: ys[ys.length - 1] - ys[0] + 1 }, (_, i) => ys[0] + i) : []
  if (!list.length) return null
  return (
    <div className="panel">
      <div className="head"><h2>Koho sledujeme</h2><span className="hint">{list.length} {plural(list.length, 'konkurent', 'konkurenti', 'konkurentů')}, podle počtu zápisů</span></div>
      <div className="scroll-x cr-table">
        <table className="t">
          <thead>
            <tr>
              <th>Konkurent</th><th>Země</th><th className="r">Zápisů</th>
              {years.map((y) => <th key={y} className="r">{y}</th>)}
              <th className="r">Medián slevy</th><th>Obvykle aktivní</th><th>Naposledy zapsáno</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.name}>
                <td style={{ whiteSpace: 'nowrap' }}><b>{p.name}</b>{p.watched && <span className="pill accent" style={{ marginLeft: 8 }}>sledujeme</span>}</td>
                <td>{p.markets.join(', ') || <span className="faint">neurčená</span>}</td>
                <td className="r num">{p.total || <span className="faint">žádný</span>}</td>
                {years.map((y) => <td key={y} className={`r num${p.perYear.get(y) ? '' : ' none'}`}>{p.perYear.get(y) ?? '–'}</td>)}
                <td className="r num" style={{ whiteSpace: 'nowrap' }}>
                  {p.medianDiscount != null ? <>{pct(p.medianDiscount)} <span className="faint">z {p.withDiscount}</span></> : <span className="faint">neuvedena</span>}
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>{monthsText(p.usualMonths) || <span className="faint">–</span>}</td>
                <td style={{ minWidth: 300 }}>
                  {p.last ? <><span className="num">{formatDate(p.last.from)}</span> <span className="muted">{shorten(p.last.what, 70)}</span></> : <span className="faint">zatím nic</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint">
        Čísla u let jsou počty zápisů, pomlčka znamená rok bez zápisu. Medián slevy je z těch zápisů, které uvádějí procenta (počet je za „z“).
        „Obvykle aktivní“ jsou měsíce, kdy má konkurent zápis aspoň v polovině let, ze kterých o něm něco máme.
      </p>
      <Scope period={span} where={where} source={source} />
    </div>
  )
}

// ---------- 3. calendar ----------

function CalendarPanel({ promos, today, where, source, onPick }: { promos: Promo[]; today: ISODate; where: string; source: string; onPick: (competitor: string, year: number) => void }) {
  const withRecords = useMemo(() => yearsOf(promos), [promos])
  const [chosen, setChosen] = useState<number | null>(null)
  const options = withRecords.length ? Array.from({ length: withRecords[withRecords.length - 1] - withRecords[0] + 1 }, (_, i) => withRecords[withRecords.length - 1] - i) : []
  // Start on the latest year that has something to show.
  const latest = [...withRecords].reverse().find((y) => y <= yearOf(today)) ?? withRecords[withRecords.length - 1]
  const year = chosen != null && options.includes(chosen) ? chosen : latest
  const { rows, max } = useMemo(() => (year == null ? { rows: [], max: 0 } : heatmap(promos, year)), [promos, year])
  const bounds = heatBounds(max)
  if (year == null) return null
  const total = rows.reduce((n, r) => n + r.total, 0)
  return (
    <div className="panel">
      <div className="head">
        <h2>Kalendář akcí konkurence</h2>
        <select aria-label="Rok" value={year} onChange={(e) => setChosen(Number(e.target.value))}>
          {options.map((y) => <option key={y} value={y}>{y}{withRecords.includes(y) ? '' : ' (bez zápisů)'}</option>)}
        </select>
        {rows.length > 0 && <span className="hint">{records(total)} u {rows.length} {plural(rows.length, 'konkurenta', 'konkurentů', 'konkurentů')}</span>}
      </div>
      {rows.length ? (
        <>
          <Legend title="Zápisů za měsíc" items={heatLegend(bounds)} />
          <HeatMap rows={rows} bounds={bounds} year={year} onPick={(name) => onPick(name, year)} />
          <p className="hint">Číslo je počet zápisů, které v tom měsíci začínají. Najeď na pole a uvidíš nejhlubší slevu a kanály. Kliknutím si dole vyfiltruješ zápisy toho konkurenta.</p>
        </>
      ) : <Empty title={`V roce ${year} nemáme žádný zápis`}>Nikdo tehdy nic nezapsal. O tom, co konkurence dělala, to nic neříká.</Empty>}
      <Scope period={`rok ${year}`} where={where} source={source} />
    </div>
  )
}

// ---------- 4. discount depth ----------

function DepthPanel({ promos, where, source, span }: { promos: Promo[]; where: string; source: string; span: string }) {
  const [by, setBy] = useState<'year' | 'quarter'>('year')
  const coverage = discountCoverage(promos)
  const periods = useMemo(() => discountPeriods(promos, by), [promos, by])
  if (!coverage.records) return null
  if (!coverage.enough) {
    return (
      <p className="cr-skip">
        <b>Hloubka slev v čase tu není.</b> Slevu v procentech uvádí jen {coverage.withDiscount} z celkových {coverage.records} zápisů, na poctivé srovnání je to málo.
      </p>
    )
  }
  return (
    <div className="panel">
      <div className="head">
        <h2>Hloubka slev v čase</h2>
        <Toggle label="Po čem" value={by} onChange={setBy} options={[['year', 'Roky'], ['quarter', 'Čtvrtletí']]} />
      </div>
      <Legend items={[{ key: 'median', label: 'medián slevy', className: 'box', color: 'var(--cr-bar)' }, { key: 'max', label: 'nejhlubší sleva', className: 'tick' }]} />
      <DepthBars periods={periods} />
      <p className="hint">
        Hloubka je nejvyšší procento, které zápis zmiňuje (u „až 50 %“ tedy 50). Slevu uvádí {coverage.withDiscount} z celkových {coverage.records} zápisů, ostatní se sem nepočítají.
        Medián ukazujeme, jen když má období aspoň {MIN_FOR_MEDIAN} zápisy se slevou.
      </p>
      <Scope period={span} where={where} source={source} />
    </div>
  )
}

// ---------- orders of the e-shops ----------

const whole = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 })
const count = (n: number): string => whole.format(n)
/** '+5,6 %', '−12,0 %' */
const signedPct = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${oneDecimal(Math.abs(n))}\u00a0%`

/** Axis ticks of the change chart: '+40 %', '−20 %' */
const wholePct = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${whole.format(Math.abs(n))}\u00a0%`
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

function Change({ value }: { value: number | null }) {
  return value != null ? <b>{signedPct(value)}</b> : <span className="faint">–</span>
}

function OrdersPanel({ history, brands, market, noReader }: { history: CompetitorHistory | null; brands: string[]; market: string; noReader: boolean }) {
  const isOwn = useMemo(() => (shop: string) => shop === OUR_GROUP || isOwnBrand(shop, brands), [brands])
  const points = useMemo(() => withOurGroup(history?.orders ?? [], isOwn), [history, isOwn])
  const available = useMemo(() => orderMarkets(points), [points])
  const [chosen, setChosen] = useState<string | null>(null)
  const [mode, setMode] = useState<'orders' | 'yoy'>('orders')
  const shown = chosen && available.includes(chosen) ? chosen : available.includes(market) ? market : available[0]
  const chart = useMemo(() => orderChart(points, shown ?? '', isOwn, mode), [points, shown, isOwn, mode])
  const table = useMemo(() => orderTable(points, shown ?? '', isOwn), [points, shown, isOwn])
  const monthly = useMemo(() => {
    const mine = points.filter((p) => p.market === shown)
    if (!mine.length) return { months: [] as string[], shops: [] as string[], value: new Map<string, number>() }
    const sorted = mine.map((p) => p.month).sort()
    const total = new Map<string, number>()
    for (const p of mine) total.set(p.shop, (total.get(p.shop) ?? 0) + p.orders)
    return {
      months: monthRange(sorted[0], sorted[sorted.length - 1]).reverse(),
      shops: [...total.keys()].sort((a, b) => total.get(b)! - total.get(a)! || byName(a, b)),
      value: new Map(mine.map((p) => [`${p.shop}|${p.month}`, p.orders])),
    }
  }, [points, shown])

  if (!available.length || !shown || !table.month) {
    if (noReader || history?.problems.some((p) => p.sheet === 'tracking' && p.tabs.some((t) => ORDER_TABS.some((o) => o.tab === t)))) return null
    return <p className="cr-skip"><b>Objednávky e-shopů tu nejsou.</b> V listech {ORDER_TABS.map((t) => `„${t.tab}“`).join(' a ')} tabulky „{HISTORY_SHEETS.tracking.name}“ nejsou žádné měsíce, které by šly přečíst.</p>
  }

  const month = table.month
  const lines = [...(chart.hero ? [chart.hero] : []), ...chart.others]
  const colorOf = (s: SovSeries): string => (s === chart.hero ? 'var(--cr-hero)' : `var(--cr-s${chart.others.indexOf(s) + 1})`)
  const colorOfShop = (shop: string): string | null => { const s = lines.find((l) => l.key === shop); return s ? colorOf(s) : null }
  const hero = table.group ?? table.rows.find((r) => r.shop === chart.hero?.key) ?? table.rows.find((r) => r.own)
  const rivals = table.rivals
  const months = chart.months
  const period = months.length ? `${monthLong(months[0])} – ${monthLong(months[months.length - 1])}` : ''
  const year = Number(month.slice(0, 4))
  const monthName = MONTHS[Number(month.slice(5, 7)) - 1]
  const ytd = table.ytdMonths > 1
  const ytdName = ytd ? `leden–${MONTHS[table.ytdMonths - 1]}` : ''
  const tabOf = ORDER_TABS.find((t) => t.market === shown)?.tab
  const label = `${mode === 'orders' ? 'Objednávky e-shopů za měsíc' : 'Meziroční změna objednávek e-shopů'}, ${COUNTRY[shown] ?? shown}, ${period}.`
  const ours = table.rows.filter((r) => r.own)
  const theirs = table.rows.filter((r) => !r.own)
  /** Competitors with numbers this year or last that cannot be compared in the latest month. */
  const unknown = theirs.filter((r) => (r.latest == null || r.yearAgo == null) && (r.latest != null || r.ytd != null)).length
  const partial = (r: OrderRow) => r.ytdChange != null && r.ytdMonths < table.ytdMonths
  const ytdMark = (r: OrderRow) => partial(r) && <sup className="faint" title={`Jen ${r.ytdMonths} ${plural(r.ytdMonths, 'měsíc', 'měsíce', 'měsíců')}, které jsou v obou letech.`}>*</sup>
  // The full table has both years side by side; the narrow one (phones) keeps this year and the changes, and leaves
  // out the country ending of the shops, the country switch already says it.
  const ending = `.${shown.toLowerCase()}`
  const name = (shop: string, narrow: boolean): string => (narrow && shop.toLowerCase().endsWith(ending) ? shop.slice(0, -ending.length) : shop)
  const row = (r: OrderRow, kind: 'group' | 'ours' | 'sub' | 'rival', narrow: boolean) => (
    <tr key={r.shop} className={kind === 'group' ? 'group' : kind === 'sub' ? 'sub' : undefined}>
      <td>
        <span className="cr-brand"><span className={`sw${colorOfShop(r.shop) ? '' : ' off'}`} style={{ background: colorOfShop(r.shop) ?? undefined }} />{kind === 'group' || kind === 'ours' ? <b>{name(r.shop, narrow)}</b> : name(r.shop, narrow)}</span>
      </td>
      <td className="r num">{r.latest != null ? count(r.latest) : <span className="faint" title="V tomhle měsíci tabulka číslo nemá.">{r.last ? `naposledy ${monthNumber(r.last)}` : '–'}</span>}</td>
      {!narrow && <td className="r num">{r.yearAgo != null ? count(r.yearAgo) : <span className="faint">–</span>}</td>}
      <td className="r num nowrap"><Change value={r.change} /></td>
      {ytd && !narrow && (
        <>
          <td className="r num start">{r.ytd != null ? count(r.ytd) : <span className="faint">–</span>}</td>
          <td className="r num">{r.ytdBefore != null ? count(r.ytdBefore) : <span className="faint">–</span>}</td>
        </>
      )}
      {ytd && <td className="r num nowrap"><Change value={r.ytdChange} />{ytdMark(r)}</td>}
    </tr>
  )
  const body = (narrow: boolean) => (
    <>
      <tbody>
        {table.group && row(table.group, 'group', narrow)}
        {ours.map((r) => row(r, table.group ? 'sub' : 'ours', narrow))}
        {theirs.map((r) => row(r, 'rival', narrow))}
      </tbody>
      {rivals && <tfoot>{row({ ...rivals, shop: `Konkurence celkem (${rivals.shops})` }, 'rival', narrow)}</tfoot>}
    </>
  )

  return (
    <div className="panel">
      <div className="head">
        <h2>Objednávky e-shopů</h2>
        {available.length > 1 && <Toggle label="Země" value={shown} onChange={setChosen} options={available.map((m): [string, string] => [m, COUNTRY[m] ?? m])} />}
        <Toggle label="Graf" value={mode} onChange={setMode} options={[['orders', 'Počet za měsíc'], ['yoy', 'Meziroční změna']]} />
      </div>
      {(hero || rivals) && (
        <div className="cr-orders-kpi">
          {hero && (
            <div className="ours">
              <span className="muted">{hero.shop === OUR_GROUP ? <><b>Naše skupina</b> ({ours.length} {plural(ours.length, 'e-shop', 'e-shopy', 'e-shopů')})</> : <b>{hero.shop}</b>}, {monthName} {year}</span>
              <b>{hero.change != null ? signedPct(hero.change) : '–'}</b>
              <span>{hero.latest != null ? `${count(hero.latest)} objednávek` : 'letos bez dat'}{hero.change == null && hero.latest != null && ', loni bez dat'}{ytd && hero.ytdChange != null && <>, od ledna <Change value={hero.ytdChange} />{ytdMark(hero)}</>}</span>
            </div>
          )}
          {rivals && (
            <div>
              <span className="muted"><b>Konkurence</b> ({rivals.shops} {plural(rivals.shops, 'e-shop', 'e-shopy', 'e-shopů')}{unknown > 0 && `, ${unknown} bez srovnání`}), {monthName} {year}</span>
              <b>{rivals.change != null ? signedPct(rivals.change) : '–'}</b>
              <span>{count(rivals.latest!)} objednávek{ytd && rivals.ytdChange != null && <>, od ledna <Change value={rivals.ytdChange} />{ytdMark(rivals)}</>}</span>
            </div>
          )}
        </div>
      )}
      <Legend items={lines.map((s) => ({ key: s.key, label: s === chart.hero ? <b>{s.label}</b> : s.label, color: colorOf(s) }))} />
      {months.length ? (
        <SovLines
          chart={chart} colorOf={colorOf} label={label}
          scale={mode === 'orders' ? 'count' : 'change'}
          format={mode === 'orders' ? count : signedPct}
          tick={mode === 'orders' ? count : wholePct}
        />
      ) : <Empty title="Meziroční změna zatím nejde spočítat">Žádný e-shop nemá číslo ve stejném měsíci dvou let po sobě.</Empty>}
      <p className="hint">{mode === 'orders' ? `V grafu je ${table.group ? 'naše skupina' : 'náš největší e-shop'} a ${ORDER_LINES} největších konkurentů, všichni jsou v tabulce.` : 'Změna proti stejnému měsíci loni. Nula = stejně jako loni.'}</p>
      <div className="scroll-x cr-orders-wide">
        <table className="t cr-orders">
          <thead>
            <tr>
              <th rowSpan={2}>E-shop</th>
              <th colSpan={3} className="c grp">{capital(monthName)}</th>
              {ytd && <th colSpan={3} className="c grp">{capital(ytdName)}</th>}
            </tr>
            <tr>
              <th className="r">{year}</th><th className="r">{year - 1}</th><th className="r">Změna</th>
              {ytd && <><th className="r start">{year}</th><th className="r">{year - 1}</th><th className="r">Změna</th></>}
            </tr>
          </thead>
          {body(false)}
        </table>
      </div>
      <div className="scroll-x cr-orders-narrow">
        <table className="t cr-orders">
          <thead>
            <tr>
              <th>E-shop</th>
              <th className="r">{monthNumber(month)}</th>
              <th className="r">Změna</th>
              {ytd && <th className="r" title={`${capital(ytdName)} ${year} proti ${year - 1}`}>Od ledna</th>}
            </tr>
          </thead>
          {body(true)}
        </table>
      </div>
      <p className="hint">
        Změna = proti stejnému období loni.{table.group && ` Naše skupina = ${ours.map((r) => r.shop).join(' + ')}.`}
        {[table.group, rivals, ...table.rows].some((r) => r && partial(r)) && ' * Jen měsíce, které jsou v obou letech.'}
      </p>
      <details className="more">
        <summary>Jak se to počítá</summary>
        <p className="hint">
          Čísla jsou počty objednávek za měsíc ze sloupců „Objednáno kusů“. U konkurence jde o odhad ze zkušebních objednávek: o kolik za měsíc narostlo číslo objednávky.
          Prázdná buňka nebo text (třeba „nová číselná řada“, když e-shop změnil číslování) znamená bez dat. Nic nedopočítáváme, v grafu je na tom místě mezera.
          Od ledna srovnáváme jen měsíce, které má e-shop v obou letech. Konkurence celkem sčítá e-shopy, které mají číslo v obou porovnávaných měsících.
          Naše skupina sčítá naše e-shopy v zemi. Každý se počítá od svého prvního čísla v tabulce. Když pak některému z nich v měsíci číslo chybí, skupina ten měsíc číslo nemá.
        </p>
      </details>
      <details className="more">
        <summary>Celá tabulka po měsících</summary>
        <div className="scroll-x">
          <table className="t">
            <thead><tr><th>Měsíc</th>{monthly.shops.map((shop) => <th key={shop} className="r">{isOwn(shop) ? <b>{shop}</b> : shop}</th>)}</tr></thead>
            <tbody>
              {monthly.months.map((m) => (
                <tr key={m}>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>{monthLong(m)}</td>
                  {monthly.shops.map((shop) => { const v = monthly.value.get(`${shop}|${m}`); return <td key={shop} className={`r num${v == null ? ' none' : ''}`}>{v != null ? count(v) : '–'}</td> })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <Scope period={period} where={COUNTRY[shown] ?? shown} source={`tabulka „${HISTORY_SHEETS.tracking.name}“${tabOf ? `, list „${tabOf}“` : ''}`} />
    </div>
  )
}

// ---------- 5. share of voice ----------

/** Change in percentage points: '+5,5 p. b.' */
const signed = (n: number): string => `${n > 0 ? '+' : n < 0 ? '−' : ''}${oneDecimal(Math.abs(n))}\u00a0p.\u00a0b.`

function SovPanel({ history, brands, market, today, noReader }: { history: CompetitorHistory | null; brands: string[]; market: string; today: ISODate; noReader: boolean }) {
  const points = useMemo(() => history?.sov ?? [], [history])
  const available = useMemo(() => sovMarkets(points), [points])
  const [chosen, setChosen] = useState<string | null>(null)
  const isOwn = useMemo(() => (brand: string) => isOwnBrand(brand, brands), [brands])
  const slots = useMemo(() => sovSlots(points, isOwn, SOV_COLOURS), [points, isOwn])
  const shown = chosen && available.includes(chosen) ? chosen : available.includes(market) ? market : available[0]
  const chart = useMemo(() => sovChart(points, shown ?? '', isOwn, (b) => slots.has(b)), [points, shown, isOwn, slots])
  const table = useMemo(() => sovTable(points, shown ?? '', isOwn), [points, shown, isOwn])

  if (!available.length || !shown) {
    if (noReader || history?.problems.some((p) => p.sheet === 'shareOfVoice')) return null
    return <p className="cr-skip"><b>Podíl hlasu ve vyhledávání tu není.</b> V tabulce „{HISTORY_SHEETS.shareOfVoice.name}“ nejsou žádné měsíce, které by šly přečíst.</p>
  }

  const colorOf = (s: SovSeries): string => (s === chart.hero ? 'var(--cr-hero)' : slots.has(s.key) ? `var(--cr-s${slots.get(s.key)! + 1})` : 'var(--cr-rest)')
  const lines = [...(chart.hero ? [chart.hero] : []), ...chart.others, ...(chart.rest ? [chart.rest] : [])]
  const colorOfBrand = (brand: string): string | null => { const s = lines.find((l) => l.key === brand || (l.folded.length === 1 && l.folded[0] === brand)); return s ? colorOf(s) : null }
  const hero = table.rows.find((r) => r.brand === chart.hero?.key)
  const months = chart.months
  const missing = chart.hero ? chart.hero.values.filter((v) => v == null).length : 0
  const tabOf = SOV_TABS.find((t) => t.market === shown)?.tab
  const period = months.length ? `${monthLong(months[0])} – ${monthLong(months[months.length - 1])}` : ''
  const label = `Podíl hlasu ve vyhledávání, ${COUNTRY[shown] ?? shown}, ${period}.${hero?.latest != null ? ` ${hero.brand}: ${share(hero.latest)} ${inMonth(table.month!)}.` : ''}`

  return (
    <div className="panel">
      <div className="head">
        <h2>Podíl hlasu ve vyhledávání</h2>
        {available.length > 1 && <Toggle label="Země" value={shown} onChange={setChosen} options={available.map((m): [string, string] => [m, COUNTRY[m] ?? m])} />}
      </div>
      {hero?.latest != null && (
        <p>
          <b>{hero.brand}</b> má {inMonth(table.month!)} podíl <b>{share(hero.latest)}</b>
          {hero.change == null ? '. Stejný měsíc loni v tabulce není.' : hero.change === 0 ? ', stejně jako ve stejném měsíci loni.' : <>, to je <b>{signed(hero.change)}</b> proti stejnému měsíci loni.</>}
          {table.month === today.slice(0, 7) && ' Tenhle měsíc ještě neskončil, číslo se může změnit.'}
          {' '}<span className="muted">Podíl hlasu říká, jak velkou část hledání sledovaných značek v dané zemi má která značka. Podíl na trhu to není.</span>
        </p>
      )}
      <div className="cr-sov">
        <div>
          <Legend items={lines.map((s) => ({ key: s.key, label: s === chart.hero ? <b>{s.label}</b> : s.label, color: colorOf(s) }))} />
          <SovLines chart={chart} colorOf={colorOf} label={label} />
          {missing > 0 && <p className="hint">V tabulce chybí {missing} {plural(missing, 'měsíc', 'měsíce', 'měsíců')}. V grafu je na tom místě mezera, nic nedopočítáváme.</p>}
        </div>
        <div>
          <div className="scroll-x">
            <table className="t">
              <thead>
                <tr>
                  <th>Značka</th>
                  <th className="r" title={monthLong(table.month!)}>{monthNumber(table.month!)}</th>
                  <th className="r" title={table.yearAgo ? monthLong(table.yearAgo) : undefined}>{table.yearAgo ? monthNumber(table.yearAgo) : 'Rok předtím'}</th>
                  <th className="r">Změna</th>
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r) => (
                  <tr key={r.brand}>
                    <td><span className="cr-brand"><span className={`sw${colorOfBrand(r.brand) ? '' : ' off'}`} style={{ background: colorOfBrand(r.brand) ?? undefined }} />{r.own ? <b>{r.brand}</b> : r.brand}</span></td>
                    <td className="r num">{r.latest != null ? share(r.latest) : <span className="faint">bez dat</span>}</td>
                    <td className="r num">{r.yearAgo != null ? share(r.yearAgo) : <span className="faint">bez dat</span>}</td>
                    <td className="r num" style={{ whiteSpace: 'nowrap' }}>{r.change != null ? signed(r.change) : <span className="faint">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">Změna je v procentních bodech proti stejnému měsíci o rok dřív.{chart.rest && chart.rest.folded.length > 1 && ' Značky bez barevné tečky jsou v grafu sečtené do čáry „Ostatní“.'}</p>
        </div>
      </div>
      <details className="more">
        <summary>Jak se to měří a celá tabulka po měsících</summary>
        <div>
          {history && history.sovNotes.length > 0 && <ul>{history.sovNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
          <div className="scroll-x">
            <table className="t">
              <thead><tr><th>Měsíc</th>{lines.map((s) => <th key={s.key} className="r">{s.label}</th>)}</tr></thead>
              <tbody>
                {[...months].reverse().map((m) => {
                  const i = months.indexOf(m)
                  return <tr key={m}><td className="num" style={{ whiteSpace: 'nowrap' }}>{monthLong(m)}</td>{lines.map((s) => <td key={s.key} className={`r num${s.values[i] == null ? ' none' : ''}`}>{s.values[i] != null ? share(s.values[i]!) : 'bez dat'}</td>)}</tr>
                })}
              </tbody>
            </table>
          </div>
        </div>
      </details>
      <Scope period={period} where={COUNTRY[shown] ?? shown} source={`tabulka „${HISTORY_SHEETS.shareOfVoice.name}“${tabOf ? `, list „${tabOf}“` : ''}`} />
    </div>
  )
}

// ---------- 7. the full log ----------

interface LogState { search: string; competitor: string; year: number | null }

function LogPanel({ promos, state, setState, where, source }: { promos: Promo[]; state: LogState; setState: (s: LogState) => void; where: string; source: string }) {
  const names = useMemo(() => [...new Set(promos.map((p) => p.competitor))].sort(byName), [promos])
  const years = useMemo(() => yearsOf(promos).reverse(), [promos])
  const competitor = names.includes(state.competitor) ? state.competitor : ''
  const year = state.year != null && years.includes(state.year) ? state.year : null
  const rows = useMemo(() => filterLog(promos, { search: state.search, competitor, market: '', year }), [promos, state.search, competitor, year])
  const filtered = Boolean(state.search.trim() || competitor || year != null)
  if (!promos.length) return null
  return (
    <div className="panel">
      <div className="head"><h2>Všechny záznamy</h2><span className="hint">{filtered ? `${rows.length} z ${promos.length}` : records(promos.length)}, nejnovější nahoře</span></div>
      <div className="cr-filters">
        <input type="search" aria-label="Hledat v záznamech" placeholder="Hledat: konkurent, text, kanál…" value={state.search} onChange={(e) => setState({ ...state, search: e.target.value })} />
        <select aria-label="Konkurent" value={competitor} onChange={(e) => setState({ ...state, competitor: e.target.value })}>
          <option value="">Všichni konkurenti</option>
          {names.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <select aria-label="Rok" value={year ?? ''} onChange={(e) => setState({ ...state, year: e.target.value ? Number(e.target.value) : null })}>
          <option value="">Všechny roky</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        {filtered && <button type="button" className="btn quiet small" onClick={() => setState({ search: '', competitor: '', year: null })}>Zrušit filtry</button>}
      </div>
      {rows.length ? <LogTable key={`${state.search}|${competitor}|${year}|${where}`} rows={rows} /> : <Empty title="Nic neodpovídá">Zkus jiné slovo nebo zruš filtry.</Empty>}
      <Scope where={where} source={source} />
    </div>
  )
}

function LogTable({ rows }: { rows: Promo[] }) {
  const [shown, setShown] = useState(PAGE)
  return (
    <>
      <div className="scroll-x cr-table">
        <table className="t">
          <thead><tr><th>Datum</th><th>Konkurent</th><th>Země</th><th>Kanál</th><th>Co dělali</th><th className="r">Sleva</th><th>Zdroj</th></tr></thead>
          <tbody>
            {rows.slice(0, shown).map((p, i) => (
              <tr key={i}>
                <td className="num" style={{ whiteSpace: 'nowrap' }}>{formatRange(p.from, p.to)}</td>
                <td style={{ whiteSpace: 'nowrap' }}><b>{p.competitor}</b></td>
                <td>{p.market || <span className="faint">–</span>}</td>
                <td style={{ minWidth: 130 }}>{p.channel || <span className="faint">neuveden</span>}</td>
                <td className="cr-what"><What text={p.what} link={p.link} /></td>
                <td className="r num" style={{ whiteSpace: 'nowrap' }}>{p.discount != null ? `až ${pct(p.discount)}` : <span className="faint">neuvedena</span>}</td>
                <td className="muted" style={{ minWidth: 190 }}>{p.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > shown && (
        <div className="row">
          <button type="button" className="btn" onClick={() => setShown(shown + PAGE)}>Zobrazit dalších {Math.min(PAGE, rows.length - shown)}</button>
          <span className="hint">Vidíš {shown} z {rows.length}.</span>
        </div>
      )}
    </>
  )
}

/** Cells of the older sheet can run to many lines; the row shows the start and opens on request. */
function What({ text, link }: { text: string; link: string }) {
  const [open, setOpen] = useState(false)
  const long = text.length > 220
  const body: ReactNode = /^https:\/\//.test(link) ? <a href={link} target="_blank" rel="noreferrer noopener">{text}</a> : text
  return (
    <>
      <div className={long && !open ? 'clamp' : undefined}>{body}</div>
      {long && <button type="button" className="linklike" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Sbalit' : 'Celý text'}</button>}
    </>
  )
}

// ---------- where the data come from ----------

function AboutPanel({ history, manual, own, trackingDown, reload }: { history: CompetitorHistory | null; manual: number; own: number; trackingDown: boolean; reload?: () => void }) {
  const link = (sheet: HistorySheet) => <a href={sheetUrl(sheet)} target="_blank" rel="noreferrer noopener">{HISTORY_SHEETS[sheet].label}</a>
  return (
    <div className="panel">
      <div className="head">
        <h2>Odkud data jsou</h2>
        <span className="grow" />
        {reload && <button type="button" className="btn small" onClick={reload}>Načíst tabulky znovu</button>}
      </div>
      <ul className="cr-sources">
        <li><b>Ruční zápisy v plánu:</b> {records(manual)}. Přidáš je tlačítkem „Zapsat akci konkurence“ a upravíš v tabulce plánu.</li>
        <li>
          {link('tracking')}
          {history && history.grids.length > 0 && (
            <ul>
              {history.grids.map((g) => (
                <li key={g.tab}>
                  list „{g.tab}“: {g.found ? `řádků s datem nebo textem ${g.rows}, zápisů z nich ${g.promos}` : 'nepodařilo se v něm najít sloupec s datem'}
                  {g.noDate > 0 && `; vynecháno pro nečitelné datum: ${g.noDate}`}
                  {g.yearGuessed > 0 && `; rok chyběl a doplnil se podle sousedních řádků: ${g.yearGuessed}×`}
                  {g.yearFixed > 0 && `; zjevný překlep v roce opravený podle sousedních řádků: ${g.yearFixed}×`}
                </li>
              ))}
            </ul>
          )}
          {history && history.orderTabs.length > 0 && (
            <ul>
              {history.orderTabs.map((t) => (
                <li key={t.tab}>
                  list „{t.tab}“: {t.found ? `${t.months} ${plural(t.months, 'měsíc', 'měsíce', 'měsíců')} objednávek, ${t.shops} ${plural(t.shops, 'e-shop', 'e-shopy', 'e-shopů')}` : 'nepodařilo se v něm najít řádek s adresami e-shopů'}
                  {t.skipped > 0 && `; vynecháno, protože datum nejde přečíst nebo je měsíc tam dvakrát: ${t.skipped}`}
                  {t.yearGuessed > 0 && `; rok chyběl a doplnil se podle řádku nad ním: ${t.yearGuessed}×`}
                  {t.doubled.length > 0 && `; ${t.doubled.join(', ')} ${t.doubled.length === 1 ? 'má' : 'mají'} víc sloupců, čte se ten plnější`}
                  {t.odd > 0 && `; vynecháno ${t.odd} ${plural(t.odd, 'číslo', 'čísla', 'čísel')} víc než desetkrát vyšší, než má e-shop obvykle (spíš číslo objednávky než počet)`}
                </li>
              ))}
            </ul>
          )}
          {trackingDown && <ul><li>Teď se ji nepodařilo načíst celou, viz poznámka nahoře.</li></ul>}
        </li>
        <li>
          {link('shareOfVoice')}
          {history && history.sovTabs.length > 0 && (
            <ul>
              {history.sovTabs.map((t) => (
                <li key={t.tab}>
                  list „{t.tab}“: {t.found ? `${t.months} ${plural(t.months, 'měsíc', 'měsíce', 'měsíců')}, ${t.brands} ${plural(t.brands, 'značka', 'značky', 'značek')}` : 'nepodařilo se v něm najít sloupec s měsícem'}
                  {t.skipped > 0 && `; vynecháno, protože měsíc nejde přečíst nebo je tam dvakrát: ${t.skipped}`}
                </li>
              ))}
            </ul>
          )}
        </li>
      </ul>
      {own > 0 && <p className="hint">Starší tabulka má i sloupec o našich vlastních značkách ({records(own)}). Do reportu ho nepočítáme, je jen o konkurenci.</p>}
      <p className="hint">Ceny konkurence v reportu nejsou. Starší tabulka je soustavně nesleduje, takže by srovnání cen nebylo poctivé.</p>
      <p className="hint">Appka obě starší tabulky jen čte a nic do nich nezapisuje.</p>
    </div>
  )
}
