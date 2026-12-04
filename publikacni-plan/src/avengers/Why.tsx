import { Fragment } from 'react'
import { cx } from '../components/ui'
import { CAUSE_TITLE, type Cause, type CauseKey, causes, mainReason, type Seg, summary } from './explain'
import { fS } from './format'
import type { TrhRow } from './model'

const neg = (v: number | null | undefined) => v != null && Math.round(v) < 0
const pos = (v: number | null | undefined) => v != null && Math.round(v) > 0
const moneyText = (v: number | null | undefined) => (neg(v) ? 'text-danger' : pos(v) ? 'text-ok' : 'text-muted')

function Segs({ s }: { s: Seg[] }) {
  return <>{s.map((x, i) => (typeof x === 'string' ? <Fragment key={i}>{x}</Fragment> : <b key={i} className="font-semibold">{x.b}</b>))}</>
}

const VERDICT_TEXT = { bere: 'bere z tržby oproti plánu', 'přidává': 'přidává k tržbě oproti plánu', nic: 'bez vlivu na tržbu' } as const

function CauseCard({ c, n, worst }: { c: Cause; n: number; worst: boolean }) {
  const ring = c.verdict === 'bere' ? 'ring-danger/50' : c.verdict === 'přidává' ? 'ring-ok/50' : 'ring-line'
  return (
    <div className={cx('flex min-w-0 flex-col gap-2 rounded-2xl bg-surface px-4 py-3 ring-1', ring)}>
      <div className="flex min-h-6 items-start justify-between gap-2">
        <span className="text-xs text-muted">Část {n} ze 3</span>
        {worst && <span className="rounded-full bg-danger/15 px-2 py-0.5 text-xs font-semibold text-danger">Největší problém</span>}
      </div>
      <h4 className="text-base leading-snug font-semibold text-ink">{c.ask}?</h4>
      <p className="-mt-1.5 text-xs text-faint">odborně: {c.term}</p>
      <div>
        <div className={cx('font-display text-[28px] leading-tight font-semibold tabular-nums', moneyText(c.effect))}>{fS(c.effect)}</div>
        <div className="text-xs text-muted">{VERDICT_TEXT[c.verdict]}</div>
      </div>
      <p className="text-sm leading-snug text-ink">{c.fact}</p>
    </div>
  )
}

const COLS = 'xl:grid xl:grid-cols-[4.5rem_minmax(150px,1fr)_8.5rem_13rem_repeat(3,7.5rem)] xl:items-center xl:gap-x-3'
const CAUSE_ORDER: CauseKey[] = ['vis', 'cr', 'aov']

function MarketRow({ t, max }: { t: TrhRow; max: number }) {
  const net = t.rozdil_mtd
  const cs = causes(t)
  const reason = mainReason(t)
  // The bar grows from the middle: red to the left for money missing, green to the right for money above plan.
  const width = net == null || max <= 0 ? 0 : Math.max((Math.abs(net) / max) * 50, Math.abs(net) >= 1 ? 1 : 0)
  return (
    <li className={cx('space-y-2 border-t border-line py-3', COLS, 'xl:space-y-0 xl:py-2')}>
      <div className="flex items-baseline justify-between gap-3 xl:contents">
        <span className="font-semibold text-ink">{t.trh}</span>
        <span className={cx('text-right font-semibold tabular-nums xl:order-3', moneyText(net))}>{net == null ? '–' : fS(net)}</span>
      </div>
      <div className="relative h-3 rounded-sm bg-line/40 xl:order-2" role="img" aria-label={`${t.trh}: ${net == null ? 'bez dat' : fS(net)}`}>
        <span className="absolute inset-y-0 left-1/2 w-px bg-line-strong" />
        {net != null && net < 0 && <span className="absolute inset-y-0 right-1/2 rounded-l-sm bg-danger" style={{ width: `${width}%` }} />}
        {net != null && net > 0 && <span className="absolute inset-y-0 left-1/2 rounded-r-sm bg-ok" style={{ width: `${width}%` }} />}
      </div>
      <p className={cx('text-sm xl:order-4', reason.kind === 'bad' ? 'text-ink' : reason.kind === 'ok' ? 'text-ok' : 'text-muted')}>
        <span className="text-xs text-muted xl:hidden">Hlavní důvod: </span>{reason.text}
      </p>
      <div className="grid grid-cols-3 gap-2 xl:contents">
        {CAUSE_ORDER.map((k, i) => {
          const c = cs?.find((x) => x.key === k)
          return (
            <div key={k} className={cx('flex flex-col xl:order-5 xl:block', i === 1 && 'text-center', i === 2 && 'text-right', 'xl:text-right')}>
              <span className="text-[11px] leading-tight text-muted xl:hidden">{CAUSE_TITLE[k].col}</span>
              <span className={cx('text-[13px] tabular-nums', c ? moneyText(c.effect) : 'text-muted')}>{c ? fS(c.effect) : '–'}</span>
            </div>
          )
        })}
      </div>
    </li>
  )
}

