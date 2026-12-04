import { RefreshCw } from 'lucide-react'
import { Fragment, type ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { Button, cx, inputClass } from '../components/ui'
import { isDemo } from '../config'
import { SheetsGate } from '../google/SheetsGate'
import { dropSheetsToken, sheetsToken } from '../google/sheetsAuth'
import { restSheets, SheetsError } from '../google/sheetsRest'
import { type Person } from '../lib/model'
import { ChannelChart, DailyChart, DriverChart, METRICS } from './charts'
import { dmy, fKc, fMil, fN, fP, fS, spendTone, TONE_BG, tone } from './format'
import {
  AvengersError, computeKanaly, computeTrhy, MARKETS, monthKey, monthLabel, parseAll, ranges, recentMonths, SPREADSHEET_ID,
  type KanalRow, type Metrika, type Sheets, type TrhRow,
} from './model'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ok'; sheets: Sheets; at: Date }

async function load(month: string): Promise<Sheets> {
  const grids = await restSheets(SPREADSHEET_ID, sheetsToken).batchGet(ranges(month))
  return parseAll(grids, month)
}

function problemText(e: unknown, month: string): string {
  if (e instanceof AvengersError) return e.message
  if (e instanceof SheetsError) {
    if (e.code === 'needs_reauth') dropSheetsToken()
    if (e.code === 'range_not_found') return `V tabulce chybí listy pro ${monthLabel(month)} („${month} Přehled trhů“, „${month} Kanály výpočet“, „${month} Kanály vstupy“). Vyber jiný měsíc, nebo je v tabulce nejdřív založ.`
    return e.message
  }
  return 'Data se nepodařilo načíst. Zkus to znovu.'
}

export function AvengersView({ person }: { person: Person }) {
  const [month, setMonth] = useState(() => monthKey())
  const months = useMemo(() => recentMonths(), [])
  if (isDemo) {
    return <p className="max-w-xl rounded-2xl bg-surface px-5 py-6 text-sm text-muted ring-1 ring-line">V ukázce se Avengers nenačítají: čísla jsou z firemní tabulky a ukázka k ní nemá přístup.</p>
  }
  return (
    <SheetsGate email={person.email} what="Avengers čtou čísla z tabulky Google Ads – Performance Avengers.">
      <Board key={month} month={month} months={months} onMonth={setMonth} />
    </SheetsGate>
  )
}

function Board({ month, months, onMonth }: { month: string; months: string[]; onMonth: (m: string) => void }) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [busy, setBusy] = useState(false)

  const run = useCallback(async () => {
    try {
      const sheets = await load(month)
      setState({ status: 'ok', sheets, at: new Date() })
    } catch (e) {
      setState((s) => (s.status === 'ok' ? s : { status: 'error', message: problemText(e, month) }))
      return problemText(e, month)
    }
    return null
  }, [month])

  useEffect(() => {
    let alive = true
    void load(month).then(
      (sheets) => { if (alive) setState({ status: 'ok', sheets, at: new Date() }) },
      (e: unknown) => { if (alive) setState({ status: 'error', message: problemText(e, month) }) },
    )
    return () => { alive = false }
  }, [month])

  const [notice, setNotice] = useState<string | null>(null)
  const reload = async () => {
    setBusy(true)
    setNotice(await run())
    setBusy(false)
  }

  // Coming back to the tab after a while: numbers are refreshed in the background.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || state.status !== 'ok' || Date.now() - state.at.getTime() < 5 * 60_000) return
      void run()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [state, run])

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight text-ink sm:text-4xl">Avengers: kde se plán neplní</h1>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-muted">
              Měsíc
              <select className={cx(inputClass, 'w-auto')} value={month} onChange={(e) => onMonth(e.target.value)} aria-label="Měsíc">
                {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
              </select>
            </label>
            <Button onClick={() => void reload()} disabled={busy || state.status === 'loading'}>
              <RefreshCw className={cx('size-4', busy && 'animate-spin')} aria-hidden /> Obnovit
            </Button>
          </div>
        </div>
        {notice && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{notice}</p>}
      </header>

      {state.status === 'loading' && <p className="text-sm text-muted" role="status">Načítám čísla z tabulky…</p>}
      {state.status === 'error' && <p className="max-w-2xl rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">{state.message}</p>}
      {state.status === 'ok' && <Report sheets={state.sheets} at={state.at} />}
    </div>
  )
}

