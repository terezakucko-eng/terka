import { type ReactNode, useEffect, useRef, useState } from 'react'
import { fKc, fN, fP, fS, kcTick } from './format'
import { type KanalRow, type KrivkaRow, type Metrika } from './model'

// Charts of the Avengers screens: plain SVG sized from the width they are given, one tooltip each. Bars that
// go left are money missing, bars that go right are money above plan.

const EFFECT_NAMES = ['Návštěvy', 'Konverze', 'Hodnota objednávky']
const EFFECT_COLORS = ['var(--viz-1)', 'var(--viz-2)', 'var(--viz-3)']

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

// d3-like round tick values
function tickStep(lo: number, hi: number, count: number): number {
  const raw = (hi - lo) / Math.max(1, count)
  if (!(raw > 0)) return 1
  const pow = 10 ** Math.floor(Math.log10(raw))
  const err = raw / pow
  return pow * (err >= 7.07 ? 10 : err >= 3.16 ? 5 : err >= 1.41 ? 2 : 1)
}

export function niceDomain(lo: number, hi: number, count: number): [number, number] {
  if (lo === hi) return [lo, lo + 1]
  const step = tickStep(lo, hi, count)
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step]
}

export function ticks(lo: number, hi: number, count: number): number[] {
  const step = tickStep(lo, hi, count)
  const out: number[] = []
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v)
  return out
}

/** Drops every other tick until they are at least `gap` pixels apart. */
export function thinTicks(all: number[], area: number, gap: number): number[] {
  let t = all
  while (t.length > 2 && area / (t.length - 1) < gap) t = t.filter((_, i) => i % 2 === 0)
  return t
}

const linear = (d0: number, d1: number, r0: number, r1: number) => (v: number) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0)

interface Tip { x: number; y: number; title: string; lines: string[] }

function Tooltip({ tip, width }: { tip: Tip | null; width: number }) {
  if (!tip) return null
  // Right half of the chart: the box opens to the left of the pointer, so it never leaves the chart.
  const flip = tip.x > width / 2
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-10 max-w-[280px] rounded-lg bg-surface px-2.5 py-1.5 text-xs leading-snug text-muted tabular-nums shadow-panel ring-1 ring-line-strong"
      style={{ left: flip ? tip.x - 12 : tip.x + 12, top: Math.max(0, tip.y - 10), transform: `translate(${flip ? '-100%' : '0'}, -100%)` }}
    >
      <b className="block text-ink">{tip.title}</b>
      {tip.lines.map((l) => <span key={l} className="block">{l}</span>)}
    </div>
  )
}

function Legend({ items }: { items: { text: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="mb-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <li key={i.text} className="flex items-center gap-1.5">
          <svg width="16" height="8" aria-hidden><line x1="1" y1="4" x2="15" y2="4" stroke={i.color} strokeWidth="3" strokeLinecap="round" strokeDasharray={i.dashed ? '3 3' : undefined} /></svg>
          {i.text}
        </li>
      ))}
    </ul>
  )
}

function Frame({ children, legend, tip, width, innerRef }: { children: ReactNode; legend?: ReactNode; tip: Tip | null; width: number; innerRef: React.RefObject<HTMLDivElement | null> }) {
  return <div ref={innerRef} className="relative min-w-0">{legend}{children}<Tooltip tip={tip} width={width} /></div>
}

const POINTER = (host: HTMLElement | null, ev: React.PointerEvent) => {
  const r = host?.getBoundingClientRect()
  return { x: ev.clientX - (r?.left ?? 0), y: ev.clientY - (r?.top ?? 0) }
}

// ---------- gap to plan, split into the three effects ----------

export interface DriverRow { label: string; effects: [number | null, number | null, number | null]; net: number | null }

