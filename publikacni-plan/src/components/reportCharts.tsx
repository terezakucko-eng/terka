import { type PointerEvent, type ReactNode, useState } from 'react'
import { type Segment } from './charts'
import { cx } from './ui'

// Charts of the monthly report. They follow the rules of ./charts and add one of their own: nothing is measured
// by script, every position is a share of the width, so the same chart fits a phone, a wide screen and a printed page.
// Layout classes with @ follow the width of the report sheet (a container), not of the window.

const tooltipClass = 'pointer-events-none absolute bottom-full z-10 mb-1.5 rounded-md bg-ink px-2 py-1 text-xs whitespace-nowrap text-surface shadow-panel'

// ---------- sparkline ----------

interface SparklineProps {
  values: (number | null)[]
  /** Name of every point ("listopad 2026"), for the tooltip. */
  labels: string[]
  format: (v: number | null) => string
  /** What the line shows, for screen readers. */
  label: string
  className?: string
}

/**
 * The trend behind a number: a quiet line, a dot on the last value. Its scale runs from the lowest value to the highest,
 * so it shows the shape, not the size; the size is the number above it.
 */
export function Sparkline({ values, labels, format, label, className = 'h-9' }: SparklineProps) {
  const [hover, setHover] = useState<number | null>(null)
  const known = values.filter((v): v is number => v !== null)
  if (known.length < 2) return <div className={className} aria-hidden />
  const n = values.length
  const low = Math.min(...known)
  const span = Math.max(...known) - low
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50)
  // The line keeps clear of the top and bottom edge, where its dots would be cut.
  const y = (v: number) => (span > 0 ? 86 - ((v - low) / span) * 72 : 50)
  let d = ''
  let pen = false
  values.forEach((v, i) => {
    if (v === null) { pen = false; return }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(2)},${y(v).toFixed(2)}`
    pen = true
  })
  const last = values.findLastIndex((v) => v !== null)
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const at = Math.min(n - 1, Math.max(0, Math.round((box.width > 0 ? (e.clientX - box.left) / box.width : 0) * (n - 1))))
    setHover(values[at] === null ? null : at)
  }
  const dot = (i: number, strong: boolean) => {
    const v = values[i]
    return v === null ? null : (
      <span
        className={cx('absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface', strong ? 'size-2' : 'size-1.5')}
        style={{ left: `${x(i)}%`, top: `${y(v)}%`, background: strong ? 'var(--viz-1)' : 'var(--faint)' }}
        aria-hidden
      />
    )
  }
  const first = values.findIndex((v) => v !== null)
  return (
    <div className={cx('px-1.5', className)}>
      <div
        className="relative h-full touch-pan-y"
        role="img"
        aria-label={`${label}: ${labels[first]} ${format(values[first])}, ${labels[last]} ${format(values[last])}`}
        onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
          <path d={d} fill="none" stroke="var(--faint)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {dot(last, true)}
        {hover !== null && hover !== last && dot(hover, false)}
        {hover !== null && (
          <span role="status" className={cx(tooltipClass, x(hover) < 50 ? 'left-0' : 'right-0')}>
            {labels[hover]} · <strong className="tabular-nums">{format(values[hover])}</strong>
          </span>
        )}
      </div>
    </div>
  )
}

// ---------- plan against actual ----------

export interface BulletRow {
  key: string
  label: ReactNode
  /** Name for the tooltip and screen readers. */
  name: string
  /** A row under another one (a part of it). */
  indent?: boolean
  /** Parts of the actual value, drawn end to end. */
  segments: Segment[]
  plan: number | null
  /** The actual value and the plan as text, and the difference in words. */
  value: string
  planText: string
  note: ReactNode
}

/**
 * Bars of what was reached against a plan. All rows share one axis, the share of the plan: the tick of the plan
 * stands at the same place in every row, so rows in different units (revenue, costs) can be read together.
 */
export function BulletChart({ rows, label }: { rows: BulletRow[]; label: string }) {
  const ratio = (r: BulletRow) => (r.plan ? r.segments.reduce((a, s) => a + Math.max(0, s.value), 0) / r.plan : 0)
  const top = Math.max(1.15, ...rows.map(ratio)) * 1.04
  const tick = (1 / top) * 100
  const grid = 'grid grid-cols-1 gap-x-4 gap-y-1 @2xl:grid-cols-[10.5rem_minmax(0,1fr)_minmax(0,17.5rem)] @2xl:items-center'
  return (
    <div role="group" aria-label={label}>
      <div className={cx(grid, 'mb-0.5')} aria-hidden>
        <span className="hidden @2xl:block" />
        <div className="relative h-4 text-[11px] text-muted">
          <span className="absolute left-0">0</span>
          <span className="absolute -translate-x-1/2 font-semibold whitespace-nowrap" style={{ left: `${tick}%` }}>plán = 100 %</span>
        </div>
      </div>
      <ul className="space-y-3 @2xl:space-y-1.5">
        {rows.map((r) => {
          const reached = ratio(r)
          const parts = r.segments.filter((s) => s.value > 0)
          return (
            <li key={r.key} className={grid}>
              <span className={cx('text-[13px] text-ink', r.indent ? 'font-medium @2xl:pl-4' : 'font-semibold')}>{r.label}</span>
              <div
                className="group relative h-6"
                role="img"
                aria-label={r.plan ? `${r.name}: ${r.value}, plán ${r.planText}, ${Math.round(reached * 100)} % plánu` : `${r.name}: ${r.value}, plán není`}
              >
                <div className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 rounded-r-[4px] bg-raised" />
                {r.plan !== null && r.plan > 0 && (
                  <>
                    <div className="absolute left-0 top-1/2 flex h-3 -translate-y-1/2 gap-0.5" style={{ width: `${(reached / top) * 100}%` }}>
                      {parts.map((s, i) => (
                        <span key={s.key} className={cx('min-w-0.5', i === parts.length - 1 && 'rounded-r-[4px]')} style={{ background: s.color, flex: `${s.value} 1 0%` }} />
                      ))}
                    </div>
                    <span className="absolute top-0 h-6 w-0.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${tick}%` }} />
                    <span role="tooltip" className={cx(tooltipClass, 'left-0 hidden group-hover:block')}>
                      <strong>{r.name}</strong> · {r.value} z plánu {r.planText} · {Math.round(reached * 100)} %
                    </span>
                  </>
                )}
              </div>
              <p className="text-[13px] leading-snug text-muted">
                <strong className="text-ink tabular-nums">{r.value}</strong>
                {r.plan !== null && <span className="tabular-nums"> z plánu {r.planText}</span>}
                <span className="block">{r.note}</span>
              </p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ---------- what a change is made of ----------

