import { ExternalLink, Pencil, Store } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { lengthText, linkParts, whenText } from '../marketing/lib/detail'
import { hue } from '../lib/colors'
import { formatRange, type ISODate } from '../lib/dates'
import { personLine, storeSummary } from '../lib/format'
import { brandLines, linkedTo, linkLines } from '../lib/itemDetail'
import { type Akce, type Lists, type Publikace, SIGNIFICANT_DAY, statusOf } from '../lib/model'
import { Button, Sheet, StatusPill, Tag } from './ui'

export type DetailTarget = { kind: 'akce'; item: Akce } | { kind: 'publikace'; item: Publikace }

/** The pencil that opens the form, here in the sheet and on the calendar. */
export function EditPencil({ name, onClick, className }: { name: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      // A row that opens on Enter must not take the key from the pencil inside it; Escape still reaches the sheet.
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && e.stopPropagation()}
      className={className ?? 'rounded-lg p-1.5 text-muted hover:bg-raised hover:text-accent'}
      aria-label={`Upravit: ${name}`}
      title="Upravit"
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
  target: DetailTarget
  lists: Lists
  today: ISODate
  akceById: Map<string, Akce>
  /** All publications, for the list under a plan item. */
  publikace: Publikace[]
  onEdit: () => void
  onOpen: (kind: 'akce' | 'publikace', id: string) => void
  onClose: () => void
}

/** What a plan item or a publication is about, to read: when, where, what it offers and the links to open. The pencil leads to the form. */
export function ItemDetail({ target, lists, today, akceById, publikace, onEdit, onOpen, onClose }: Props) {
  const { item } = target
  const isAkce = target.kind === 'akce'
  const isDay = isAkce && target.item.type === SIGNIFICANT_DAY
  const status = statusOf(item, today)
  const brands = brandLines(item.domains, lists.domains)
  const links = linkLines(item.links)
  const note = isAkce ? target.item.info : target.item.description
  const parent = !isAkce && target.item.akceId ? akceById.get(target.item.akceId) : undefined
  const pubs = isAkce ? linkedTo(item.id, publikace) : []
  const meta = [personLine('Vytvořil(a)', item.createdBy, item.createdAt), personLine('Upravil(a)', item.updatedBy, item.updatedAt)].filter(Boolean)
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
      actions={<EditPencil name={item.name} onClick={onEdit} />}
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
          {isAkce
            ? fact('Typ', <Named color={hue(target.item.type)}>{target.item.type}</Named>)
            : fact('Kanály', target.item.channels.length ? <span className="flex flex-wrap gap-x-3 gap-y-1">{target.item.channels.map((c) => <Named key={c} color={hue(c)}>{c}</Named>)}</span> : '–')}
          {parent && fact('Akce', (
            <button type="button" onClick={() => onOpen('akce', parent.id)} className="text-left font-semibold text-accent hover:underline">
              ↳ {parent.name} <span className="font-normal text-muted tabular-nums">· {formatRange(parent.dateFrom, parent.dateTo)}</span>
            </button>
          ))}
          {fact('Domény', brands.length ? (
            <span className="block space-y-0.5">
              {brands.map((b) => <span key={b.brand} className="block"><b className="font-semibold">{b.brand}</b> <span className="text-muted">{b.countries}</span></span>)}
            </span>
          ) : isDay ? 'všude' : '–')}
          {item.stores.length > 0 && fact('Prodejny', <span className="flex items-start gap-1.5"><Store className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />{storeSummary(item.stores, lists.stores)}</span>)}
          {isAkce && target.item.benefit && fact('Dárek / benefit', <span className="font-semibold">{target.item.benefit}</span>)}
        </dl>

        {note.trim() && (
          <Part title={isAkce ? 'Informace o akci' : 'Popis'}>
            <p className="text-sm leading-relaxed whitespace-pre-line text-ink"><Linked text={note} /></p>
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
              <p className="text-sm text-muted">Žádné odkazy. Přidáš je tužkou v úpravě (Basecamp, soupis produktů, rodný list, grafika, SMS).</p>
            )}
          </Part>
        )}

        {isAkce && !isDay && (
          <Part title={<>Publikace k akci <span className="font-medium text-faint">{pubs.length}</span></>}>
            {pubs.length ? (
              <ul className="divide-y divide-line/70 rounded-xl ring-1 ring-line">
                {pubs.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => onOpen('publikace', p.id)} className="grid w-full gap-1 px-3 py-2 text-left hover:bg-raised/60 sm:grid-cols-[110px_1fr]">
                      <span className="text-xs font-semibold text-muted tabular-nums">{formatRange(p.dateFrom, p.dateTo)}</span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-ink">{p.name}</span>
                        <span className="mt-0.5 flex flex-wrap gap-x-3">{p.channels.map((c) => <Tag key={c} hue={hue(c)}>{c}</Tag>)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Zatím žádné. Přidáš je v úpravě akce.</p>
            )}
          </Part>
        )}

        {meta.length > 0 && <p className="text-xs text-faint">{meta.join(' · ')}</p>}
      </div>
    </Sheet>
  )
}