export function DriverChart({ rows, rowH, aria }: { rows: DriverRow[]; rowH: number; aria: string }) {
  const [ref, measured] = useWidth<HTMLDivElement>()
  const [tip, setTip] = useState<Tip | null>(null)
  const w = Math.max(300, measured || 640)
  const labelW = Math.min(100, Math.round(w * 0.24))
  const rightW = Math.min(112, Math.round(w * 0.3))
  const top = 6
  const h = top + rows.length * rowH + 30
  const parts = rows.map((r) => r.effects.map((e) => e ?? 0))
  const lo = Math.min(0, ...parts.map((p) => p.reduce((s, v) => s + (v < 0 ? v : 0), 0)))
  const hi = Math.max(0, ...parts.map((p) => p.reduce((s, v) => s + (v > 0 ? v : 0), 0)))
  const [d0, d1] = niceDomain(lo, hi === lo ? lo + 1 : hi, 4)
  const x = linear(d0, d1, labelW + 6, w - rightW)
  const tk = thinTicks(ticks(d0, d1, 10), w - labelW - rightW, 78)
  const bottom = top + rows.length * rowH
  return (
    <Frame innerRef={ref} tip={tip} width={w} legend={<Legend items={EFFECT_NAMES.map((t, i) => ({ text: t, color: EFFECT_COLORS[i] }))} />}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={aria} className="block h-auto w-full overflow-visible">
        {tk.map((t) => <line key={t} x1={x(t)} x2={x(t)} y1={top} y2={bottom} className="stroke-line" />)}
        {tk.map((t) => <text key={`l${t}`} x={x(t)} y={bottom + 18} textAnchor="middle" fontSize={12} className="fill-muted">{kcTick(t)}</text>)}
        <line x1={x(0)} x2={x(0)} y1={top} y2={bottom} className="stroke-line-strong" />
        {rows.map((r, i) => {
          const y = top + i * rowH + 5
          const bh = rowH - 10
          let pos = 0
          let neg = 0
          return (
            <g key={r.label}>
              {r.effects.map((v, j) => {
                if (v == null || v === 0) return null
                const x0 = v > 0 ? x(pos) : x(neg + v)
                const x1 = v > 0 ? x(pos + v) : x(neg)
                if (v > 0) pos += v; else neg += v
                return (
                  <rect key={j} x={x0} y={y} width={Math.max(1, x1 - x0)} height={bh} rx={2} fill={EFFECT_COLORS[j]}
                    onPointerMove={(ev) => setTip({ ...POINTER(ref.current, ev), title: `${r.label}: ${EFFECT_NAMES[j].toLowerCase()}`, lines: [fS(v)] })}
                    onPointerLeave={() => setTip(null)} />
                )
              })}
              <text x={0} y={y + bh / 2} dy="0.35em" fontSize={12} className="fill-muted">{r.label}</text>
              {r.net != null && (
                <>
                  <circle cx={x(r.net)} cy={y + bh / 2} r={3} className="fill-ink stroke-surface" />
                  <text x={w - 2} y={y + bh / 2} dy="0.35em" textAnchor="end" fontSize={12} className="fill-ink font-medium">{fS(r.net)}</text>
                </>
              )}
            </g>
          )
        })}
      </svg>
    </Frame>
  )
}

// ---------- channels ----------

