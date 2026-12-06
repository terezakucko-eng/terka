import { CircleCheck, ClipboardCopy, ExternalLink, FileClock, Pencil, Store } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { lengthText, linkParts, whenText } from '../lib/detail'
import { hue } from '../lib/colors'
import { formatRange, type ISODate } from '../lib/dates'
import { personLine, storeSummary } from '../lib/format'
import { brandLines, costLines, linkLines } from '../lib/itemDetail'
import { type ChannelTracking, type Costs, hasCosts, isSignificantDay, type Lists, type Publikace, statusOf } from '../lib/model'
import { awaitingDocuments, metricRows, requestText, trackingOf } from '../lib/tracking'
import { Button, Sheet, StatusPill, useToast } from './ui'

/** The pencil that opens the publication's form, here in the detail and on the calendar. */
export function EditPencil({ name, onEdit, className }: { name: string; onEdit: () => void; className?: string }) {
  return (
    <button
      type="button"
      className={className ?? 'rounded-lg p-1.5 text-muted hover:bg-raised hover:text-accent'}
      aria-label={`Upravit: ${name}`}
      title="Upravit"
      // A row that opens on Enter must not take the key from the pencil inside it; Escape still reaches the sheet.
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        onEdit()
      }}
    >
      <Pencil className="size-[18px]" aria-hidden />
    </button>
  )
}

