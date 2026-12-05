import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { cx } from './ui'

// Small chart kit of the dashboard. Rules it keeps: one axis starting at zero, thin marks, text in
// text colours (a coloured mark beside it carries identity), a legend for two and more series,
// a tooltip on hover or touch, and the same numbers available as a table.

export interface LineSeries {
  key: string
  label: string
  /** CSS colour of the mark. */
  color: string
  dashed?: boolean
  /** The series the chart is about: drawn last, a little thicker, with a dot at its last value. */
  primary?: boolean
  values: (number | null)[]
}

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}

/** Round axis from zero to just above the largest value, in at most five steps. */
export function niceScale(max: number, steps = 5): { max: number; step: number } {
  if (!(max > 0)) return { max: 1, step: 1 }
  const pow = 10 ** Math.floor(Math.log10(max / steps))
  const step = [1, 2, 2.5, 5, 10, 20].map((k) => k * pow).find((s) => Math.ceil(max / s - 1e-9) <= steps) ?? 20 * pow
  return { max: Math.ceil(max / step - 1e-9) * step, step }
}

function Swatch({ color, dashed }: { color: string; dashed?: boolean }) {
  return (
    <svg width="18" height="8" aria-hidden className="shrink-0">
      <line x1="1" y1="4" x2="17" y2="4" stroke={color} strokeWidth="2" strokeLinecap="round" strokeDasharray={dashed ? '4 4' : undefined} />
    </svg>
  )
}

export function Legend({ series }: { series: Pick<LineSeries, 'key' | 'label' | 'color' | 'dashed'>[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5"><Swatch color={s.color} dashed={s.dashed} /> {s.label}</li>
      ))}
    </ul>
  )
}

interface LineChartProps {
  series: LineSeries[]
  /** Name of every point, used in the tooltip and the table ("3. 12.", "listopad"). */
  labels: string[]
  /** Axis label of every point; '' leaves the tick unlabeled. */
  ticks: string[]
  format: (v: number | null) => string
  axisFormat: (v: number) => string
  /** What the chart shows, for screen readers. */
  label: string
  height?: number
}

const PAD = { top: 10, right: 12, bottom: 22, left: 46 }

