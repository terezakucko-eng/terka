import { type KeyboardEvent, type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { heatStep, pct, plural, type DiscountPeriod, type HeatRow, type SovChart, type SovSeries } from '../lib/competitorReport'
import { MONTHS, MONTHS_SHORT } from '../lib/dates'

// Charts of the competitor report: plain HTML and SVG, coloured from the variables in competitorReport.css.
// Every mark answers to the pointer and to the keyboard, and each chart has its numbers in a table next to it.

const records = (n: number): string => `${n} ${plural(n, 'zápis', 'zápisy', 'zápisů')}`

const nf1 = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** '61,5' */
export const oneDecimal = (n: number): string => nf1.format(n)

/** '61,5 %' */
export const share = (n: number): string => `${nf1.format(n)}\u00a0%`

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

interface Tip { x: number; top: number; bottom: number; body: ReactNode }

/** One tooltip per chart, pinned to the mark under the pointer or the keyboard focus; it follows the mark when the page scrolls. */
function useTip() {
  const [tip, setTip] = useState<Tip | null>(null)
  const anchor = useRef<Element | null>(null)
  const shown = tip != null
  useEffect(() => {
    if (!shown) return
    const follow = () => {
      const r = anchor.current?.getBoundingClientRect()
      if (r) setTip((t) => t && { ...t, x: r.left + r.width / 2, top: r.top, bottom: r.bottom })
    }
    window.addEventListener('scroll', follow, true)
    return () => window.removeEventListener('scroll', follow, true)
  }, [shown])
  const show = (el: Element, body: ReactNode) => {
    anchor.current = el
    const r = el.getBoundingClientRect()
    setTip({ x: r.left + r.width / 2, top: r.top, bottom: r.bottom, body })
  }
  return { tip, show, hide: () => { anchor.current = null; setTip(null) } }
}

function TipBox({ tip }: { tip: Tip | null }) {
  if (!tip) return null
  const vw = typeof window === 'undefined' ? 1024 : window.innerWidth
  const half = Math.min(148, vw / 2 - 8)
  const below = tip.top < 140
  return <div className={`cr-tip${below ? ' below' : ''}`} role="tooltip" style={{ left: Math.min(Math.max(tip.x, half + 8), vw - half - 8), top: below ? tip.bottom : tip.top }}>{tip.body}</div>
}

export interface LegendItem { key: string; label: ReactNode; className?: string; color?: string }

export function Legend({ title, items }: { title?: string; items: LegendItem[] }) {
  return (
    <ul className="cr-legend">
      {title && <li className="title">{title}</li>}
      {items.map((i) => <li key={i.key}><span className={`sw ${i.className ?? ''}`} style={i.color ? { background: i.color } : undefined} />{i.label}</li>)}
    </ul>
  )
}

// ---------- calendar heat map ----------

/** Which of the five colours a step gets when there are fewer steps than colours: spread over the whole ramp. */
const rampOf = (step: number, steps: number): number => (steps <= 1 ? 3 : 1 + Math.round(((step - 1) * 4) / (steps - 1)))

export function heatLegend(bounds: number[]): LegendItem[] {
  const items: LegendItem[] = bounds.map((hi, i) => {
    const lo = i ? bounds[i - 1] + 1 : 1
    return { key: String(hi), label: lo === hi ? String(lo) : `${lo}–${hi}`, className: `box h${rampOf(i + 1, bounds.length)}` }
  })
  return [...items, { key: 'none', label: 'žádný zápis', className: 'box none' }]
}

export function HeatMap({ rows, bounds, year, onPick }: { rows: HeatRow[]; bounds: number[]; year: number; onPick?: (competitor: string) => void }) {
  const { tip, show, hide } = useTip()
  const totals = MONTHS.map((_, m) => rows.reduce((n, r) => n + r.cells[m].count, 0))
  return (
    <div className="scroll-x">
      <table className="cr-heat">
        <caption className="sr">Počet zápisů o akcích konkurence po měsících, rok {year}</caption>
        <thead>
          <tr>
            <th scope="col" className="name">Konkurent</th>
            {MONTHS_SHORT.map((m, i) => <th key={m} scope="col" title={MONTHS[i]}>{m}</th>)}
            <th scope="col" className="r">Celkem</th>
            <th scope="col" className="r">Nejhlubší sleva</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <th scope="row" className="name" title={row.name}>{row.name}</th>
              {row.cells.map((c, m) => {
                if (!c.count) return <td key={m}><span className="cr-cell none" role="img" aria-label={`${MONTHS[m]}: žádný zápis`} /></td>
                const body = (
                  <>
                    <b>{row.name} · {MONTHS[m]} {year}</b>
                    <span>{records(c.count)}</span>
                    <span>{c.deepest != null ? `Nejhlubší sleva: až ${pct(c.deepest)}` : 'Slevu v procentech žádný neuvádí'}</span>
                    <span>{c.channels.map(([name, n]) => `${name} ${n}×`).join(', ')}</span>
                  </>
                )
                return (
                  <td key={m}>
                    <button
                      type="button" className={`cr-cell h${rampOf(heatStep(c.count, bounds), bounds.length)}`}
                      aria-label={`${row.name}, ${MONTHS[m]} ${year}: ${records(c.count)}${c.deepest != null ? `, nejhlubší sleva až ${pct(c.deepest)}` : ''}`}
                      onMouseEnter={(e) => show(e.currentTarget, body)} onMouseLeave={hide} onFocus={(e) => show(e.currentTarget, body)} onBlur={hide}
                      onClick={() => onPick?.(row.name)}
                    >{c.count}</button>
                  </td>
                )
              })}
              <td className="r">{row.total}</td>
              <td className="r">{row.deepest != null ? `až ${pct(row.deepest)}` : <span className="faint">neuvedena</span>}</td>
            </tr>
          ))}
        </tbody>
        {rows.length > 1 && (
          <tfoot>
            <tr>
              <th scope="row" className="name">Všichni</th>
              {totals.map((n, m) => <td key={m}>{n || ''}</td>)}
              <td className="r">{totals.reduce((a, n) => a + n, 0)}</td>
              <td />
            </tr>
          </tfoot>
        )}
      </table>
      <TipBox tip={tip} />
    </div>
  )
}