export function ChannelChart({ rows: all }: { rows: KanalRow[] }) {
  const [ref, measured] = useWidth<HTMLDivElement>()
  const [tip, setTip] = useState<Tip | null>(null)
  const rows = all.length > 18 ? all.slice(0, 14).concat(all.slice(-4)) : all
  const w = Math.max(300, measured || 640)
  const labelW = Math.min(200, Math.round(w * 0.4))
  const narrow = w < 520
  const rightW = narrow ? 104 : 150
  const rowH = 26
  const top = 6
  const h = top + rows.length * rowH + 30
  const lo = Math.min(0, ...rows.map((r) => r.rozdil))
  const hi = Math.max(0, ...rows.map((r) => r.rozdil))
  const [d0, d1] = niceDomain(lo, hi === lo ? lo + 1 : hi, 4)
  const x = linear(d0, d1, labelW + 6, w - rightW)
  const tk = thinTicks(ticks(d0, d1, 10), w - labelW - rightW, 78)
  const bottom = top + rows.length * rowH
  const maxChars = Math.max(10, Math.floor(labelW / 6.6))
  return (
    <Frame innerRef={ref} tip={tip} width={w}
      legend={all.length > rows.length ? <p className="mb-1.5 text-xs text-muted">Zobrazeno 14 nejhorších a 4 nejlepší kanály z {all.length}.</p> : undefined}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" className="block h-auto w-full overflow-visible"
        aria-label={`Rozdíl odhadu tržby od plánu po kanálech: ${rows.slice(0, 5).map((r) => `${r.kanal} ${fS(r.rozdil)}`).join(', ')}`}>
        {tk.map((t) => <line key={t} x1={x(t)} x2={x(t)} y1={top} y2={bottom} className="stroke-line" />)}
        {tk.map((t) => <text key={`l${t}`} x={x(t)} y={bottom + 18} textAnchor="middle" fontSize={12} className="fill-muted">{kcTick(t)}</text>)}
        <line x1={x(0)} x2={x(0)} y1={top} y2={bottom} className="stroke-line-strong" />
        {rows.map((r, i) => {
          const y = top + i * rowH + 4
          const bh = rowH - 8
          const x0 = r.rozdil < 0 ? x(r.rozdil) : x(0)
          const x1 = r.rozdil < 0 ? x(0) : x(r.rozdil)
          return (
            <g key={r.kanal}>
              <rect x={x0} y={y} width={Math.max(1, x1 - x0)} height={bh} rx={2} fill={r.rozdil < 0 ? 'var(--danger)' : 'var(--ok)'}
                onPointerMove={(ev) => setTip({ ...POINTER(ref.current, ev), title: r.kanal, lines: [
                  `Plán tržby: ${fKc(r.plan)}`, `Odhad tržby: ${fKc(r.rr)}`, `Rozdíl: ${fS(r.rozdil)} (${fP(r.plneni, 0)})`,
                  r.pricina ? `Hlavní příčina: ${r.pricina}` : 'Příčina: nelze určit',
                ] })}
                onPointerLeave={() => setTip(null)} />
              <text x={0} y={y + bh / 2} dy="0.35em" fontSize={12} className="fill-muted">{r.kanal.length > maxChars ? `${r.kanal.slice(0, maxChars - 1)}…` : r.kanal}</text>
              <text x={w - 2} y={y + bh / 2} dy="0.35em" textAnchor="end" fontSize={12} className="fill-ink font-medium">{narrow ? fS(r.rozdil) : `${fS(r.rozdil)} · ${fP(r.plneni, 0)}`}</text>
            </g>
          )
        })}
      </svg>
    </Frame>
  )
}

// ---------- days of the month ----------

export interface MetricSpec { name: string; format: (v: number | null) => string; tick: (v: number) => string }

export const METRICS: Record<Metrika, MetricSpec> = {
  trzba: { name: 'Tržba', format: fKc, tick: kcTick },
  gm: { name: 'Hrubá marže', format: fKc, tick: kcTick },
  vis: { name: 'Návštěvy', format: fN, tick: kcTick },
  ord: { name: 'Objednávky', format: fN, tick: (v) => String(Math.round(v)) },
  cr: { name: 'Konverzní poměr', format: (v) => fP(v, 2), tick: (v) => `${v.toFixed(0)} %` },
  aov: { name: 'Hodnota objednávky', format: fKc, tick: (v) => String(Math.round(v)) },
}

