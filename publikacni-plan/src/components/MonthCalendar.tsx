import { Check, Store } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { type CalendarOverlay, type LayerBar, NO_OVERLAY } from '../lib/calendarLayers'
import { hue, NEUTRAL_HUE, tint } from '../lib/colors'
import { addDays, diffDays, formatRange, monthOf, monthWeeks, WEEKDAYS, yearOf, type ISODate } from '../lib/dates'
import { domainSummary, storeSummary } from '../lib/format'
import { DEFAULT_LAYERS, type Layers, LAYERS } from '../lib/layers'
import { layoutLanes, type Placed } from '../lib/layout'
import { type Akce, brandsOf, type Publikace, SIGNIFICANT_DAY, STATUS, statusOf } from '../lib/model'
import { holidayShortLabel, holidayWhere, type PublicHoliday } from '../lib/publicHolidays'
import { type ColorBy } from '../lib/urlState'
import { barClass, barStyle, BarText, barTitle, dayTitle, HOLIDAY_TAG, LayerDetail, type LayerDetailData, LayerLegend } from './Layers'
import { EditPencil } from './ItemDetail'
import { cx } from './ui'

interface Props {
  year: number
  month0: number
  today: ISODate
  publikace: Publikace[]
  akce: Akce[]
  allDomains: string[]
  allStores: string[]
  colorBy: ColorBy
  onOpenPublikace: (id: string) => void
  onOpenAkce: (id: string) => void
  /** The pencil on a campaign or publication: straight to the form, past the overview a click opens. */
  onEdit?: (kind: 'akce' | 'publikace', id: string) => void
  onNew: (date: ISODate) => void
  onMove: (p: Publikace, dateFrom: ISODate, dateTo: ISODate) => void
  onLegend?: (key: string) => void
  activeLegend?: string[]
  /** Which layers are on; left out, the calendar shows the plan and its significant days as it always did. */
  layers?: Layers
  /** Read-only layers: public holidays, the marketing plan, the competition. */
  overlay?: CalendarOverlay
  onOpenMarketing?: () => void
}

/** The pencil at the end of a chip: shows on hover or keyboard focus; on touch screens the overview a tap opens has it. */
const CHIP_PENCIL =
  'absolute inset-y-0 right-0 flex w-6 items-center justify-center rounded-md bg-surface text-muted opacity-0 shadow-sm ring-1 ring-line transition-opacity group-hover/chip:opacity-100 hover:text-accent focus-visible:opacity-100 pointer-coarse:hidden [&>svg]:size-3.5'

/** Lanes a week shows for the marketing plan and for the competition before the rest folds into "+N". */
const MAX_MARKETING = 3
const MAX_RIVALS = 2

/** The key a publication is colored by: its first channel, its brand, or its plan item. */
export function colorKey(p: Publikace, colorBy: ColorBy, akceById: Map<string, Akce>): string {
  if (colorBy === 'akce') return (p.akceId && akceById.get(p.akceId)?.name) || ''
  if (colorBy === 'znacka') return brandsOf(p.domains)[0] ?? ''
  return p.channels[0] ?? ''
}

export const pubHue = (p: Publikace, colorBy: ColorBy, akceById: Map<string, Akce>): string => {
  const key = colorKey(p, colorBy, akceById)
  return key ? hue(key) : NEUTRAL_HUE
}

/** Day number, significant-day labels, plan ribbons, publication lanes, read-only layers with their "+N" row, then free space to click into. */
function tracks(markers: number, bands: number, pubs: number, extra = 0, more = 0): string {
  return ['30px', ...Array(markers).fill('18px'), ...Array(bands).fill('22px'), ...Array(pubs).fill('24px'), ...Array(extra).fill('20px'), ...Array(more).fill('16px'), 'minmax(24px, 1fr)'].join(' ')
}