export function LineChart({ series, labels, ticks, format, axisFormat, label, height = 220 }: LineChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const n = labels.length
  const w = Math.max(width, 240)
  const plotW = w - PAD.left - PAD.right
  const plotH = height - PAD.top - PAD.bottom
  const top = Math.max(0, ...series.flatMap((s) => s.values.filter((v): v is number => v !== null)))
  const scale = niceScale(top)
  const x = (i: number) => PAD.left + (n > 1 ? (i / (n - 1)) * plotW : plotW / 2)
  const y = (v: number) => PAD.top + plotH - (v / scale.max) * plotH
  const gridValues = Array.from({ length: Math.round(scale.max / scale.step) + 1 }, (_, i) => i * scale.step)

  const path = (values: (number | null)[]) => {
    let d = ''
    let pen = false
    values.forEach((v, i) => {
      if (v === null) { pen = false; return }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
      pen = true
    })
    return d
  }
  // Secondary series first, so the primary line sits on top.
  const ordered = [...series].sort((a, b) => Number(a.primary ?? false) - Number(b.primary ?? false))

  const pick = (e: PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const ratio = box.width > 0 ? (e.clientX - box.left) / box.width : 0
    setHover(Math.min(n - 1, Math.max(0, Math.round(ratio * (n - 1)))))
  }
  const hx = hover === null ? 0 : x(hover)
  const flip = hx > w / 2

  return (
    <div>
      <div ref={ref} className="relative">
        {width > 0 && (
          <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`} role="img" aria-label={label} className="block touch-pan-y select-none">
            {gridValues.map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={w - PAD.right} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth="1" />
                <text x={PAD.left - 6} y={y(v) + 3.5} textAnchor="end" fontSize="10.5" fill="var(--faint)" className="tabular-nums">{axisFormat(v)}</text>
              </g>
            ))}
            {ticks.map((t, i) => t && (
              <text key={i} x={x(i)} y={height - 6} textAnchor="middle" fontSize="10.5" fill="var(--faint)">{t}</text>
            ))}
            {hover !== null && <line x1={hx} x2={hx} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--line-strong)" strokeWidth="1" />}
            {ordered.map((s) => (
              <path key={s.key} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={s.primary ? 2.5 : 2} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={s.dashed ? '5 5' : undefined} />
            ))}
            {ordered.filter((s) => s.primary).map((s) => {
              const last = s.values.findLastIndex((v) => v !== null)
              const v = last >= 0 ? s.values[last] : null
              return v === null || v === undefined ? null : <circle key={s.key} cx={x(last)} cy={y(v)} r="4" fill={s.color} stroke="var(--surface)" strokeWidth="2" />
            })}
            {hover !== null && ordered.map((s) => {
              const v = s.values[hover]
              return v === null || v === undefined ? null : <circle key={s.key} cx={hx} cy={y(v)} r="4.5" fill={s.color} stroke="var(--surface)" strokeWidth="2" />
            })}
            <rect
              x={PAD.left} y={PAD.top} width={plotW} height={plotH} fill="transparent"
              onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)}
            />
          </svg>
        )}
        {hover !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-2 z-10 min-w-36 rounded-lg bg-surface px-3 py-2 text-xs shadow-panel ring-1 ring-line"
            style={flip ? { right: w - hx + 10 } : { left: hx + 10 }}
          >
            <p className="mb-1 font-bold text-ink">{labels[hover]}</p>
            <ul className="space-y-0.5">
              {series.map((s) => (
                <li key={s.key} className="flex items-center gap-1.5 text-muted">
                  <Swatch color={s.color} dashed={s.dashed} />
                  <span className="flex-1">{s.label}</span>
                  <span className="font-semibold text-ink tabular-nums">{format(s.values[hover] ?? null)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <TableView labels={labels} series={series} format={format} />
    </div>
  )
}

/** The chart's numbers as a table, folded away by default. */
function TableView({ labels, series, format }: { labels: string[]; series: LineSeries[]; format: (v: number | null) => string }) {
  const [open, setOpen] = useState(false)
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="mt-2">
      <summary className="inline-flex cursor-pointer list-none rounded-md px-1.5 py-0.5 text-xs font-semibold text-muted hover:bg-raised hover:text-ink">
        {open ? 'Skrýt tabulku' : 'Zobrazit jako tabulku'}
      </summary>
      {open && (
        <div className="mt-2 max-h-72 overflow-auto rounded-lg ring-1 ring-line">
          <table className="w-full text-xs tabular-nums">
            <thead className="sticky top-0 bg-raised text-muted">
              <tr>
                <th scope="col" className="px-2.5 py-1.5 text-left font-semibold">Období</th>
                {series.map((s) => <th key={s.key} scope="col" className="px-2.5 py-1.5 text-right font-semibold">{s.label}</th>)}
              </tr>
            </thead>
            <tbody>
              {labels.map((l, i) => (
                <tr key={l} className="border-t border-line">
                  <th scope="row" className="px-2.5 py-1 text-left font-medium text-ink">{l}</th>
                  {series.map((s) => <td key={s.key} className="px-2.5 py-1 text-right text-ink">{format(s.values[i] ?? null)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  )
}

export interface Segment { key: string; label: string; value: number; color: string }

/** One thin bar split into parts, each named above it with its amount and share. */
export function SplitBar({ segments, format, label }: { segments: Segment[]; format: (v: number) => string; label: string }) {
  const total = segments.reduce((a, s) => a + Math.max(0, s.value), 0)
  if (total <= 0) return null
  return (
    <div role="img" aria-label={`${label}: ${segments.map((s) => `${s.label} ${format(s.value)}`).join(', ')}`}>
      <div className="mb-1.5 flex flex-wrap gap-x-6 gap-y-1">
        {segments.map((s) => (
          <p key={s.key} className="flex items-center gap-1.5 text-sm text-muted">
            <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden />
            {s.label}
            <strong className="text-ink tabular-nums">{format(s.value)}</strong>
            <span className="tabular-nums">{Math.round((s.value / total) * 100)} %</span>
          </p>
        ))}
      </div>
      <div className="flex h-3 gap-0.5">
        {segments.filter((s) => s.value > 0).map((s, i, shown) => (
          <span
            key={s.key}
            className={cx(i === 0 && 'rounded-l-[4px]', i === shown.length - 1 && 'rounded-r-[4px]')}
            style={{ background: s.color, width: `${(s.value / total) * 100}%` }}
          />
        ))}
      </div>
    </div>
  )
}

export interface MixRow { key: string; label: string; total: string; segments: Segment[] }

/**
 * A bar per row, every bar split into the same parts and stretched to the same width: what each row is made of,
 * whatever its size. The parts keep their colour and order from row to row; one wide enough carries its share,
 * and each names itself with its amount on hover. `total` is the size of the row, written beside its bar.
 */
export function MixBars({ rows, format, label }: { rows: MixRow[]; format: (v: number) => string; label: string }) {
  const shown = rows.filter((row) => row.segments.some((s) => s.value > 0))
  if (shown.length === 0) return null
  const percent = (share: number) => `${(share * 100).toLocaleString('cs-CZ', { maximumFractionDigits: share < 0.1 ? 1 : 0 })}\u00a0%`
  return (
    <div aria-label={label} role="group">
      <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-hidden>
        {shown[0].segments.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-[3px]" style={{ background: s.color }} /> {s.label}</li>
        ))}
      </ul>
      <ul className="space-y-2">
        {shown.map((row) => {
          const total = row.segments.reduce((a, s) => a + Math.max(0, s.value), 0)
          const parts = row.segments.filter((s) => s.value > 0)
          const starts = parts.map((_, i) => parts.slice(0, i).reduce((a, s) => a + s.value, 0) / total)
          return (
            <li key={row.key} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,10rem)_1fr_minmax(5.5rem,auto)]">
              <span className="truncate text-[13px] font-medium text-ink">{row.label}</span>
              <span className="text-right text-[13px] text-muted tabular-nums sm:order-3">{row.total}</span>
              <div
                className="col-span-2 flex h-5 gap-0.5 sm:order-2 sm:col-span-1"
                role="img"
                aria-label={`${row.label}: ${parts.map((s) => `${s.label} ${percent(s.value / total)}`).join(', ')}`}
              >
                {parts.map((s, i) => {
                  const share = s.value / total
                  return (
                    <span
                      key={s.key}
                      className={cx('group relative flex min-w-0.5 items-center justify-center', i === 0 && 'rounded-l-[4px]', i === parts.length - 1 && 'rounded-r-[4px]')}
                      style={{ background: s.color, flex: `${s.value} 1 0%` }}
                    >
                      {share >= 0.11 && <span className="text-[11px] font-semibold text-[#0b0b0b] tabular-nums" aria-hidden>{percent(share)}</span>}
                      <span
                        role="tooltip"
                        className={cx(
                          'pointer-events-none absolute bottom-full z-10 mb-1.5 hidden rounded-md bg-ink px-2 py-1 text-xs whitespace-nowrap text-surface shadow-panel group-hover:block',
                          starts[i] + share / 2 < 0.5 ? 'left-0' : 'right-0',
                        )}
                      >
                        <strong>{s.label}</strong> · {format(s.value)} · {percent(share)}
                      </span>
                    </span>
                  )
                })}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** A magnitude bar for a table cell: the number with a thin bar under it. */
export function BarCell({ value, max, color = 'var(--viz-1)', children }: { value: number; max: number; color?: string; children: ReactNode }) {
  return (
    <div className="min-w-24">
      <div className="text-right text-ink tabular-nums">{children}</div>
      <div className="mt-1 h-1.5 rounded-r-[4px]" style={{ background: color, width: `${max > 0 ? Math.max(1, (value / max) * 100) : 0}%` }} aria-hidden />
    </div>
  )
}
