import { Layers as LayersIcon, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { hue, tint } from '../lib/colors'
import { formatDate, MONTHS, monthOf, WEEKDAYS, weekday, type ISODate } from '../lib/dates'
import { type Layer, LAYER_TEXT, type Layers, LAYERS } from '../lib/layers'
import { holidayWhere, type PublicHoliday } from '../lib/publicHolidays'
import { cx } from './ui'

/** How a public holiday looks in the calendar, the timeline and the legend: a grey tag, quieter than the plan. */
export const HOLIDAY_TAG = 'rounded bg-raised font-medium text-muted ring-1 ring-line ring-inset'

function Swatch({ layer }: { layer: Layer }) {
  const box = 'inline-block h-3 w-5 shrink-0 rounded-[4px]'
  if (layer === 'dny') return <span className={cx(box, 'text-center text-[11px] leading-3 font-semibold text-info')} aria-hidden>✦</span>
  if (layer === 'svatky') return <span className={cx(HOLIDAY_TAG, box, 'text-center text-[8px] leading-3')} aria-hidden>CZ</span>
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
  const shown = (['svatky'] as const).filter((l) => layers[l])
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

/** Holidays of one day, or of a whole year (then each line carries its date). */
export interface LayerDetailData {
  kind: 'svatky'
  title: string
  holidays: PublicHoliday[]
  dated: boolean
}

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

/** Small read-only card with the public holidays of a day or a year. Closes with Escape or a click outside and gives focus back. */
export function LayerDetail({ detail, onClose }: { detail: LayerDetailData; onClose: () => void }) {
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

  const layer: Layer = detail.kind

  return createPortal(
    <div className="fade-in fixed inset-0 z-[65] flex items-end justify-center bg-ink/25 p-3 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby={id} className="flex max-h-[min(80vh,640px)] w-full max-w-sm flex-col rounded-2xl bg-surface shadow-panel ring-1 ring-line">
        <header className="flex items-start gap-3 px-4 pt-4 pb-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.08em] text-faint uppercase"><Swatch layer={layer} /> {LAYER_TEXT[layer].label}</p>
            <h2 id={id} className="mt-1 font-display text-lg leading-snug font-semibold break-words text-ink">{detail.title}</h2>
          </div>
          <button type="button" onClick={onClose} autoFocus className="rounded-lg p-1.5 text-muted hover:bg-raised hover:text-ink" aria-label="Zavřít">
            <X className="size-5" />
          </button>
        </header>
        <div className="overflow-y-auto px-4 pb-4">
          <HolidayLines holidays={detail.holidays} dated={detail.dated} />
          <p className="mt-3 text-[11px] leading-snug text-faint">Celostátní dny pracovního klidu podle zákonů jednotlivých zemí. Přesuny volna na jiný den a jednorázové volné dny tu nejsou.</p>
        </div>
      </div>
    </div>,
    document.body,
  )
}
