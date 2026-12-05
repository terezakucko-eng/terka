import { ArrowUpRight, Layers as LayersIcon, X } from 'lucide-react'
import { type CSSProperties, type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { type SheetLayers } from '../data/sheetLayers'
import { barLabel, type LayerBar } from '../lib/calendarLayers'
import { hue, tint } from '../lib/colors'
import { formatDate, MONTHS, monthOf, WEEKDAYS, weekday, type ISODate } from '../lib/dates'
import { type Layer, LAYER_TEXT, type Layers, LAYERS } from '../lib/layers'
import { holidayWhere, type PublicHoliday } from '../lib/publicHolidays'
import { Button, cx } from './ui'

/**
 * How the read-only layers look, in one place for the calendar, the timeline and the legend. They stay
 * quieter than the plan: no hue of their own, small type; an outline is the marketing plan, grey hatching
 * the competition, a grey tag a public holiday.
 */
export const MARKETING_BAR = 'border border-muted/50 bg-surface/70 text-muted hover:border-muted hover:text-ink'
export const RIVAL_BAR = 'border border-transparent text-muted hover:text-ink'
export const RIVAL_HATCH: CSSProperties = {
  backgroundColor: 'color-mix(in oklab, var(--faint) 12%, var(--surface))',
  backgroundImage: 'repeating-linear-gradient(135deg, color-mix(in oklab, var(--faint) 38%, transparent) 0 1px, transparent 1px 5px)',
}
export const HOLIDAY_TAG = 'rounded bg-raised font-medium text-muted ring-1 ring-line ring-inset'

/** A bar that goes on past the edge of what is shown stays open on that side. */
export const barClass = (b: LayerBar, cutStart = false, cutEnd = false): string =>
  cx(b.kind === 'marketing' ? MARKETING_BAR : RIVAL_BAR, cutStart ? 'rounded-l-none border-l-0' : 'rounded-l-[5px]', cutEnd ? 'rounded-r-none border-r-0' : 'rounded-r-[5px]')
export const barStyle = (b: LayerBar): CSSProperties | undefined => (b.kind === 'marketing' ? undefined : RIVAL_HATCH)

/** The channel or the competitor in bold, then what it is. Text that lies on the hatching gets a plain plate. */
export function BarText({ bar, onHatch = false }: { bar: LayerBar; onHatch?: boolean }) {
  const text = <><span className="font-bold">{bar.tag}</span> · {bar.text}</>
  return onHatch && bar.kind === 'konkurence' ? <span className="-mx-1 rounded-[3px] bg-surface/85 px-1">{text}</span> : text
}

export const barTitle = (b: LayerBar): string => [b.kind === 'marketing' ? 'Marketingový plán' : 'Konkurence', barLabel(b), ...b.rows.filter(([k]) => k === 'Termín').map(([, v]) => v)].join('\n')

function Swatch({ layer }: { layer: Layer }) {
  const box = 'inline-block h-3 w-5 shrink-0 rounded-[4px]'
  if (layer === 'dny') return <span className={cx(box, 'text-center text-[11px] leading-3 font-semibold text-info')} aria-hidden>✦</span>
  if (layer === 'svatky') return <span className={cx(HOLIDAY_TAG, box, 'text-center text-[8px] leading-3')} aria-hidden>CZ</span>
  if (layer === 'marketing') return <span className={cx(MARKETING_BAR, box)} aria-hidden />
  if (layer === 'konkurence') return <span className={box} style={RIVAL_HATCH} aria-hidden />
  const h = hue('Hlavní kampaň')
  return <span className={box} style={{ background: tint(h, 20), boxShadow: `inset 3px 0 0 ${h}` }} aria-hidden />
}

const PANEL_WIDTH = 328

/** "Vrstvy" button with a panel of switches; each row shows how its layer is drawn. */
export function LayersControl({ layers, onChange }: { layers: Layers; onChange: (next: Layers) => void }) {
  const id = useId()
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [at, setAt] = useState<{ left: number; width: number } | null>(null)
  const open = at !== null
  const count = LAYERS.filter((l) => layers[l]).length

  const toggle = () => {
    if (open) return setAt(null)
    const r = button.current!.getBoundingClientRect()
    const width = Math.min(PANEL_WIDTH, window.innerWidth - 16)
    // Opens under the button and moves left as far as needed to stay on screen.
    setAt({ left: Math.max(8 - r.left, Math.min(0, window.innerWidth - 8 - width - r.left)), width })
  }

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setAt(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setAt(null)
      button.current?.focus()
    }
    const close = () => setAt(null)
    document.addEventListener('pointerdown', away)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return (
    <div
      ref={wrap}
      className="relative"
      onBlur={() => requestAnimationFrame(() => {
        // Focus that moved on to another control closes the panel; a click that focused nothing is handled above.
        const now = document.activeElement
        if (now && now !== document.body && !wrap.current?.contains(now)) setAt(null)
      })}
    >
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className={cx('inline-flex items-center gap-1.5 rounded-lg bg-raised px-2 py-1.5 text-[13px] font-semibold transition hover:text-ink', open ? 'text-ink' : 'text-muted')}
      >
        <LayersIcon className="size-4" aria-hidden /> Vrstvy
        <span className="rounded-full bg-surface px-1.5 text-[11px] leading-[18px] text-ink tabular-nums shadow-sm" aria-label={`zapnuto ${count} z ${LAYERS.length}`}>{count}</span>
      </button>
      {at && (
        <div id={id} role="group" aria-label="Vrstvy kalendáře" className="fade-in absolute top-full z-40 mt-1.5 rounded-xl bg-surface p-1.5 shadow-panel ring-1 ring-line" style={{ left: at.left, width: at.width }}>
          {LAYERS.map((l) => {
            const on = layers[l]
            return (
              <button
                key={l}
                type="button"
                aria-pressed={on}
                onClick={() => onChange({ ...layers, [l]: !on })}
                className="flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left transition hover:bg-raised"
              >
                <span className="mt-1 flex"><Swatch layer={l} /></span>
                <span className="min-w-0 flex-1">
                  <span className={cx('block text-[13px] leading-snug font-semibold', on ? 'text-ink' : 'text-muted')}>{LAYER_TEXT[l].label}</span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-muted">{LAYER_TEXT[l].hint}</span>
                </span>
                <span className={cx('mt-0.5 flex h-[18px] w-8 shrink-0 items-center rounded-full p-0.5 transition', on ? 'justify-end bg-accent' : 'justify-start bg-line-strong')} aria-hidden>
                  <span className="size-3.5 rounded-full bg-white shadow-sm" />
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Explains the read-only layers that are on; with the default layers there is nothing to explain. */
export function LayerLegend({ layers, className }: { layers: Layers; className?: string }) {
  const shown = (['svatky', 'marketing', 'konkurence'] as const).filter((l) => layers[l])
  if (shown.length === 0) return null
  return (
    <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-xs text-muted', className)} role="group" aria-label="Legenda vrstev">
      {shown.map((l) => (
        <span key={l} className="inline-flex items-center gap-1.5"><Swatch layer={l} /> {LAYER_TEXT[l].label}</span>
      ))}
      <span className="text-faint">Jen ke čtení.{layers.svatky && ' Svátky bez přesunů volna a jednorázových volných dnů.'}</span>
    </div>
  )
}

/** State of the layers that read the marketing plan's spreadsheet: one quiet line above the calendar. */
export function LayerNote({ sheet, onOpenMarketing }: { sheet: SheetLayers; onOpenMarketing: () => void }) {
  if (sheet.status === 'off' || sheet.status === 'ready') return null
  const box = 'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-raised px-4 py-2.5 text-[13px] text-muted'
  if (sheet.status === 'loading') return <p className={box} role="status">Načítám marketingový plán…</p>
  if (sheet.status === 'error') {
    return (
      <div className={box} role="status">
        <span className="min-w-0 flex-1 basis-64"><strong className="font-semibold text-ink">Vrstvy z marketingového plánu se nenačetly.</strong> {sheet.message}</span>
        <Button className="px-2.5 py-1 text-xs" onClick={sheet.retry}>Zkusit znovu</Button>
      </div>
    )
  }
  return (
    <div className={box} role="status">
      <span className="min-w-0 flex-1 basis-64">
        <strong className="font-semibold text-ink">Vrstvy z marketingového plánu jsou zatím prázdné.</strong> Čtou Google Tabulku a ta teď není připojená. Připojíš ji v záložce Marketingový plán.
      </span>
      <Button className="px-2.5 py-1 text-xs" onClick={onOpenMarketing}>Otevřít Marketingový plán</Button>
    </div>
  )
}

export type LayerDetailData =
  | { kind: 'bar'; bar: LayerBar }
  /** Holidays of one day, or of a whole year (then each line carries its date). */
  | { kind: 'svatky'; title: string; holidays: PublicHoliday[]; dated: boolean }

export const dayTitle = (day: ISODate): string => `${WEEKDAYS[weekday(day)]} ${formatDate(day)}`

function HolidayLines({ holidays, dated }: { holidays: PublicHoliday[]; dated: boolean }) {
  if (holidays.length === 0) return <p className="text-sm text-muted">Žádný státní svátek.</p>
  const line = (h: PublicHoliday) => (
    <li key={`${h.date}-${h.name}`} className="flex items-baseline gap-2 py-1 text-[13px]">
      {dated && <span className="w-12 shrink-0 text-muted tabular-nums">{formatDate(h.date, false)}</span>}
      <span className="min-w-0 flex-1 text-ink">{h.name}</span>
      <span className="shrink-0 text-right text-[11px] font-bold tracking-wide text-muted">{holidayWhere(h)}</span>
    </li>
  )
  if (!dated) return <ul className="divide-y divide-line/70">{holidays.map(line)}</ul>
  const months = [...new Set(holidays.map((h) => monthOf(h.date)))]
  return (
    <div className="space-y-3">
      {months.map((m) => (
        <section key={m}>
          <h3 className="text-[11px] font-bold tracking-[0.08em] text-faint uppercase">{MONTHS[m]}</h3>
          <ul className="divide-y divide-line/70">{holidays.filter((h) => monthOf(h.date) === m).map(line)}</ul>
        </section>
      ))}
    </div>
  )
}

/** Small read-only card for an item of a layer. Closes with Escape or a click outside and gives focus back. */
export function LayerDetail({ detail, onClose, onOpenMarketing }: { detail: LayerDetailData; onClose: () => void; onOpenMarketing: () => void }) {
  const id = useId()
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    // Capture phase, so Escape closes this card and nothing underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close.current()
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      before?.focus?.()
    }
  }, [])

  const layer: Layer = detail.kind === 'svatky' ? 'svatky' : detail.bar.kind
  let title: string, body: ReactNode
  if (detail.kind === 'svatky') {
    title = detail.title
    body = (
      <>
        <HolidayLines holidays={detail.holidays} dated={detail.dated} />
        <p className="mt-3 text-[11px] leading-snug text-faint">Celostátní dny pracovního klidu podle zákonů jednotlivých zemí. Přesuny volna na jiný den a jednorázové volné dny tu nejsou.</p>
      </>
    )
  } else {
    title = detail.bar.title
    body = (
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]">
        {detail.bar.rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="text-ink">{v}</dd>
          </div>
        ))}
      </dl>
    )
  }

  return createPortal(
    <div className="fade-in fixed inset-0 z-[65] flex items-end justify-center bg-ink/25 p-3 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={id} className="flex max-h-[min(80vh,640px)] w-full max-w-sm flex-col rounded-2xl bg-surface shadow-panel ring-1 ring-line">
        <header className="flex items-start gap-3 px-4 pt-4 pb-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] text-faint uppercase"><Swatch layer={layer} /> {LAYER_TEXT[layer].label}</p>
            <h2 id={id} className="mt-1 font-display text-lg leading-snug font-semibold break-words text-ink">{title}</h2>
          </div>
          <button type="button" onClick={onClose} autoFocus className="rounded-lg p-1.5 text-muted hover:bg-raised hover:text-ink" aria-label="Zavřít">
            <X className="size-5" />
          </button>
        </header>
        <div className="overflow-y-auto px-4 pb-4">{body}</div>
        {detail.kind === 'bar' && (
          <footer className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
            <Button className="px-2.5 py-1.5 text-[13px]" onClick={onOpenMarketing}>Otevřít v Marketingovém plánu <ArrowUpRight className="size-4" aria-hidden /></Button>
            <span className="text-[11px] text-faint">Tady jen ke čtení.</span>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  )
}