export interface WaterfallStep {
  key: string
  label: string
  /** What stands behind the step: "návštěv o 6 % víc". */
  detail?: string
  value: number
}

interface WaterfallProps {
  /** Where the change starts from and where it ends: a name and the total as text. */
  start: { label: string; text: string }
  end: { label: string; text: string }
  steps: WaterfallStep[]
  /** A change as text, with its sign. */
  format: (v: number) => string
  label: string
}

const UP = 'var(--ok)'
const DOWN = 'var(--danger)'
const TOTAL = 'var(--viz-1)'

/**
 * A change taken apart step by step. The axis is the change against the start (the start itself is its zero),
 * every step begins where the one before it ended, and the last bar is the change as a whole.
 * A step that adds and one that takes differ by side, by sign and by colour.
 */
export function Waterfall({ start, end, steps, format, label }: WaterfallProps) {
  const ends = steps.reduce<number[]>((all, s) => [...all, (all.at(-1) ?? 0) + s.value], [])
  const total = ends.at(-1) ?? 0
  const low = Math.min(0, ...ends)
  const high = Math.max(0, ...ends)
  const pad = (high - low || 1) * 0.04
  const x = (v: number) => ((v - (low - pad)) / (high - low + 2 * pad || 1)) * 100
  const zero = x(0)
  const grid = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 @xl:grid-cols-[13.5rem_minmax(0,1fr)_7.5rem]'
  const name = (title: string, detail?: string) => (
    <span className="py-1 text-[13px] leading-tight">
      <span className="block font-semibold text-ink">{title}</span>
      {detail && <span className="block text-xs text-muted">{detail}</span>}
    </span>
  )
  const amount = (text: string, strong = false) => <span className={cx('text-right text-[13px] text-ink tabular-nums @xl:order-3', strong && 'font-semibold')}>{text}</span>
  const track = (children: ReactNode, aria?: string) => (
    <div className="group relative col-span-2 h-7 @xl:order-2 @xl:col-span-1 @xl:h-auto @xl:min-h-11 @xl:self-stretch" role={aria ? 'img' : undefined} aria-label={aria} aria-hidden={aria ? undefined : true}>
      <span className="absolute inset-y-0 w-px bg-line-strong" style={{ left: `${zero}%` }} />
      {children}
    </div>
  )
  const bar = (from: number, to: number, color: string) => (
    <span
      className={cx('absolute top-1/2 h-3.5 min-w-0.5 -translate-y-1/2', to >= from ? 'rounded-r-[4px]' : 'rounded-l-[4px]')}
      style={{ left: `${x(Math.min(from, to))}%`, width: `${Math.abs(x(to) - x(from))}%`, background: color }}
    />
  )
  const tip = (at: number, text: ReactNode) => <span role="tooltip" className={cx(tooltipClass, 'hidden group-hover:block', x(at) < 50 ? 'left-0' : 'right-0')}>{text}</span>
  return (
    <div role="group" aria-label={label}>
      <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
        {[[UP, 'přidalo (+)'], [DOWN, 'ubralo (−)'], [TOTAL, 'změna celkem']].map(([color, text]) => (
          <li key={text} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: color }} /> {text}</li>
        ))}
      </ul>
      <ul className="divide-y divide-line @xl:divide-y-0">
        <li className={grid}>
          {name(start.label)}
          {amount(start.text, true)}
          {track(<span className={cx('absolute top-1/2 -translate-y-1/2 text-[11px] whitespace-nowrap text-muted', zero > 60 ? '-translate-x-full pr-1.5' : 'pl-1.5')} style={{ left: `${zero}%` }}>výchozí bod</span>)}
        </li>
        {steps.map((s, i) => {
          const from = i === 0 ? 0 : ends[i - 1]
          return (
            <li key={s.key} className={grid}>
              {name(s.label, s.detail)}
              {amount(format(s.value))}
              {track(
                <>
                  {/* the hairline that carries the running total into the next row */}
                  <span className="absolute top-1/2 hidden h-full w-px bg-line-strong @xl:block" style={{ left: `${x(ends[i])}%` }} />
                  {s.value !== 0 && bar(from, ends[i], s.value > 0 ? UP : DOWN)}
                  {tip(ends[i], <><strong>{s.label}</strong> · {format(s.value)}</>)}
                </>,
                `${s.label}: ${format(s.value)}`,
              )}
            </li>
          )
        })}
        <li className={grid}>
          {name(end.label)}
          {amount(end.text, true)}
          {track(
            <>
              {total !== 0 && bar(0, total, TOTAL)}
              {tip(total, <><strong>Změna celkem</strong> · {format(total)}</>)}
            </>,
            `${end.label}: ${end.text}, změna celkem ${format(total)}`,
          )}
        </li>
      </ul>
    </div>
  )
}