export function MonthCalendar({ year, month0, today, publikace: allPublikace, akce, allDomains, allStores, colorBy, onOpenPublikace, onOpenAkce, onEdit, onNew, onMove, onLegend, activeLegend = [], layers = DEFAULT_LAYERS, overlay = NO_OVERLAY, onOpenMarketing = () => {} }: Props) {
  const weeks = monthWeeks(year, month0)
  const akceById = new Map(akce.map((a) => [a.id, a]))
  const publikace = layers.plan ? allPublikace : []
  const dayMarkers = layers.dny ? akce.filter((a) => a.type === SIGNIFICANT_DAY && a.dateFrom === a.dateTo) : []
  // Significant days longer than a day are ribbons too, but they belong to their own layer.
  const bands = akce.filter((a) => (a.type === SIGNIFICANT_DAY ? layers.dny && a.dateFrom !== a.dateTo : layers.plan))
  const drag = useRef<{ id: string; grabbed: ISODate } | null>(null)
  const [dragging, setDragging] = useState(false)
  const [over, setOver] = useState<ISODate | null>(null)
  const [detail, setDetail] = useState<LayerDetailData | null>(null)
  const [openWeek, setOpenWeek] = useState<ISODate | null>(null)

  const monthStart = weeks[0][0]
  const monthEnd = weeks.at(-1)![6]
  const legend = [...new Set(publikace.filter((p) => p.dateFrom <= monthEnd && p.dateTo >= monthStart).map((p) => colorKey(p, colorBy, akceById)))]
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, 'cs'))

  // The grid may reach into the neighbouring year (the first days of January under December).
  const holidays = new Map<ISODate, PublicHoliday[]>()
  if (overlay.holidays) {
    for (const y of new Set([yearOf(monthStart), yearOf(monthEnd)])) {
      for (const h of overlay.holidays(y)) holidays.set(h.date, [...(holidays.get(h.date) ?? []), h])
    }
  }
  const marketing = overlay.marketing ?? []
  const rivals = overlay.rivals ?? []

  const startDrag = (e: DragEvent, p: Publikace, weekStart: ISODate, start: number, end: number) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const col = start + Math.min(end - start, Math.floor(((e.clientX - rect.left) / rect.width) * (end - start + 1)))
    drag.current = { id: p.id, grabbed: addDays(weekStart, col) }
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', p.id)
    setTimeout(() => setDragging(true))
  }

  const endDrag = () => {
    drag.current = null
    setDragging(false)
    setOver(null)
  }

  const drop = (day: ISODate) => {
    const d = drag.current
    endDrag()
    const p = d && publikace.find((x) => x.id === d.id)
    if (!d || !p) return
    const delta = diffDays(d.grabbed, day)
    if (delta !== 0) onMove(p, addDays(p.dateFrom, delta), addDays(p.dateTo, delta))
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-2xl bg-surface ring-1 ring-line">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-7 border-b border-line">
            {WEEKDAYS.map((d, i) => (
              <div key={d} className={cx('px-3 py-2.5 text-[11px] font-bold tracking-[0.08em] uppercase', i >= 5 ? 'text-faint' : 'text-muted')}>{d}</div>
            ))}
          </div>
          {weeks.map((week) => {
            const weekStart = week[0]
            const bandLayout = layoutLanes(bands, weekStart, 7)
            const pubLayout = layoutLanes(publikace, weekStart, 7)
            const markersByDay = new Map(week.map((d) => [d, dayMarkers.filter((m) => m.dateFrom === d)]))
            const markerRows = Math.max(0, ...[...markersByDay.values()].map((m) => m.length))
            const headRows = 1 + markerRows
            // Read-only layers sit under the plan, so switching one on moves nothing that was there.
            const marketingLayout = layoutLanes(marketing, weekStart, 7)
            const rivalLayout = layoutLanes(rivals, weekStart, 7)
            const expanded = openWeek === weekStart
            const marketingLanes = expanded ? marketingLayout.lanes : Math.min(marketingLayout.lanes, MAX_MARKETING)
            const rivalLanes = expanded ? rivalLayout.lanes : Math.min(rivalLayout.lanes, MAX_RIVALS)
            const extraStart = headRows + bandLayout.lanes + pubLayout.lanes
            const shownExtra: (Placed<LayerBar> & { row: number })[] = [
              ...marketingLayout.placed.filter((p) => p.lane < marketingLanes).map((p) => ({ ...p, row: extraStart + 1 + p.lane })),
              ...rivalLayout.placed.filter((p) => p.lane < rivalLanes).map((p) => ({ ...p, row: extraStart + marketingLanes + 1 + p.lane })),
            ]
            const hiddenExtra = [...marketingLayout.placed.filter((p) => p.lane >= marketingLanes), ...rivalLayout.placed.filter((p) => p.lane >= rivalLanes)]
            const folds = expanded && (marketingLayout.lanes > MAX_MARKETING || rivalLayout.lanes > MAX_RIVALS)
            const moreRow = hiddenExtra.length > 0 || folds ? 1 : 0
            const rows = extraStart + marketingLanes + rivalLanes + moreRow + 1
            return (
              <div
                key={weekStart}
                className="relative grid grid-cols-7 border-b border-line last:border-b-0"
                style={{ gridTemplateRows: tracks(markerRows, bandLayout.lanes, pubLayout.lanes, marketingLanes + rivalLanes, moreRow), minHeight: 112 }}
                data-week={weekStart}
              >
                {week.map((day, i) => {
                  const inMonth = monthOf(day) === month0
                  return (
                    <div
                      key={day}
                      data-day={day}
                      onClick={() => onNew(day)}
                      onDragOver={(e) => {
                        if (!drag.current) return
                        e.preventDefault()
                        setOver(day)
                      }}
                      onDragLeave={() => setOver((o) => (o === day ? null : o))}
                      onDrop={(e) => {
                        e.preventDefault()
                        drop(day)
                      }}
                      className={cx(
                        'group/day cursor-pointer border-r border-line/70 transition-colors last:border-r-0',
                        !inMonth && 'bg-raised/60',
                        inMonth && i >= 5 && 'bg-raised/30',
                        over === day ? 'bg-accent-soft' : 'hover:bg-accent-soft/40',
                      )}
                      style={{ gridColumn: i + 1, gridRow: `1 / span ${rows}` }}
                      title="Klikni pro novou publikaci"
                    />
                  )
                })}
                {week.map((day, i) => {
                  const free = holidays.get(day) ?? []
                  return (
                    <div key={`n-${day}`} className="pointer-events-none flex items-center justify-between px-2" style={{ gridColumn: i + 1, gridRow: 1 }}>
                      <span
                        className={cx(
                          'flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13px] font-semibold tabular-nums',
                          day === today ? 'bg-accent text-accent-ink' : monthOf(day) === month0 ? 'text-ink' : 'text-faint',
                        )}
                      >
                        {Number(day.slice(8))}
                      </span>
                      {free.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setDetail({ kind: 'svatky', title: dayTitle(day), holidays: free, dated: false })}
                          className={cx(HOLIDAY_TAG, 'ml-1.5 flex min-w-0 items-center gap-1 px-1.5 text-[10px] leading-[18px] hover:text-ink', dragging ? 'pointer-events-none' : 'pointer-events-auto')}
                          title={free.map((h) => `${holidayWhere(h)} · Státní svátek: ${h.name}`).join('\n')}
                          aria-label={free.map((h) => `Státní svátek: ${h.name}, ${holidayWhere(h)}`).join('; ')}
                        >
                          <span className="truncate">{holidayShortLabel(free[0])}</span>
                          {free.length > 1 && <span className="shrink-0 font-bold">+{free.length - 1}</span>}
                        </button>
                      )}
                    </div>
                  )
                })}
                {week.flatMap((day, i) =>
                  (markersByDay.get(day) ?? []).map((m, j) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        onOpenAkce(m.id)
                      }}
                      className={cx('z-10 mx-2 truncate text-left text-[11px] leading-[18px] font-semibold text-info hover:underline', dragging && 'pointer-events-none')}
                      style={{ gridColumn: i + 1, gridRow: 2 + j }}
                      title={`${m.name}${m.info ? ` – ${m.info}` : ''}`}
                    >
                      ✦ {m.name}
                    </button>
                  )),
                )}
                {bandLayout.placed.map(({ item: a, start, end, lane, cutStart, cutEnd }) => {
                  const h = hue(a.type)
                  return (
                    <div
                      key={`${a.id}-${weekStart}`}
                      className={cx('group/chip relative z-10 my-[2px] flex min-w-0', cutStart ? 'ml-0' : 'ml-1.5', cutEnd ? 'mr-0' : 'mr-1.5', dragging && 'pointer-events-none')}
                      style={{ gridColumn: `${start + 1} / ${end + 2}`, gridRow: headRows + 1 + lane }}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenAkce(a.id)
                        }}
                        className={cx(
                          'min-w-0 flex-1 truncate px-2 text-left text-[11px] leading-4 font-bold text-ink hover:brightness-[0.97]',
                          cutStart ? 'rounded-l-none' : 'rounded-l-md',
                          cutEnd ? 'rounded-r-none' : 'rounded-r-md',
                          statusOf(a, today) === 'ukoncena' && 'opacity-60',
                        )}
                        style={{ background: tint(h, 20), boxShadow: cutStart ? undefined : `inset 3px 0 0 ${h}` }}
                        title={[`${a.type}: ${a.name}`, a.benefit, a.stores.length ? `Prodejny: ${storeSummary(a.stores, allStores)}` : '', 'Klikni pro přehled, tužkou rovnou upravíš'].filter(Boolean).join('\n')}
                      >
                        {a.name}
                      </button>
                      {onEdit && <EditPencil name={a.name} onClick={() => onEdit('akce', a.id)} className={CHIP_PENCIL} />}
                    </div>
                  )
                })}
                {pubLayout.placed.map(({ item: p, start, end, lane, cutStart, cutEnd }) => {
                  const h = pubHue(p, colorBy, akceById)
                  const status = statusOf(p, today)
                  const span = end > start || cutStart || cutEnd
                  const done = status === 'ukoncena'
                  return (
                    <div
                      key={`${p.id}-${weekStart}`}
                      className={cx('group/chip relative z-10 my-[1px] flex min-w-0', cutStart ? 'ml-0' : 'ml-1', cutEnd ? 'mr-0' : 'mr-1', dragging && 'pointer-events-none')}
                      style={{ gridColumn: `${start + 1} / ${end + 2}`, gridRow: headRows + bandLayout.lanes + 1 + lane }}
                    >
                      <button
                        type="button"
                        draggable
                        data-pub={p.id}
                        onDragStart={(e) => startDrag(e, p, weekStart, start, end)}
                        onDragEnd={endDrag}
                        onClick={(e) => {
                          e.stopPropagation()
                          onOpenPublikace(p.id)
                        }}
                        className={cx(
                          'flex min-w-0 flex-1 items-center gap-1.5 truncate px-1.5 text-left text-[12px] font-medium transition-colors',
                          cutStart ? 'rounded-l-none' : 'rounded-l-md',
                          cutEnd ? 'rounded-r-none' : 'rounded-r-md',
                          done ? 'text-muted' : 'text-ink',
                          !span && 'hover:bg-raised',
                        )}
                        style={span ? { background: tint(h, done ? 8 : 14) } : undefined}
                        title={[
                          p.name,
                          `${STATUS[status].label} · ${formatRange(p.dateFrom, p.dateTo)}`,
                          p.channels.join(', '),
                          domainSummary(p.domains, allDomains),
                          p.stores.length ? `Prodejny: ${storeSummary(p.stores, allStores)}` : '',
                          'Klikni pro přehled, tužkou rovnou upravíš',
                        ].filter(Boolean).join('\n')}
                      >
                        <Dot hue={h} status={status} />
                        <span className="truncate">{p.name}</span>
                        {p.stores.length > 0 && <Store className="size-3 shrink-0 text-faint" aria-label="pro prodejny" />}
                        {status === 'kespusteni' && <Check className="size-3 shrink-0 text-info" aria-label="připraveno" />}
                      </button>
                      {onEdit && <EditPencil name={p.name} onClick={() => onEdit('publikace', p.id)} className={CHIP_PENCIL} />}
                    </div>
                  )
                })}
                {shownExtra.map(({ item: b, start, end, row, cutStart, cutEnd }) => (
                  <button
                    key={`${b.kind}-${b.id}-${weekStart}`}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setDetail({ kind: 'bar', bar: b })
                    }}
                    className={cx(
                      'z-10 my-[2px] h-4 truncate px-1.5 text-left text-[10.5px] leading-[14px]',
                      barClass(b, cutStart, cutEnd),
                      cutStart ? 'ml-0' : 'ml-1.5',
                      cutEnd ? 'mr-0' : 'mr-1.5',
                      dragging && 'pointer-events-none',
                    )}
                    style={{ ...barStyle(b), gridColumn: `${start + 1} / ${end + 2}`, gridRow: row }}
                    title={barTitle(b)}
                  >
                    <BarText bar={b} onHatch />
                  </button>
                ))}
                {moreRow === 1 && week.map((day, i) => {
                  const n = hiddenExtra.filter((p) => p.start <= i && p.end >= i).length
                  if (n === 0 && !(folds && i === 0)) return null
                  return (
                    <button
                      key={`more-${day}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setOpenWeek(expanded ? null : weekStart)
                      }}
                      aria-expanded={expanded}
                      aria-label={n > 0 ? `Dalších ${n} z vrstev, rozbalit týden` : 'Sbalit vrstvy v týdnu'}
                      title={n > 0 ? 'Ukázat všechno v tomto týdnu' : undefined}
                      className={cx('z-10 mx-2 text-left text-[10.5px] leading-4 font-bold text-muted hover:text-ink hover:underline', dragging && 'pointer-events-none')}
                      style={{ gridColumn: i + 1, gridRow: rows - 1 }}
                    >
                      {n > 0 ? `+${n}` : 'Sbalit'}
                    </button>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>

      {legend.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-xs text-muted">
          {legend.map((k) => {
            const on = activeLegend.includes(k)
            return onLegend ? (
              <button key={k} type="button" onClick={() => onLegend(k)} aria-pressed={on} className={cx('inline-flex items-center gap-1.5 hover:text-ink', on && 'font-semibold text-ink')}>
                <span className="size-2 rounded-full" style={{ background: hue(k) }} aria-hidden />
                {k}
              </button>
            ) : (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: hue(k) }} aria-hidden />
                {k}
              </span>
            )
          })}
          <span className="ml-auto inline-flex items-center gap-3 text-faint">
            <span className="inline-flex items-center gap-1.5"><Dot hue={NEUTRAL_HUE} status="priprava" /> v přípravě</span>
            <span className="inline-flex items-center gap-1.5"><Dot hue={NEUTRAL_HUE} status="aktivni" /> připraveno / běží</span>
          </span>
        </div>
      )}
      <LayerLegend layers={layers} />
      {LAYERS.every((l) => !layers[l]) && <p className="px-1 text-xs text-muted">Všechny vrstvy jsou vypnuté. Zapni je tlačítkem Vrstvy.</p>}
      {detail && <LayerDetail detail={detail} onClose={() => setDetail(null)} onOpenMarketing={onOpenMarketing} />}
    </div>
  )
}

/** Filled when ready or running, a ring while still being prepared, faded once over. */
export function Dot({ hue: h, status }: { hue: string; status: keyof typeof STATUS }) {
  const hollow = status === 'priprava'
  return (
    <span
      className="size-2 shrink-0 rounded-full"
      style={hollow ? { boxShadow: `inset 0 0 0 1.5px ${h}` } : { background: h, opacity: status === 'ukoncena' ? 0.45 : 1 }}
      aria-hidden
    />
  )
}