/** A text with its web addresses as links that open in a new tab; line breaks stay. */
function Linked({ text }: { text: string }) {
  return (
    <>
      {linkParts(text).map((p, i) =>
        p.href ? (
          <a key={i} href={p.href} target="_blank" rel="noreferrer noopener" className="font-medium break-all text-accent underline decoration-accent/40 underline-offset-2 hover:decoration-accent">
            {p.text}
          </a>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  )
}

/** A colored dot with a name, at the size of the text around it. */
function Named({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      {children}
    </span>
  )
}

function Part({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}

interface Props {
  item: Publikace
  lists: Lists
  /** What the channels track (Nastavení → Co sledujeme). */
  tracking: ChannelTracking[]
  today: ISODate
  /** Costs when the person may see money; null when not. */
  costs: Costs | undefined | null
  /** A campaign shows its costs even before any are written in. */
  campaign: boolean
  onEdit: () => void
  onClose: () => void
}

/** What a publication is about, to read: when, where, what it offers and the links to open. The pencil leads to the form. */
export function ItemDetail({ item, lists, tracking, today, costs: money, campaign, onEdit, onClose }: Props) {
  const isDay = isSignificantDay(item)
  const status = statusOf(item, today)
  const brands = brandLines(item.domains, lists.domains)
  const links = linkLines(item.links)
  const costs = money !== null && !isDay && (campaign || hasCosts(money)) ? costLines(money) : null
  const fact = (label: string, value: ReactNode) => (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 text-ink">{value}</dd>
    </>
  )

  return (
    <Sheet
      label={item.name}
      title={item.name}
      subtitle={
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <StatusPill status={status} />
          <span>{whenText(item.dateFrom, item.dateTo, today)}</span>
        </span>
      }
      actions={<EditPencil name={item.name} onEdit={onEdit} />}
      onClose={onClose}
      footer={
        <>
          <Button variant="primary" onClick={onEdit}><Pencil className="size-4" aria-hidden /> Upravit</Button>
          <span className="flex-1" />
          <Button onClick={onClose}>Zavřít</Button>
        </>
      }
    >
      <div className="space-y-6">
        <dl className="grid grid-cols-[minmax(96px,auto)_minmax(0,1fr)] gap-x-4 gap-y-2.5 text-sm">
          {fact('Termín', <span className="tabular-nums">{formatRange(item.dateFrom, item.dateTo)} <span className="text-muted">· {lengthText(item.dateFrom, item.dateTo)}</span></span>)}
          {fact('Kanály', item.channels.length ? <span className="flex flex-wrap gap-x-3 gap-y-1">{item.channels.map((c) => <Named key={c} color={hue(c)}>{c}</Named>)}</span> : '–')}
          {fact('Domény', brands.length ? (
            <span className="block space-y-0.5">
              {brands.map((b) => <span key={b.brand} className="block"><b className="font-semibold">{b.brand}</b> <span className="text-muted">{b.countries}</span></span>)}
            </span>
          ) : isDay ? 'všude' : '–')}
          {item.stores.length > 0 && fact('Prodejny', <span className="flex items-start gap-1.5"><Store className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />{storeSummary(item.stores, lists.stores)}</span>)}
        </dl>

        {item.description.trim() && (
          <Part title="Popis">
            <p className="text-sm leading-relaxed whitespace-pre-line text-ink"><Linked text={item.description} /></p>
          </Part>
        )}

        {!isDay && (
          <Part title="Odkazy">
            {links.length ? (
              <ul className="space-y-1.5">
                {links.map((l) => (
                  <li key={l.key}>
                    {l.url ? (
                      <a href={l.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ring-line transition hover:bg-accent-soft/50 hover:ring-accent/40">
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-ink">{l.label}</span>
                          <span className="block truncate text-xs text-muted">{l.text}</span>
                        </span>
                        <ExternalLink className="size-4 shrink-0 text-accent" aria-hidden />
                      </a>
                    ) : (
                      <span className="block rounded-xl px-3 py-2.5 ring-1 ring-line">
                        <span className="block text-sm font-semibold text-ink">{l.label}</span>
                        <span className="block text-xs break-words text-muted">{l.text}</span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Žádné odkazy. Doplníš je tužkou (Basecamp, soupis produktů, rodný list, grafika, SMS).</p>
            )}
          </Part>
        )}

        {!isDay && <Results item={item} tracking={tracking} today={today} />}

        {costs && (
          <Part title="Náklady">
            {costs.total ? (
              <div className="space-y-2">
                <dl className="grid grid-cols-3 gap-2 rounded-xl px-3 py-2.5 text-sm ring-1 ring-line">
                  {costs.parts.map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-[11px] font-semibold text-muted">{label}</dt>
                      <dd className="font-bold text-ink tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
                {costs.detail && <p className="text-sm text-muted">{costs.detail}</p>}
              </div>
            ) : (
              <p className="text-sm text-muted">{costs.detail || 'Zatím nezapsané. Doplníš je tužkou (Brand, Performance, z toho vedlejší).'}</p>
            )}
          </Part>
        )}

        {meta(item) && <p className="text-xs text-faint">{meta(item)}</p>}
      </div>
    </Sheet>
  )
}

/** Co sledujeme: plan and actual of the metrics, who sends the documents and, once it ended, whether they came. */
function Results({ item, tracking, today }: { item: Publikace; tracking: ChannelTracking[]; today: ISODate }) {
  const toast = useToast()
  const t = trackingOf(item.channels, tracking)
  if (!t.tracked && !item.tracking) return null
  const rows = metricRows(item.channels, tracking, item.tracking?.metrics ?? [])
  const supplier = item.tracking?.supplier.trim()
  const waiting = awaitingDocuments(item, tracking, today)
  const documents = t.documents.map((x) => (t.documents.length > 1 ? `${x.channel}: ${x.text}` : x.text)).join(' ')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(requestText(item, tracking))
      toast('Žádost zkopírována, vlož ji do e-mailu dodavateli.')
    } catch {
      toast('Text se nepodařilo zkopírovat.', 'error')
    }
  }
  return (
    <Part title="Co sledujeme">
      {waiting && (
        <p className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm text-ink" style={{ background: 'color-mix(in oklab, var(--info) 12%, var(--surface))' }}>
          <FileClock className="mt-0.5 size-4 shrink-0 text-info" aria-hidden />
          <span><b className="font-semibold">Čeká na podklady.</b> Vyžádej si je od dodavatele a skutečnost doplň tužkou.</span>
        </p>
      )}
      {rows.length > 0 && (
        <div className="overflow-hidden rounded-xl ring-1 ring-line">
          <table className="w-full text-sm">
            <thead className="bg-raised text-[11px] text-muted">
              <tr>
                <th className="px-3 py-1.5 text-left font-semibold">Metrika</th>
                <th className="px-3 py-1.5 text-right font-semibold">Plán</th>
                <th className="px-3 py-1.5 text-right font-semibold">Skutečnost</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.name} className="border-t border-line">
                  <td className="px-3 py-1.5 text-ink">{m.name}</td>
                  <td className="px-3 py-1.5 text-right text-ink tabular-nums">{m.plan || <span className="text-faint">–</span>}</td>
                  <td className="px-3 py-1.5 text-right font-semibold text-ink tabular-nums">{m.actual || <span className="font-normal text-faint">–</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <dl className="grid grid-cols-[minmax(96px,auto)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
        <dt className="text-muted">Od koho</dt>
        <dd className="text-ink">{supplier || <span className="text-muted">nevyplněno, doplň tužkou</span>}</dd>
        {documents && (
          <>
            <dt className="text-muted">Vyžádat si</dt>
            <dd className="text-ink">{documents}</dd>
          </>
        )}
      </dl>
      {item.tracking?.documentsIn && (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-ok"><CircleCheck className="size-4" aria-hidden /> Podklady dorazily</p>
      )}
      {t.tracked && !item.tracking?.documentsIn && (
        <Button onClick={copy}><ClipboardCopy className="size-4" aria-hidden /> Zkopírovat žádost o podklady</Button>
      )}
    </Part>
  )
}

const meta = (p: Publikace): string => [personLine('Vytvořil(a)', p.createdBy, p.createdAt), personLine('Upravil(a)', p.updatedBy, p.updatedAt)].filter(Boolean).join(' · ')
