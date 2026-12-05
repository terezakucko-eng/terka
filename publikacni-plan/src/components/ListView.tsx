import { ExternalLink, Store } from 'lucide-react'
import { hue } from '../lib/colors'
import { formatRange, iso, monthOf, monthTitle, type ISODate } from '../lib/dates'
import { costTotals, type Finance, formatMoney, formatPercent, kpis } from '../lib/finance'
import { domainSummary, storeSummary } from '../lib/format'
import { type Akce, isWebLink, type Links, LINK_LABELS, type Publikace, statusOf } from '../lib/model'
import { EditPencil } from './ItemDetail'
import { cx, StatusPill, Tag } from './ui'

export type Row =
  | { kind: 'akce'; item: Akce }
  | { kind: 'publikace'; item: Publikace }

interface Props {
  year: number
  today: ISODate
  rows: Row[]
  akceById: Map<string, Akce>
  allDomains: string[]
  allStores: string[]
  /** Costs and results by plan item; left out for people without finance access. */
  finance?: Map<string, Finance>
  /** Plan items waiting for their evaluation. */
  pending?: Set<string>
  onOpen: (kind: Row['kind'], id: string) => void
  /** The pencil at the end of a row: straight to the form. */
  onEdit?: (kind: Row['kind'], id: string) => void
}

/** 'Náklady 200 000 Kč (Brand 120 000 Kč, Performance 80 000 Kč; z toho vedlejší 15 000 Kč) · Tržby 1 250 000 Kč · PNO 16,0 %' */
export function financeLine(f: Finance | undefined): string {
  if (!f) return ''
  const t = costTotals(f.costs)
  const labels = t.Brand && t.Performance ? `Brand ${formatMoney(t.Brand)}, Performance ${formatMoney(t.Performance)}` : t.Brand ? 'Brand' : t.Performance ? 'Performance' : ''
  const split = labels ? ` (${labels}${t.indirect ? `; z toho vedlejší ${formatMoney(t.indirect)}` : ''})` : ''
  const pno = kpis(f).pno
  return [
    t.total ? `Náklady ${formatMoney(t.total)}${split}` : '',
    f.results.revenue !== null ? `Tržby ${formatMoney(f.results.revenue)}` : '',
    pno !== null ? `PNO ${formatPercent(pno)}` : '',
  ].filter(Boolean).join(' · ')
}

/** Items grouped by the month they start in (items from last year that run into this one go to January). */
export function groupByMonth(rows: Row[], year: number): [number, Row[]][] {
  const start = iso(year, 0, 1)
  const end = iso(year, 11, 31)
  const months = new Map<number, Row[]>()
  for (const r of rows) {
    if (r.item.dateTo < start || r.item.dateFrom > end) continue
    const m = r.item.dateFrom < start ? 0 : monthOf(r.item.dateFrom)
    months.set(m, [...(months.get(m) ?? []), r])
  }
  return [...months].sort((a, b) => a[0] - b[0]).map(([m, rs]) => [
    m,
    rs.sort((a, b) => a.item.dateFrom.localeCompare(b.item.dateFrom) || (a.kind === b.kind ? 0 : a.kind === 'akce' ? -1 : 1) || a.item.name.localeCompare(b.item.name, 'cs')),
  ])
}

function LinkIcons({ links }: { links: Links }) {
  const set = (Object.keys(LINK_LABELS) as (keyof Links)[]).filter((k) => isWebLink(links[k]))
  if (set.length === 0) return null
  return (
    <span className="flex flex-wrap gap-1">
      {set.map((k) => (
        <a key={k} href={links[k].trim()} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 rounded-md bg-raised px-1.5 py-0.5 text-[11px] font-medium text-muted hover:text-ink">
          {LINK_LABELS[k].split(' ')[0]}
          <ExternalLink className="size-3" />
        </a>
      ))}
    </span>
  )
}

