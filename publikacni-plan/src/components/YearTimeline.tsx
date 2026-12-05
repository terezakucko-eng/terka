import { useEffect, useRef, useState, type ReactNode } from 'react'
import { barLabel, type CalendarOverlay, type LayerBar, NO_OVERLAY } from '../lib/calendarLayers'
import { tint } from '../lib/colors'
import { addDays, daysInMonth, diffDays, formatDate, iso, MONTHS, type ISODate } from '../lib/dates'
import { DEFAULT_LAYERS, LAYER_TEXT, type Layers } from '../lib/layers'
import { layoutLanes } from '../lib/layout'
import { type Akce } from '../lib/model'
import { barClass, barStyle, BarText, barTitle, dayTitle, LayerDetail, type LayerDetailData, LayerLegend } from './Layers'
import { cx } from './ui'

export interface TimelineItem {
  id: string
  kind: 'akce' | 'publikace'
  name: string
  dateFrom: ISODate
  dateTo: ISODate
  hue: string
  faded: boolean
  groups: string[]
  title: string
}

interface Props {
  year: number
  today: ISODate
  items: TimelineItem[]
  groupOrder: string[]
  /** Optional dot shown before a group label (brand or channel color). */
  groupHue?: (group: string) => string | undefined
  significant: Akce[]
  /** Many short items (publications): lanes ignore label width, so a row shows the rhythm and labels fit inside the bar. */
  compact?: boolean
  emptyText?: string
  onOpen: (kind: TimelineItem['kind'], id: string) => void
  /** Which layers are on; left out, the timeline shows the plan and its significant days as it always did. */
  layers?: Layers
  /** Read-only layers: public holidays, the marketing plan, the competition. */
  overlay?: CalendarOverlay
  onOpenMarketing?: () => void
}

const LANE = 28
const COMPACT_LANE = 18
const LABEL_COLUMN = 192
/** Read-only layers: height of a lane of bars, of a country's lane of holidays, and how many lanes show before "+N". */
const LAYER_LANE = 22
const HOLIDAY_LANE = 12
const MAX_LAYER_LANES = { marketing: 5, konkurence: 3 }

/** Width of the drawing area in pixels, so label sizes can be converted into days. */
function useAreaWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(900)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(400, e.contentRect.width - LABEL_COLUMN)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

/** Day offsets where February … December begin. */
function monthEdges(year: number): number[] {
  const edges: number[] = []
  for (let m = 0, acc = 0; m < 11; m++) edges.push((acc += daysInMonth(year, m)))
  return edges
}