export function DailyChart({ rows: all, metric, market, today }: { rows: KrivkaRow[]; metric: Metrika; market: string; today: number }) {
  const [ref, measured] = useWidth<HTMLDivElement>()
  const [tip, setTip] = useState<Tip | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const M = METRICS[metric]
  const rows = all.filter((r) => r.metrika === metric && r.trh === market && /^\d+$/.test(r.den))
    .map((r) => ({ den: Number(r.den), cil: r.cil, sk: r.skutecnost })).sort((a, b) => a.den - b.den)
  if (!rows.length) return <p className="text-sm text-muted">Pro tento výběr nejsou denní data.</p>
  const w = Math.max(300, measured || 640)
  const h = 300
  const ml = 58, mr = 12, mt = 12, mb = 28
  const maxDen = rows[rows.length - 1].den
  const x = linear(1, Math.max(2, maxDen), ml, w - mr)
  const [, yMax] = niceDomain(0, Math.max(1, ...rows.map((r) => Math.max(r.cil ?? 0, r.sk ?? 0))), 5)
  const y = linear(0, yMax, h - mb, mt)
  const path = (pts: { den: number; v: number | null }[]) => {
    let d = ''
    let pen = false
    for (const p of pts) {
      if (p.v == null) { pen = false; continue }
      d += `${pen ? 'L' : 'M'}${x(p.den).toFixed(1)},${y(p.v).toFixed(1)}`
      pen = true
    }
    return d
  }
  const plan = rows.map((r) => ({ den: r.den, v: r.cil }))
  const act = rows.filter((r) => r.den <= today).map((r) => ({ den: r.den, v: r.sk }))
  const pred = rows.filter((r) => r.den >= today && r.sk != null).map((r) => ({ den: r.den, v: r.sk }))
  const yt = ticks(0, yMax, 5)
  const xt = [1, 5, 10, 15, 20, 25, 30].filter((d) => d <= maxDen)
  if (!xt.includes(maxDen) && maxDen - xt[xt.length - 1] > 2) xt.push(maxDen)
  const cur = hover == null ? null : rows.find((r) => r.den === hover) ?? null
  return (
    <Frame innerRef={ref} tip={tip} width={w}
      legend={(
        <>
          <Legend items={[{ text: 'Plán', color: 'var(--faint)' }, { text: 'Skutečnost', color: 'var(--viz-1)' }, ...(pred.length > 1 ? [{ text: 'Predikce modelu po datu dat', color: 'var(--viz-1)', dashed: true }] : [])]} />
        </>
      )}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${M.name} po dnech, plán a skutečnost, ${market === 'TOTAL' ? 'celkem' : market}`} className="block h-auto w-full overflow-visible">
        {yt.map((t) => <line key={t} x1={ml} x2={w - mr} y1={y(t)} y2={y(t)} className="stroke-line" />)}
        {yt.map((t) => <text key={`y${t}`} x={ml - 6} y={y(t)} dy="0.35em" textAnchor="end" fontSize={12} className="fill-muted">{M.tick(t)}</text>)}
        {xt.map((d) => <text key={`x${d}`} x={x(d)} y={h - 8} textAnchor="middle" fontSize={12} className="fill-muted">{d}.</text>)}
        {today >= 1 && today <= maxDen && <line x1={x(today)} x2={x(today)} y1={mt} y2={h - mb} className="stroke-faint" strokeDasharray="2 3" />}
        <path d={path(plan)} fill="none" stroke="var(--faint)" strokeWidth={2} />
        {pred.length > 1 && <path d={path(pred)} fill="none" stroke="var(--viz-1)" strokeWidth={2} strokeDasharray="5 4" />}
        <path d={path(act)} fill="none" stroke="var(--viz-1)" strokeWidth={2.5} />
        {cur && (
          <>
            <line x1={x(cur.den)} x2={x(cur.den)} y1={mt} y2={h - mb} className="stroke-line-strong" />
            {cur.cil != null && <circle cx={x(cur.den)} cy={y(cur.cil)} r={4} fill="var(--faint)" />}
            {cur.sk != null && <circle cx={x(cur.den)} cy={y(cur.sk)} r={4} fill="var(--viz-1)" />}
          </>
        )}
        <rect x={ml} y={mt} width={w - ml - mr} height={h - mt - mb} fill="transparent"
          onPointerMove={(ev) => {
            const p = POINTER(ref.current, ev)
            const d = Math.max(1, Math.min(maxDen, Math.round(1 + ((p.x - ml) / (w - mr - ml)) * (Math.max(2, maxDen) - 1))))
            const r = rows.find((q) => q.den === d)
            if (!r) return
            setHover(d)
            const lines = [`Plán: ${M.format(r.cil)}`, `${d > today ? 'Predikce' : 'Skutečnost'}: ${M.format(r.sk)}`]
            if (r.cil && r.cil > 0 && r.sk != null) lines.push(`Plnění: ${fP((r.sk / r.cil) * 100, 0)}`)
            setTip({ ...p, title: `${d}. dne`, lines })
          }}
          onPointerLeave={() => { setHover(null); setTip(null) }} />
      </svg>
    </Frame>
  )
}