// ---------- the report ----------

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-3">
      <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
      {note && <p className="max-w-[76ch] text-sm text-muted">{note}</p>}
      {children}
    </section>
  )
}

const H3 = ({ children }: { children: ReactNode }) => <h3 className="pt-2 text-sm font-semibold text-ink">{children}</h3>

function Table({ head, children, className }: { head: { label: string; left?: boolean }[]; children: ReactNode; className?: string }) {
  return (
    <div className="overflow-x-auto">
      <table className={cx('w-full min-w-max text-[13px] tabular-nums', className)}>
        <thead className="text-xs text-muted">
          <tr>{head.map((h) => <th key={h.label} scope="col" className={cx('px-2.5 py-2 font-semibold whitespace-nowrap', h.left ? 'text-left' : 'text-right')}>{h.label}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

function Td({ children, left, bg, strong }: { children: ReactNode; left?: boolean; bg?: string; strong?: boolean }) {
  return <td className={cx('border-t border-line px-2.5 py-1.5 whitespace-nowrap', left ? 'text-left' : 'text-right', bg && TONE_BG[bg], strong && 'font-semibold')}>{children}</td>
}

const pctCell = (v: number | null, d = 0) => <Td bg={tone(v)}>{fP(v, d)}</Td>

export function Report({ sheets, at }: { sheets: Sheets; at: Date }) {
  const trhy = useMemo(() => computeTrhy(sheets.prehled, sheets.krivky), [sheets])
  const kanaly = useMemo(() => computeKanaly(sheets.kanalyRaw, sheets.vstupy), [sheets])
  const total = trhy.find((t) => t.trh === 'TOTAL')
  const stav = sheets.stav
  const [trhK, setTrhK] = useState('VŠE')
  const [trhD, setTrhD] = useState('TOTAL')
  const [metrika, setMetrika] = useState<Metrika>('trzba')

  const worstT = trhy.filter((t) => t.trh !== 'TOTAL' && t.rozdil_mtd != null).sort((a, b) => (a.rozdil_mtd ?? 0) - (b.rozdil_mtd ?? 0))[0]
  const worstK = kanaly.filter((k) => k.trh === 'VŠE' && k.druh === 'kanal').sort((a, b) => a.rozdil - b.rozdil)[0]
  const met = !!total && total.rozdil_mtd != null && total.rozdil_mtd >= 0
  const efKey = ({ 'návštěvy': 'ef_vis', konverze: 'ef_cr', 'hodnota objednávky': 'ef_aov' } as Record<string, keyof TrhRow>)[total?.pricina ?? '']

  const channelRows = (trh: string, order: (a: KanalRow, b: KanalRow) => number) => {
    const sel = kanaly.filter((r) => r.trh === trh && (r.druh !== 'kanal' || r.plan !== 0 || r.rr !== 0 || r.sp_plan !== 0 || r.sp_rr !== 0))
    return sel.filter((r) => r.druh === 'kanal').sort(order).concat(sel.filter((r) => r.druh === 'skupina'), sel.filter((r) => r.druh === 'celkem'))
  }
  const chart = kanaly.filter((r) => r.trh === trhK && r.druh === 'kanal' && Math.abs(r.rozdil) >= 1).sort((a, b) => a.rozdil - b.rozdil)
  const rowCls = (r: KanalRow) => (r.druh === 'celkem' ? 'font-semibold [&>td]:border-t-2 [&>td]:border-line-strong' : r.druh === 'skupina' ? 'font-semibold' : '')

  return (
    <div className="space-y-10">
      <div className="space-y-2">
        {total ? (
          <p className="max-w-[72ch] text-lg leading-snug text-ink">
            {met
              ? <>K <b>{dmy(stav.datum)}</b> je tržba od 1. dne na <b>{fP(total.plneni_mtd, 0)}</b> plánu, plán se plní.</>
              : <>
                K <b>{dmy(stav.datum)}</b> je tržba od 1. dne na <b>{fP(total.plneni_mtd, 0)}</b> plánu (<b>{fS(total.rozdil_mtd)}</b>).
                {total.pricina && efKey && <> Nejvíc ji táhne dolů <b>{total.pricina}</b> (<b>{fS(total[efKey] as number)}</b>).</>}
                {worstT && <> Nejvíc plánu chybí na trhu <b>{worstT.trh}</b> (<b>{fS(worstT.rozdil_mtd)}</b> od 1. dne)</>}
                {worstK && <> a v kanálu <b>{worstK.kanal}</b> (<b>{fS(worstK.rozdil)}</b> v odhadu celého měsíce)</>}
                {(worstT || worstK) && '.'}
              </>}
          </p>
        ) : <p className="text-sm text-muted">Přehled trhů je v tabulce prázdný.</p>}
        <p className="text-sm text-muted">
          Data k {dmy(stav.datum)} · den {stav.den ?? '–'} z {stav.dnu ?? '–'}{stav.shrnuti ? ` · ${stav.shrnuti}` : ''} · načteno {at.toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>

      <Section title="Měsíc v číslech" note="Zelená znamená splněno, oranžová 90 až 100 % plánu, červená pod 90 %. U spendu je zelená čerpání 90 až 110 % plánu.">
        {total && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
            <Kpi label="Tržba, celý měsíc (odhad)" value={fMil(total.rr_trzba)} sub={[`plán ${fMil(total.rr_trzba_t)}`, fP(total.rr_plneni, 0)]} tone={tone(total.rr_plneni)} />
            <Kpi label="Tržba od 1. dne" value={fMil(total.rev)} sub={[`plán ${fMil(total.rev_t)}`, fP(total.plneni_mtd, 0)]} tone={tone(total.plneni_mtd)} />
            <Kpi label="Návštěvy od 1. dne" value={fN(total.vis)} sub={[`plán ${fN(total.vis_t)}`, fP(total.vis_pct, 0)]} tone={tone(total.vis_pct)} />
            <Kpi label="Konverzní poměr od 1. dne" value={fP(total.cr, 2)} sub={[`plán ${fP(total.cr_t, 2)}`, fP(total.cr_pct, 0)]} tone={tone(total.cr_pct)} />
            <Kpi label="Objednávky od 1. dne" value={fN(total.ord)} sub={[`plán ${fN(total.ord_t)}`, fP(total.ord_pct, 0)]} tone={tone(total.ord_pct)} />
            <Kpi label="Hodnota objednávky od 1. dne" value={fKc(total.aov)} sub={[`plán ${fKc(total.aov_t)}`, fP(total.aov_pct, 0)]} tone={tone(total.aov_pct)} />
            <Kpi label="PPC spend, celý měsíc (odhad)" value={fMil(total.ppc_rr)} sub={[`plán ${fMil(total.ppc_target)}`, `čerpání ${fP(total.ppc_cerp, 0)}`]}
              tone={({ ok: 'ok', over: 'warn', under: '', '': '' } as Record<string, 'ok' | 'warn' | ''>)[spendTone(total.ppc_cerp)]} />
            <Kpi label="Marketing profit 1, celý měsíc (odhad)" value={fMil(total.mp1_rr)} sub={[`plán ${fMil(total.mp1_target)}`, fP(total.mp1_plneni, 0)]} tone={tone(total.mp1_plneni)} />
          </div>
        )}
        {sheets.scenare.length > 0 && (
          <>
            <H3>Kam měsíc dojde podle scénáře</H3>
            <Table head={[{ label: 'Scénář', left: true }, { label: 'Tržba, celý měsíc' }, { label: 'Plnění' }, { label: 'Marketing profit 1' }, { label: 'Plnění' }]}>
              {sheets.scenare.map((s) => (
                <tr key={s.nazev}>
                  <Td left>{s.nazev}</Td><Td>{fKc(s.trzba)}</Td>{pctCell(s.plneni, 1)}<Td>{fKc(s.mp1)}</Td>{pctCell(s.mp1_plneni, 1)}
                </tr>
              ))}
            </Table>
          </>
        )}
      </Section>

      <Section title="Proč se plán neplní" note="Rozdíl tržby od plánu od 1. dne, rozložený na tři příčiny: kolik tržby chybí nebo přebývá kvůli počtu návštěv, konverznímu poměru a hodnotě objednávky. Dohromady dají přesně rozdíl tržby. Vpravo je celkový rozdíl.">
        <H3>Celá firma</H3>
        {total && total.ef_vis != null
          ? <DriverChart rowH={46} rows={[{ label: 'Celá firma', effects: [total.ef_vis, total.ef_cr, total.ef_aov], net: total.rozdil_mtd }]}
              aria={`Rozdíl tržby od plánu od 1. dne ${fS(total.rozdil_mtd)}: návštěvy ${fS(total.ef_vis)}, konverze ${fS(total.ef_cr)}, hodnota objednávky ${fS(total.ef_aov)}`} />
          : <p className="text-sm text-muted">Rozklad příčin není z dat k dispozici.</p>}
        <H3>Podle trhů</H3>
        {(() => {
          const rows = trhy.filter((t) => t.trh !== 'TOTAL' && t.ef_vis != null).sort((a, b) => (a.rozdil_mtd ?? 0) - (b.rozdil_mtd ?? 0))
          return rows.length
            ? <DriverChart rowH={30} rows={rows.map((t) => ({ label: t.trh, effects: [t.ef_vis, t.ef_cr, t.ef_aov], net: t.rozdil_mtd }))}
                aria={`Rozdíl tržby od plánu od 1. dne po trzích rozložený na návštěvy, konverzi a hodnotu objednávky: ${rows.map((t) => `${t.trh} ${fS(t.rozdil_mtd)}`).join(', ')}`} />
            : <p className="text-sm text-muted">Rozklad příčin není z dat k dispozici.</p>
        })()}
        <H3>Plnění plánu od 1. dne po příčinách</H3>
        <p className="max-w-[76ch] text-sm text-muted">Procenta jsou skutečnost děleno plánem za stejné dny. Hlavní příčina je ta, která ubírá nejvíc tržby. Na začátku měsíce stojí čísla od 1. dne na málo dnech a hodně kolísají, proto je vedle nich odhad celého měsíce z modelu tabulky.</p>
        <Table head={[{ label: 'Trh', left: true }, { label: 'Tržba od 1. dne' }, { label: 'Tržba, odhad měsíce' }, { label: 'Návštěvy' }, { label: 'Konverze' }, { label: 'Hodnota objednávky' }, { label: 'Objednávky' }, { label: 'Hrubá marže' }, { label: 'Rozdíl tržby' }, { label: 'Hlavní příčina', left: true }]}>
          {[...trhy.filter((t) => t.trh !== 'TOTAL').sort((a, b) => (a.rozdil_mtd ?? 0) - (b.rozdil_mtd ?? 0)), ...(total ? [total] : [])].map((t) => (
            <tr key={t.trh} className={t.trh === 'TOTAL' ? 'font-semibold [&>td]:border-t-2 [&>td]:border-line-strong' : ''}>
              <Td left>{t.trh}</Td>{pctCell(t.plneni_mtd)}{pctCell(t.rr_plneni)}{pctCell(t.vis_pct)}{pctCell(t.cr_pct)}{pctCell(t.aov_pct)}{pctCell(t.ord_pct)}{pctCell(t.gm_pct)}
              <Td>{fS(t.rozdil_mtd)}</Td><Td left>{t.pricina}</Td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section title="Které kanály táhnou plán dolů" note="Odhad tržby na konci měsíce proti plánu po kanálech, nejhorší nahoře. Návštěvy a objednávky po kanálech jsou odhad z Google Analytics.">
        <label className="flex items-center gap-2 text-sm text-muted">
          Trh
          <select className={cx(inputClass, 'w-auto')} value={trhK} onChange={(e) => setTrhK(e.target.value)} aria-label="Trh pro kanály">
            <option value="VŠE">Všechny trhy</option>
            {MARKETS.map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
        {chart.length ? <ChannelChart rows={chart} /> : <p className="text-sm text-muted">Pro tento trh nejsou kanálová data.</p>}
        <H3>Tržba a příčiny po kanálech</H3>
        <p className="max-w-[76ch] text-sm text-muted">Příčina je spočítaná stejně jako u trhů, jen z odhadu návštěv a objednávek kanálu, přepočtených na celý měsíc.</p>
        <Table head={[{ label: 'Kanál', left: true }, { label: 'Plán tržby' }, { label: 'Odhad tržby' }, { label: 'Rozdíl' }, { label: 'Plnění' }, { label: 'Návštěvy' }, { label: 'Konverze' }, { label: 'Hodnota objednávky' }, { label: 'Hlavní příčina', left: true }]}>
          {channelRows(trhK, (a, b) => a.rozdil - b.rozdil).map((r) => (
            <tr key={`${r.trh}|${r.kanal}`} className={rowCls(r)}>
              <Td left>{r.kanal}</Td><Td>{fKc(r.plan)}</Td><Td>{fKc(r.rr)}</Td><Td>{fS(r.rozdil)}</Td>{pctCell(r.plneni)}{pctCell(r.vis_pct)}{pctCell(r.cr_pct)}{pctCell(r.aov_pct)}<Td left>{r.pricina}</Td>
            </tr>
          ))}
        </Table>
        <H3>Spend, marketing profit a PNO po kanálech</H3>
        <p className="max-w-[76ch] text-sm text-muted">Celý měsíc (odhad) proti plánu, nejhorší rozdíl marketing profitu nahoře. PNO je spend děleno tržbou.</p>
        <Table head={[{ label: 'Kanál', left: true }, { label: 'Plán spendu' }, { label: 'Odhad spendu' }, { label: 'Čerpání' }, { label: 'Plán marketing profitu 1' }, { label: 'Odhad marketing profitu 1' }, { label: 'Rozdíl' }, { label: 'PNO plán' }, { label: 'PNO odhad' }]}>
          {channelRows(trhK, (a, b) => a.mp1_rozdil - b.mp1_rozdil).map((r) => (
            <tr key={`${r.trh}|${r.kanal}`} className={rowCls(r)}>
              <Td left>{r.kanal}</Td><Td>{fKc(r.sp_plan)}</Td><Td>{fKc(r.sp_rr)}</Td><Td bg={spendTone(r.sp_cerp)}>{fP(r.sp_cerp, 0)}</Td>
              <Td>{fKc(r.mp1_plan)}</Td><Td>{fKc(r.mp1_rr)}</Td><Td>{fS(r.mp1_rozdil)}</Td><Td>{fP(r.pno_plan, 1)}</Td><Td>{fP(r.pno_real, 1)}</Td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section title="Náklady a marketing profit po trzích" note="Celý měsíc (odhad) proti plánu. Čerpání spendu: zelená 90 až 110 % plánu, oranžová přečerpáno nad 110 %, šedá nedočerpáno pod 90 %.">
        <Table head={[{ label: 'Trh', left: true }, { label: 'PPC spend, odhad' }, { label: 'PPC spend, plán' }, { label: 'Čerpání' }, { label: 'Ostatní performance, odhad' }, { label: 'Ostatní performance, plán' }, { label: 'Čerpání' }, { label: 'Marketing profit 1, odhad' }, { label: 'Marketing profit 1, plán' }, { label: 'Rozdíl' }]}>
          {trhy.map((t) => (
            <tr key={t.trh} className={t.trh === 'TOTAL' ? 'font-semibold [&>td]:border-t-2 [&>td]:border-line-strong' : ''}>
              <Td left>{t.trh}</Td><Td>{fKc(t.ppc_rr)}</Td><Td>{fKc(t.ppc_target)}</Td><Td bg={spendTone(t.ppc_cerp)}>{fP(t.ppc_cerp, 0)}</Td>
              <Td>{fKc(t.ost_rr)}</Td><Td>{fKc(t.ost_target)}</Td><Td bg={spendTone(t.ost_cerp)}>{fP(t.ost_cerp, 0)}</Td>
              <Td>{fKc(t.mp1_rr)}</Td><Td>{fKc(t.mp1_target)}</Td><Td>{fS(t.mp1_rozdil)}</Td>
            </tr>
          ))}
        </Table>
      </Section>

      <Section title="Po dnech" note="Plán a skutečnost každého dne. Plná čára je skutečnost, čárkovaná je predikce modelu z tabulky pro dny, které ještě nenastaly.">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
          <label className="flex items-center gap-2">Trh
            <select className={cx(inputClass, 'w-auto')} value={trhD} onChange={(e) => setTrhD(e.target.value)} aria-label="Trh pro denní graf">
              <option value="TOTAL">Celkem</option>
              {MARKETS.map((m) => <option key={m}>{m}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">Ukazatel
            <select className={cx(inputClass, 'w-auto')} value={metrika} onChange={(e) => setMetrika(e.target.value as Metrika)} aria-label="Ukazatel pro denní graf">
              {(Object.keys(METRICS) as Metrika[]).map((k) => <option key={k} value={k}>{METRICS[k].name}</option>)}
            </select>
          </label>
        </div>
        <DailyChart rows={sheets.krivky} metric={metrika} market={trhD} today={stav.den ?? 0} />
      </Section>

      <Section title="Plnění tržby po měsících" note="Tržba v procentech plánu, po trzích. Poslední řádek je odhad aktuálního měsíce.">
        <Heat sheets={sheets} trhy={trhy} />
      </Section>

      <details className="max-w-[80ch] text-sm leading-relaxed text-muted">
        <summary className="cursor-pointer text-ink">Jak je to spočítané a odkud jsou čísla</summary>
        <div className="space-y-2 pt-2">
          <p>Čísla se čtou z tabulky Google Ads – Performance Avengers: listy „Přehled trhů“, „Křivky – metriky“, „Kanály výpočet“, „Kanály vstupy“ a „Uzavřené měsíce – data“. Plán je target z tabulky. Appka čte tabulku pod tvým účtem při každém otevření a po kliknutí na Obnovit.</p>
          <p>Rozklad rozdílu tržby: tržba = návštěvy × konverzní poměr × hodnota objednávky. Nejdřív se spočítá vliv rozdílu návštěv při plánované konverzi a hodnotě, potom vliv konverze při skutečných návštěvách a plánované hodnotě objednávky a nakonec vliv hodnoty objednávky při skutečných návštěvách a konverzi. Součet tří vlivů je přesně rozdíl tržby od plánu.</p>
          <p>Plán konverze trhu je z tabulky, plán objednávek je plánované návštěvy krát plánovaná konverze a plánovaná hodnota objednávky je plánovaná tržba děleno plánované objednávky. Řádek Celkem se skládá ze součtu trhů, takže plán konverze celé firmy je vážený návštěvami a může se lišit od čísla v tabulce.</p>
          <p>U kanálů jsou návštěvy a objednávky odhad z Google Analytics. Návštěvy kanálu na celý měsíc jsou návštěvy od 1. dne krát odhad tržby kanálu děleno jeho tržbou od 1. dne. Kanály bez návštěv nebo bez objednávek nemají rozklad příčin.</p>
          <p>List „Křivky – metriky“ ukazuje jeden měsíc, který se přepíná přímo v tabulce. Appka čeká měsíc, který máš vybraný nahoře; když se neshodují, napíše to.</p>
        </div>
      </details>
    </div>
  )
}

function Kpi({ label, value, sub, tone: t }: { label: string; value: string; sub: string[]; tone: 'ok' | 'warn' | 'bad' | '' }) {
  const ring = t === 'ok' ? 'ring-ok/50' : t === 'warn' ? 'ring-warn/50' : t === 'bad' ? 'ring-danger/50' : 'ring-line'
  const text = t === 'ok' ? 'text-ok' : t === 'warn' ? 'text-warn' : t === 'bad' ? 'text-danger' : 'text-ink'
  return (
    <div className={cx('flex min-w-0 flex-col gap-1 rounded-2xl bg-surface px-4 py-3 ring-1', ring)}>
      <span className="text-xs text-muted">{label}</span>
      <span className={cx('font-display text-[28px] leading-tight font-semibold tabular-nums', text)}>{value}</span>
      <span className="text-xs text-muted tabular-nums">{sub.join(' · ')}</span>
    </div>
  )
}

function Heat({ sheets, trhy }: { sheets: Sheets; trhy: TrhRow[] }) {
  const cols = [...MARKETS, 'TOTAL']
  const months: string[] = []
  for (const r of sheets.historie) if (!months.includes(r.mesic)) months.push(r.mesic)
  const cell = (v: number | null) => <td className={cx('min-w-11 rounded px-2 py-1.5 text-center', v != null && TONE_BG[tone(v)])}>{v == null ? '–' : fP(v, 0)}</td>
  return (
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-0.5 text-xs tabular-nums">
        <thead className="text-muted">
          <tr><th scope="col" className="px-2 py-1 text-left font-semibold">Měsíc</th>{cols.map((c) => <th key={c} scope="col" className="px-1.5 py-1 text-center font-semibold whitespace-nowrap">{c === 'TOTAL' ? 'Celkem' : c}</th>)}</tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m}>
              <th scope="row" className="px-2 py-1 text-left font-semibold whitespace-nowrap text-muted">{m}</th>
              {cols.map((c) => <Fragment key={c}>{cell(sheets.historie.find((x) => x.mesic === m && x.trh === c)?.plneni ?? null)}</Fragment>)}
            </tr>
          ))}
          <tr className="italic">
            <th scope="row" className="px-2 py-1 text-left font-semibold whitespace-nowrap text-muted">aktuální měsíc (odhad)</th>
            {cols.map((c) => <Fragment key={c}>{cell(trhy.find((x) => x.trh === c)?.rr_plneni ?? null)}</Fragment>)}
          </tr>
        </tbody>
      </table>
    </div>
  )
}