export function YearTimeline({ year, today, items, groupOrder, groupHue, significant, compact = false, emptyText = 'V tomto roce tu nic není. Zkus jiný rok nebo zruš filtry.', onOpen, layers = DEFAULT_LAYERS, overlay = NO_OVERLAY, onOpenMarketing = () => {} }: Props) {
  const [ref, areaWidth] = useAreaWidth()
  const [detail, setDetail] = useState<LayerDetailData | null>(null)
  const [unfolded, setUnfolded] = useState<LayerBar['kind'][]>([])
  const start = iso(year, 0, 1)
  const total = diffDays(start, iso(year, 11, 31)) + 1
  const dayPx = areaWidth / total
  /** Days a label needs, so short items are packed without their labels colliding; near December it gets what is left. */
  const labelDays = (name: string, from = 0) => Math.min(Math.ceil((name.length * 6.6 + 20) / dayPx), total - from)
  const pct = (days: number) => `${(days / total) * 100}%`
  const lane = compact ? COMPACT_LANE : LANE
  const width = compact ? (_: TimelineItem, s: number, e: number) => Math.max(e - s + 1, 2) : (i: TimelineItem, s: number, e: number) => Math.max(e - s + 1, labelDays(i.name, s))
  const groups = groupOrder
    .map((g) => ({ name: g, layout: layoutLanes(items.filter((i) => i.groups.includes(g)), start, total, width) }))
    .filter((g) => g.layout.placed.length > 0)
  const days = layoutLanes(significant, start, total, (a, s, e) => Math.max(e - s + 1, labelDays(a.name, s)))
  const todayOffset = diffDays(start, today)
  const showToday = todayOffset >= 0 && todayOffset < total
  const edges = monthEdges(year)
  const row = { edges, total, todayOffset: showToday ? todayOffset : null }

  const holidays = overlay.holidays?.(year) ?? null
  /** A row of a read-only layer: bars with their labels, folded to a few lanes until asked for the rest. */
  const layerRow = (kind: LayerBar['kind'], bars: LayerBar[]) => {
    const slots = bars.map((bar) => {
      const from = Math.max(0, diffDays(start, bar.dateFrom))
      const to = Math.min(total - 1, diffDays(start, bar.dateTo))
      // Smaller type than the plan's bars, so a label needs fewer days.
      const need = Math.ceil((barLabel(bar).length * 5.7 + 16) / dayPx)
      // The label goes into a bar that is long enough, otherwise after it; late in the year, with more room there, before it.
      const place = need <= to - from + 1 ? 'inside' : to + need < total || total - 1 - to >= from ? 'after' : 'before'
      const lead = place === 'before' ? Math.min(need, from) : 0
      return { bar, need, place, lead, dateFrom: lead > 0 ? addDays(start, from - lead) : bar.dateFrom, dateTo: bar.dateTo }
    })
    const layout = layoutLanes(slots, start, total, (slot, s, e) => (slot.place === 'after' ? Math.min(e - s + 1 + slot.need, total - s) : e - s + 1))
    const open = unfolded.includes(kind)
    const lanes = open ? layout.lanes : Math.min(layout.lanes, MAX_LAYER_LANES[kind])
    const hidden = layout.placed.filter((p) => p.lane >= lanes).length
    const fold = (hidden > 0 || (open && layout.lanes > MAX_LAYER_LANES[kind])) && (
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setUnfolded((u) => (open ? u.filter((k) => k !== kind) : [...u, kind]))}
        className="mt-0.5 block text-[11px] font-semibold text-muted hover:text-ink hover:underline"
      >
        {open ? 'Sbalit' : `+${hidden} dalších`}
      </button>
    )
    return (
      <Row key={kind} label={LAYER_TEXT[kind].label} aside={fold} height={Math.max(1, lanes) * LAYER_LANE + 10} {...row} tone="bg-raised/40">
        {layout.placed.length === 0 && <span className="absolute top-2 left-3 text-[11px] text-faint">V tomto roce tu nic není.</span>}
        {layout.placed.filter((p) => p.lane < lanes).map(({ item: { bar: b, place, lead }, start: laidFrom, end: e, lane: l, cutStart, cutEnd }) => {
          const s = laidFrom + lead
          return (
            <button
              key={`${b.kind}-${b.id}`}
              type="button"
              onClick={() => setDetail({ kind: 'bar', bar: b })}
              className={cx('absolute z-10 overflow-visible text-left text-[10.5px] whitespace-nowrap hover:z-20', barClass(b, cutStart, cutEnd))}
              style={{ ...barStyle(b), left: pct(s), width: pct(e - s + 1), minWidth: 4, top: 5 + l * LAYER_LANE, height: LAYER_LANE - 5 }}
              title={barTitle(b)}
            >
              {/* The label belongs to the button, so a bar a few pixels wide is still easy to hit. */}
              <span className={cx('absolute inset-y-0 flex items-center', place === 'before' ? 'right-full pr-1.5' : place === 'after' ? 'left-full pl-1.5' : 'inset-x-1.5')}>
                <span className="min-w-0 truncate" style={{ maxWidth: place === 'before' ? s * dayPx - 8 : place === 'after' ? (total - e - 1) * dayPx - 8 : undefined }}><BarText bar={b} onHatch={place === 'inside'} /></span>
              </span>
            </button>
          )
        })}
      </Row>
    )
  }

  const nothingOn = !layers.plan && !layers.dny && !holidays && !overlay.marketing && !overlay.rivals

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-2xl bg-surface ring-1 ring-line">
        <div ref={ref} className="min-w-[1000px]">
          <div className="flex border-b border-line">
            <div className="shrink-0" style={{ width: LABEL_COLUMN }} />
            <div className="relative flex flex-1">
              {MONTHS.map((m, i) => (
                <div key={m} className={cx('border-l border-line/70 px-2 py-2.5 text-[11px] font-bold tracking-[0.08em] uppercase', i === Number(today.slice(5, 7)) - 1 && showToday ? 'text-accent' : 'text-muted')} style={{ width: pct(daysInMonth(year, i)) }}>
                  {m}
                </div>
              ))}
            </div>
          </div>

          {layers.dny && (
            <Row label="Významné dny" height={Math.max(1, days.lanes) * 22 + 10} {...row} tone="bg-raised/40">
              {days.placed.map(({ item: a, start: s, end: e, lane: l }) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onOpen('akce', a.id)}
                  className="group absolute z-10 text-left"
                  style={{ left: pct(s), top: 5 + l * 22, height: 20, width: pct(Math.max(e - s + 1, labelDays(a.name, s))) }}
                  title={`${a.name}${a.info ? ` – ${a.info}` : ''}`}
                >
                  <span className="absolute top-0 left-0 max-w-full truncate text-[11px] leading-[14px] font-semibold text-info group-hover:underline">{a.name}</span>
                  <span className="absolute bottom-0 left-0 h-1 rounded-full bg-info/70" style={{ width: `${((e - s + 1) / Math.max(e - s + 1, labelDays(a.name, s))) * 100}%`, minWidth: 4 }} />
                </button>
              ))}
            </Row>
          )}

          {holidays && (
            <Row
              label="Státní svátky"
              aside={
                <>
                  <button
                    type="button"
                    onClick={() => setDetail({ kind: 'svatky', title: `Státní svátky ${year}`, holidays, dated: true })}
                    className="mt-0.5 block text-[11px] font-semibold text-muted hover:text-ink hover:underline"
                  >
                    Seznam svátků
                  </button>
                  {/* One lane per country; its code sits at the lane's left end. */}
                  {overlay.holidayCountries.map((c, i) => (
                    <span key={c} className="absolute right-2 text-[9px] font-bold tracking-wide text-faint" style={{ top: 5 + i * HOLIDAY_LANE, lineHeight: `${HOLIDAY_LANE}px` }} aria-hidden>{c}</span>
                  ))}
                </>
              }
              height={Math.max(1, overlay.holidayCountries.length) * HOLIDAY_LANE + 10}
              {...row}
              tone="bg-raised/40"
            >
              {overlay.holidayCountries.length === 0 && <span className="absolute top-1 left-3 text-[11px] text-faint">Pro vybrané země tu svátky nejsou.</span>}
              {overlay.holidayCountries.map((c, i) => (
                <div key={c} className="absolute inset-x-0 border-b border-line/50" style={{ top: 5 + i * HOLIDAY_LANE, height: HOLIDAY_LANE }}>
                  {holidays.filter((h) => h.countries.includes(c)).map((h) => (
                    // The list behind "Seznam svátků" is the keyboard and touch way to the same days.
                    <span
                      key={`${h.date}-${h.name}`}
                      onClick={() => setDetail({ kind: 'svatky', title: dayTitle(h.date), holidays: holidays.filter((x) => x.date === h.date), dated: false })}
                      className="group/tick absolute inset-y-0 z-10 cursor-pointer hover:z-20"
                      style={{ left: pct(diffDays(start, h.date)), width: `max(${pct(1)}, 3px)` }}
                      title={`${formatDate(h.date)} · ${c} · ${h.name}`}
                    >
                      <span className="absolute inset-x-0 top-[2px] bottom-[2px] rounded-[1px] bg-muted/75 group-hover/tick:bg-ink" />
                    </span>
                  ))}
                </div>
              ))}
            </Row>
          )}

          {overlay.marketing && layerRow('marketing', overlay.marketing)}
          {overlay.rivals && layerRow('konkurence', overlay.rivals)}

          {layers.plan && groups.length === 0 && <p className="px-4 py-12 text-center text-sm text-muted">{emptyText}</p>}
          {nothingOn && <p className="px-4 py-12 text-center text-sm text-muted">Všechny vrstvy jsou vypnuté. Zapni je tlačítkem Vrstvy.</p>}

          {layers.plan && groups.map(({ name, layout }) => (
            <Row key={name} label={name} labelHue={groupHue?.(name)} height={layout.lanes * lane + 10} {...row}>
              {layout.placed.map(({ item, start: s, end: e, lane: l, cutStart, cutEnd }) => {
                return (
                  <button
                    key={`${item.kind}-${item.id}`}
                    type="button"
                    onClick={() => onOpen(item.kind, item.id)}
                    className={cx(
                      'absolute z-10 text-left font-semibold whitespace-nowrap text-ink hover:z-20 hover:brightness-[0.97]',
                      compact ? 'overflow-hidden text-[11px]' : 'overflow-visible text-xs',
                      cutStart ? 'rounded-l-none' : 'rounded-l-md',
                      cutEnd ? 'rounded-r-none' : 'rounded-r-md',
                      item.faded && 'opacity-55',
                    )}
                    style={{ left: pct(s), width: pct(Math.max(e - s + 1, compact ? 2 : 1)), top: 5 + l * lane, height: lane - 4, background: tint(item.hue, 22), boxShadow: `inset 3px 0 0 ${item.hue}` }}
                    title={item.title}
                  >
                    <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center">
                      <span className="truncate" style={{ maxWidth: compact ? undefined : (total - s) * dayPx - 12 }}>{item.name}</span>
                    </span>
                  </button>
                )
              })}
            </Row>
          ))}
        </div>
      </div>
      <LayerLegend layers={layers} />
      {detail && <LayerDetail detail={detail} onClose={() => setDetail(null)} onOpenMarketing={onOpenMarketing} />}
    </div>
  )
}

function Row({ label, labelHue, aside, height, edges, total, todayOffset, tone, children }: { label: string; labelHue?: string; aside?: ReactNode; height: number; edges: number[]; total: number; todayOffset: number | null; tone?: string; children: ReactNode }) {
  return (
    <div className={cx('flex border-b border-line/70 last:border-b-0', tone)}>
      <div style={{ width: LABEL_COLUMN }} className="sticky left-0 z-20 flex shrink-0 items-start gap-2 border-r border-line bg-surface px-4 py-2.5 text-[13px] font-semibold text-ink">
        {labelHue && <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: labelHue }} aria-hidden />}
        <span className="min-w-0 break-words">{label}{aside}</span>
      </div>
      <div className="relative flex-1 overflow-hidden" style={{ height }}>
        {edges.map((days) => <div key={days} className="absolute inset-y-0 border-l border-line/60" style={{ left: `${(days / total) * 100}%` }} />)}
        {todayOffset !== null && <div className="absolute inset-y-0 z-0 w-0.5 bg-accent/70" style={{ left: `${((todayOffset + 0.5) / total) * 100}%` }} />}
        {children}
      </div>
    </div>
  )
}