export function ListView({ year, today, rows, akceById, allDomains, allStores, finance, pending, onOpen, onEdit }: Props) {
  const months = groupByMonth(rows, year)
  if (months.length === 0) {
    return <p className="rounded-2xl bg-surface px-4 py-14 text-center text-sm text-muted ring-1 ring-line">Pro rok {year} tu nic není. Zkus jiný rok nebo zruš filtry.</p>
  }
  return (
    <div className="space-y-6">
      {months.map(([m, rs]) => (
        <section key={m} className="rounded-2xl bg-surface ring-1 ring-line">
          <h3 className="sticky top-[env(safe-area-inset-top,0px)] z-10 flex items-baseline gap-2 rounded-t-2xl border-b border-line bg-surface/95 px-5 py-3 backdrop-blur">
            <span className="font-display text-lg font-semibold text-ink">{monthTitle(year, m)}</span>
            <span className="text-xs text-faint tabular-nums">{rs.length}</span>
          </h3>
          <ul className="divide-y divide-line/70">
            {rs.map((r) => {
              const isAkce = r.kind === 'akce'
              const parent = r.kind === 'publikace' && r.item.akceId ? akceById.get(r.item.akceId) : undefined
              const done = statusOf(r.item, today) === 'ukoncena'
              const money = isAkce ? financeLine(finance?.get(r.item.id)) : ''
              const evaluated = isAkce && finance?.get(r.item.id)?.evaluated
              const skipped = isAkce && finance?.get(r.item.id)?.skipped
              return (
                <li key={`${r.kind}-${r.item.id}`}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onOpen(r.kind, r.item.id)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen(r.kind, r.item.id))}
                    className="grid w-full cursor-pointer gap-x-5 gap-y-1.5 px-5 py-3 text-left transition hover:bg-raised/60 md:grid-cols-[150px_minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_110px] md:items-start"
                    style={isAkce ? { boxShadow: `inset 3px 0 0 ${hue(r.item.type)}` } : undefined}
                  >
                    <span className="text-[13px] font-semibold whitespace-nowrap text-muted tabular-nums">{formatRange(r.item.dateFrom, r.item.dateTo)}</span>
                    <span className="min-w-0">
                      <span className={cx('block text-[14px] leading-snug', isAkce ? 'font-bold' : 'font-medium', done ? 'text-muted' : 'text-ink')}>{r.item.name}</span>
                      {isAkce && (r.item.benefit || r.item.info) && <span className="mt-0.5 block text-xs text-muted">{[r.item.benefit, r.item.info].filter(Boolean).join(' · ')}</span>}
                      {money && <span className="mt-0.5 block text-xs font-medium text-ink tabular-nums">{money}</span>}
                      {parent && <span className="mt-0.5 block text-xs font-medium text-accent">↳ {parent.name}</span>}
                    </span>
                    <span className="flex flex-wrap gap-x-3 gap-y-1">
                      {isAkce ? <Tag hue={hue(r.item.type)}>{r.item.type}</Tag> : r.item.channels.map((c) => <Tag key={c} hue={hue(c)}>{c}</Tag>)}
                    </span>
                    <span className="min-w-0 space-y-1.5 text-xs text-muted">
                      <span className="block">{domainSummary(r.item.domains, allDomains)}</span>
                      {r.item.stores.length > 0 && (
                        <span className="flex items-start gap-1"><Store className="mt-px size-3.5 shrink-0" aria-hidden />{storeSummary(r.item.stores, allStores)}</span>
                      )}
                      <LinkIcons links={r.item.links} />
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5 md:flex-col md:items-end">
                      <StatusPill status={statusOf(r.item, today)} />
                      {isAkce && pending?.has(r.item.id) && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-accent">K vyhodnocení</span>}
                      {evaluated && <span className="rounded-full bg-ok/15 px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-ok">Vyhodnoceno</span>}
                      {skipped && <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap text-muted">Bez vyhodnocení</span>}
                      {onEdit && <EditPencil name={r.item.name} onClick={() => onEdit(r.kind, r.item.id)} className="-my-1 rounded-lg p-1.5 text-muted hover:bg-surface hover:text-accent max-md:ml-auto" />}
                    </span>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