// ---------- discount depth over time ----------

type DepthRow = { kind: 'period'; p: DiscountPeriod } | { kind: 'gap'; from: string; to: string; count: number }

/** Two or more periods in a row with no record at all take one line, so the gap is seen but does not fill the page. */
function depthRows(periods: DiscountPeriod[]): DepthRow[] {
  const out: DepthRow[] = []
  for (let i = 0; i < periods.length; i++) {
    let j = i
    while (j < periods.length && periods[j].records === 0) j++
    if (j - i >= 2) { out.push({ kind: 'gap', from: periods[i].label, to: periods[j - 1].label, count: j - i }); i = j - 1 } else out.push({ kind: 'period', p: periods[i] })
  }
  return out
}

export function DepthBars({ periods }: { periods: DiscountPeriod[] }) {
  const { tip, show, hide } = useTip()
  return (
    <div>
      <ul className="cr-depth">
        {depthRows(periods).map((row) => {
          if (row.kind === 'gap') return <li key={row.from} className="gap"><span className="label">{row.from} – {row.to}</span><span className="rule" /><span className="values">žádný zápis</span></li>
          const p = row.p
          const body = (
            <>
              <b>{p.label}</b>
              <span>{p.records ? `Slevu v procentech uvádí ${p.withDiscount} z celkových ${p.records} zápisů.` : 'Žádný zápis.'}</span>
              {p.median != null && <span>Medián slevy: {pct(p.median)}</span>}
              {p.max != null && <span>Nejhlubší sleva: až {pct(p.max)}</span>}
              {p.median == null && p.withDiscount > 0 && <span>Na medián je zápisů se slevou málo.</span>}
            </>
          )
          return (
            <li key={p.key}>
              <span className="label">{p.label}</span>
              <div className="cr-track" tabIndex={0} role="img"
                aria-label={`${p.label}: ${p.median != null ? `medián slevy ${pct(p.median)}, ` : ''}${p.max != null ? `nejhlubší sleva až ${pct(p.max)}` : 'bez údaje o slevě'}`}
                onMouseEnter={(e) => show(e.currentTarget, body)} onMouseLeave={hide} onFocus={(e) => show(e.currentTarget, body)} onBlur={hide}>
                {p.median != null && <span className="median" style={{ width: `${Math.min(100, p.median)}%` }} />}
                {p.max != null && <span className="max" style={{ left: `${Math.min(100, p.max)}%` }} />}
              </div>
              <span className="values">
                {!p.records ? 'žádný zápis' : p.max == null ? `zápisů ${p.records}, slevu v procentech neuvádí žádný` : (
                  <>{p.median != null ? <>medián <b>{pct(p.median)}</b>, </> : null}nejvýš <b>{pct(p.max)}</b>{p.median == null && <> (na medián je to málo)</>}</>
                )}
              </span>
            </li>
          )
        })}
        <li className="axis" aria-hidden>
          <span className="label" />
          <div className="cr-axis">{[0, 25, 50, 75, 100].map((v) => <span key={v} style={{ left: `${v}%` }}>{v} %</span>)}</div>
          <span className="values" />
        </li>
      </ul>
      <TipBox tip={tip} />
    </div>
  )
}