/** "Proč se plán neplní": the answer in words, the three parts of the gap, and a list of markets. */
export function Why({ total, trhy }: { total: TrhRow | undefined; trhy: TrhRow[] }) {
  const text = summary(total, trhy)
  const cs = causes(total)
  const worstKey = total && neg(total.rozdil_mtd) && cs ? [...cs].sort((a, b) => a.effect - b.effect)[0] : undefined
  const markets = trhy.filter((t) => t.trh !== 'TOTAL' && t.rozdil_mtd != null).sort((a, b) => (a.rozdil_mtd ?? 0) - (b.rozdil_mtd ?? 0))
  const max = Math.max(0, ...markets.map((m) => Math.abs(m.rozdil_mtd ?? 0)))

  return (
    <div className="space-y-5">
      {text.length > 0 && (
        <div className="max-w-[80ch] space-y-1.5 rounded-2xl bg-surface px-5 py-4 text-base leading-relaxed text-ink ring-1 ring-line">
          {text.map((p, i) => <p key={i}><Segs s={p} /></p>)}
        </div>
      )}

      <div className="max-w-[80ch] space-y-1 text-sm text-muted">
        <p>Tržba vzniká ze tří věcí za sebou: <b className="font-semibold text-ink">kolik lidí přijde na web</b> × <b className="font-semibold text-ink">kolik z nich nakoupí</b> × <b className="font-semibold text-ink">za kolik jeden nakoupí</b>. Rozdíl proti plánu jsme rozdělili na tyhle tři části, aby bylo vidět, která se plánu nedrží.</p>
        <p>Všechno platí od 1. dne měsíce. Červeně je to, co tržbu bere, zeleně to, co ji přidává.</p>
      </div>

      {cs ? (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
            {cs.map((c, i) => <CauseCard key={c.key} c={c} n={i + 1} worst={worstKey?.key === c.key} />)}
          </div>
          {total && total.rozdil_mtd != null && (
            <p className="max-w-[80ch] text-sm text-muted tabular-nums">
              Dohromady: {cs.map((c) => fS(c.effect)).join(', ').replace(/, ([^,]*)$/, ' a $1')} dává <b className={cx('font-semibold', moneyText(total.rozdil_mtd))}>{fS(total.rozdil_mtd)}</b>, což je celý rozdíl proti plánu.
            </p>
          )}
        </>
      ) : <p className="text-sm text-muted">Rozklad příčin není z dat k dispozici.</p>}

      <div className="space-y-2">
        <h3 className="pt-2 text-sm font-semibold text-ink">Který trh za to může</h3>
        <p className="max-w-[80ch] text-sm text-muted">Každý řádek je jeden trh, nejhorší nahoře. Pruh ukazuje, o kolik je tržba pod plánem (červeně doleva) nebo nad plánem (zeleně doprava). V posledních třech sloupcích je vidět, která ze tří částí za to může.</p>
        {markets.length === 0 ? <p className="text-sm text-muted">Přehled trhů je v tabulce prázdný.</p> : (
          <ul className="list-none">
            <li className={cx('hidden pb-1 text-xs text-muted', COLS)} aria-hidden="true">
              <span>Trh</span>
              <span className="order-2 flex justify-between"><span>← chybí do plánu</span><span>přebývá →</span></span>
              <span className="order-3 text-right">Rozdíl</span>
              <span className="order-4">Hlavní důvod</span>
              {CAUSE_ORDER.map((k) => <span key={k} className="order-5 text-right">{CAUSE_TITLE[k].col}</span>)}
            </li>
            {markets.map((t) => <MarketRow key={t.trh} t={t} max={max} />)}
          </ul>
        )}
      </div>
    </div>
  )
}