// ---------- share of voice ----------

/** '2026-11' → 'listopad 2026' */
export const monthLong = (month: string): string => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`

const cut = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s)

/** A path that breaks where a value is missing. */
function pathOf(values: (number | null)[], x: (i: number) => number, y: (v: number) => number): string {
  let d = '', pen = false
  values.forEach((v, i) => {
    if (v == null) { pen = false; return }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`
    pen = true
  })
  return d
}

/** Points with no neighbour on either side; a line cannot show them, a dot can. */
const lonely = (values: (number | null)[]): number[] => values.flatMap((v, i) => (v != null && values[i - 1] == null && values[i + 1] == null ? [i] : []))

const lastIndex = (values: (number | null)[]): number => { for (let i = values.length - 1; i >= 0; i--) if (values[i] != null) return i; return -1 }

/** Round steps for an axis that is not a share: 1, 2, 2.5 or 5 times a power of ten. */
export function niceStep(span: number, ticks = 4): number {
  const raw = Math.max(span, 1e-9) / ticks
  const p = 10 ** Math.floor(Math.log10(raw))
  return ([1, 2, 2.5, 5, 10].find((k) => k * p >= raw) ?? 10) * p
}

/**
 * Lines over months. 'share' is a percentage from 0 to at most 100 (share of voice); 'count' starts at zero
 * (orders); 'change' can go below zero and keeps the zero line (change against a year earlier).
 */
export function SovLines({ chart, colorOf, label, scale = 'share', format = share, tick }: { chart: SovChart; colorOf: (s: SovSeries) => string; label: string; scale?: 'share' | 'count' | 'change'; format?: (v: number) => string; tick?: (v: number) => string }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [at, setAt] = useState<number | null>(null)
  const n = chart.months.length
  const series = [...(chart.rest ? [chart.rest] : []), ...[...chart.others].reverse(), ...(chart.hero ? [chart.hero] : [])]
  const wide = width >= 640
  const height = width < 520 ? 240 : 300
  const numbers = series.flatMap((s) => s.values.filter((v): v is number => v != null))
  let yMin = 0, yMax: number, step: number
  if (scale === 'share') {
    const top = Math.max(1, ...numbers)
    step = top <= 20 ? 5 : top <= 50 ? 10 : 20
    yMax = Math.min(100, Math.ceil(top / step) * step) || step
  } else {
    const hi = Math.max(0, ...numbers), lo = scale === 'change' ? Math.min(0, ...numbers) : 0
    step = niceStep(hi - lo)
    yMin = Math.floor(lo / step) * step
    yMax = Math.max(yMin + step, Math.ceil(hi / step) * step)
  }
  const yTicks = Array.from({ length: Math.round((yMax - yMin) / step) + 1 }, (_, i) => yMin + i * step)
  const tickText = (t: number): string => (tick ? tick(t) : scale === 'share' ? `${t} %` : format(t))
  const ml = scale === 'share' ? 40 : 14 + 6.5 * Math.max(...yTicks.map((t) => tickText(t).length)), mt = 10, mb = 24, mr = wide ? 160 : 12
  const plotW = Math.max(10, width - ml - mr), plotH = height - mt - mb
  const x = (i: number): number => ml + (n <= 1 ? plotW / 2 : (i * plotW) / (n - 1))
  const y = (v: number): number => mt + plotH * (1 - (v - yMin) / (yMax - yMin))
  const januaries = chart.months.flatMap((m, i) => (m.endsWith('-01') ? [i] : []))
  const firstLabelled = januaries[0] ?? n
  const startLabel = n > 0 && firstLabelled > 0 && x(firstLabelled) - x(0) > 56

  // Names at the line ends, at most four, pushed apart so they do not sit on each other.
  const ends = wide ? [...(chart.hero ? [chart.hero] : []), ...chart.others].filter((s) => lastIndex(s.values) === n - 1).slice(0, 4)
    .map((s) => ({ s, v: s.values[n - 1]!, ty: y(s.values[n - 1]!) })).sort((a, b) => a.ty - b.ty) : []
  for (let i = 1; i < ends.length; i++) ends[i].ty = Math.max(ends[i].ty, ends[i - 1].ty + 15)
  for (let i = ends.length - 1; i >= 0; i--) ends[i].ty = Math.min(ends[i].ty, mt + plotH - (ends.length - 1 - i) * 15)

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const i = n <= 1 ? 0 : Math.round(((e.clientX - r.left - ml) / plotW) * (n - 1))
    setAt(Math.min(n - 1, Math.max(0, i)))
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { setAt(null); return }
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
    if (!d) return
    e.preventDefault()
    setAt((i) => Math.min(n - 1, Math.max(0, (i ?? n - 1) + d)))
  }
  const hover = at != null && at < n ? [...series].reverse().map((s) => ({ s, v: s.values[at] })).sort((a, b) => (b.v ?? -1) - (a.v ?? -1)) : []
  const flip = at != null && x(at) > ml + plotW / 2

  return (
    <div className="cr-chart" ref={ref} tabIndex={0} role="group" aria-label={`${label} Šipkami vlevo a vpravo projdeš jednotlivé měsíce.`}
      onKeyDown={key} onFocus={() => setAt((i) => i ?? n - 1)} onBlur={() => setAt(null)}>
      {width > 0 && n > 0 && (
        <svg width={width} height={height} role="img" aria-label={label} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)}>
          {yTicks.map((t) => (
            <g key={t}>
              <line className={t ? 'grid' : 'base'} x1={ml} x2={ml + plotW} y1={y(t)} y2={y(t)} />
              <text x={ml - 8} y={y(t) + 4} textAnchor="end">{tickText(t)}</text>
            </g>
          ))}
          {januaries.map((i) => (
            <g key={i}>
              {i > 0 && <line className="grid" x1={x(i)} x2={x(i)} y1={mt} y2={mt + plotH} />}
              <text x={x(i)} y={height - 6} textAnchor={i === 0 ? 'start' : 'middle'}>{chart.months[i].slice(0, 4)}</text>
            </g>
          ))}
          {startLabel && <text x={x(0)} y={height - 6} textAnchor="start">{MONTHS_SHORT[Number(chart.months[0].slice(5, 7)) - 1]} {chart.months[0].slice(0, 4)}</text>}
          {at != null && <line className="cross" x1={x(at)} x2={x(at)} y1={mt} y2={mt + plotH} />}
          {series.map((s) => {
            const hero = s === chart.hero, color = colorOf(s)
            return (
              <g key={s.key}>
                <path d={pathOf(s.values, x, y)} fill="none" stroke={color} strokeWidth={hero ? 2.5 : s.key === '__rest' ? 1.5 : 2} strokeLinejoin="round" strokeLinecap="round" />
                {lonely(s.values).map((i) => <circle key={i} cx={x(i)} cy={y(s.values[i]!)} r={hero ? 3 : 2.5} fill={color} />)}
              </g>
            )
          })}
          {ends.map(({ s, v, ty }) => (
            <g key={s.key}>
              <circle className="ring" cx={x(n - 1)} cy={y(v)} r={s === chart.hero ? 5 : 4} fill={colorOf(s)} />
              <text className="end" x={x(n - 1) + 12} y={ty + 4}>{cut(s.label, 15)} <tspan className="v">{format(v)}</tspan></text>
            </g>
          ))}
          {!ends.length && chart.hero && lastIndex(chart.hero.values) >= 0 && (
            <circle className="ring" cx={x(lastIndex(chart.hero.values))} cy={y(chart.hero.values[lastIndex(chart.hero.values)]!)} r={5} fill={colorOf(chart.hero)} />
          )}
          {at != null && hover.map(({ s, v }) => v != null && <circle key={s.key} className="ring" cx={x(at)} cy={y(v)} r={4.5} fill={colorOf(s)} />)}
        </svg>
      )}
      {at != null && at < n && (
        <div className="cr-hover" role="presentation" style={flip ? { right: width - x(at) + 12 } : { left: x(at) + 12 }}>
          <b>{monthLong(chart.months[at])}</b>
          <table>
            <tbody>
              {hover.map(({ s, v }) => (
                <tr key={s.key}>
                  <td><span className="sw" style={{ background: colorOf(s) }} /></td>
                  <td className="n">{s.label}</td>
                  <td className="v">{v != null ? format(v) : 'bez dat'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
