import { Check, Plus, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatDate, type ISODate } from '../lib/dates'
import { COST_KIND_LABEL, formatMoney } from '../lib/finance'
import { guessKind, guessTag, type Invoice, INVOICE_GROUPS, type InvoiceGroup, offerInvoices } from '../lib/invoices'
import { cx, inputClass } from './ui'

export interface InvoiceSource {
  /** Approved invoices of the finance plan; null while they load. */
  invoices: Invoice[] | null
  /** Invoice id → name of another plan item that already counts it among its costs. */
  usedElsewhere: Map<string, string>
  name: string
  from: ISODate
  to: ISODate
}

const SHOWN = 40
const monthLabel = (m: string): string => `${Number(m.slice(5))}/${m.slice(0, 4)}`

/** Approved invoices to pick costs from: the ones around the campaign's dates first, narrowed by search and by kind of budget line. */
export function InvoicePicker({ source, added, onAdd, onClose }: { source: InvoiceSource; added: Set<string>; onAdd: (invoice: Invoice) => void; onClose: () => void }) {
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState<InvoiceGroup | ''>('')
  const [near, setNear] = useState(true)
  const { invoices, usedElsewhere, name, from, to } = source
  const offers = useMemo(() => offerInvoices(invoices ?? [], { from, to, name, search, group, near }), [invoices, from, to, name, search, group, near])
  const chip = (active: boolean) => cx('rounded-full px-2.5 py-1 text-xs font-semibold transition', active ? 'bg-accent text-accent-ink' : 'bg-raised text-muted hover:text-ink')
  return (
    <section className="space-y-2.5 rounded-lg bg-surface p-3 ring-1 ring-line" aria-label="Schválené faktury">
      <header className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-ink">Schválené faktury <span className="font-medium text-faint">{invoices === null ? '' : offers.length}</span></h4>
        <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-raised hover:text-ink" aria-label="Zavřít faktury"><X className="size-4" /></button>
      </header>
      {invoices === null ? (
        <p className="text-[13px] text-muted">Načítám faktury…</p>
      ) : invoices.length === 0 ? (
        <p className="text-[13px] text-muted">Faktury tu zatím nejsou. Načítají se každé ráno z finančního plánu spolu s daty pro dashboard. Do té doby náklad zapiš ručně.</p>
      ) : (
        <>
          <label className="relative block">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-faint" aria-hidden />
            <input type="search" className={cx(inputClass, 'pl-8')} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Dodavatel, popis, číslo dokladu…" aria-label="Hledat ve fakturách" />
          </label>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Druh nákladu">
            <button type="button" className={chip(group === '')} aria-pressed={group === ''} onClick={() => setGroup('')}>Vše</button>
            {INVOICE_GROUPS.map((g) => <button key={g} type="button" className={chip(group === g)} aria-pressed={group === g} onClick={() => setGroup(group === g ? '' : g)}>{g}</button>)}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink">
            <input type="checkbox" className="size-4 accent-accent" checked={near} onChange={(e) => setNear(e.target.checked)} />
            Jen kolem termínu kampaně (měsíc před začátkem až měsíc po konci)
          </label>
          {offers.length === 0 ? (
            <p className="text-[13px] text-muted">Nic neodpovídá. Zkus jiné hledání{near ? ' nebo vypni omezení na termín kampaně' : ''}.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-line/70 overflow-y-auto rounded-lg ring-1 ring-line">
              {offers.slice(0, SHOWN).map(({ invoice: inv, named }) => {
                const isAdded = added.has(inv.id)
                const elsewhere = usedElsewhere.get(inv.id)
                return (
                  <li key={inv.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-2.5 py-2">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink">{inv.supplier || inv.line}</span>
                      <span className="block truncate text-[13px] text-ink">{inv.text || inv.line}</span>
                      <span className="block text-[11px] text-muted">
                        {inv.date ? formatDate(inv.date) : `účtováno ${monthLabel(inv.month)}`} · {inv.line} · {inv.doc}
                      </span>
                      <span className="mt-0.5 flex flex-wrap gap-x-2 text-[11px] font-semibold">
                        <span className="text-muted">{guessTag(inv.line)} · {COST_KIND_LABEL[guessKind(inv.line)].toLowerCase()}</span>
                        {named && <span className="text-accent">zmiňuje název kampaně</span>}
                        {elsewhere && <span className="text-warn">už je u: {elsewhere}</span>}
                      </span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <span className="text-sm font-bold text-ink tabular-nums">{formatMoney(inv.amount)}</span>
                      <button
                        type="button"
                        disabled={isAdded}
                        onClick={() => onAdd(inv)}
                        className={cx('inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold', isAdded ? 'text-ok' : 'bg-accent-soft text-accent hover:bg-accent hover:text-accent-ink')}
                        aria-label={isAdded ? `Faktura ${inv.doc} je přidaná` : `Přidat fakturu ${inv.doc}`}
                      >
                        {isAdded ? <><Check className="size-3.5" aria-hidden /> Přidáno</> : <><Plus className="size-3.5" aria-hidden /> Přidat</>}
                      </button>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          {offers.length > SHOWN && <p className="text-xs text-faint">Zobrazeno prvních {SHOWN} z {offers.length}, od nejvyšší částky. Zpřesni hledání.</p>}
          <p className="text-xs text-faint">Částka se zkopíruje do nákladů kampaně a jde upravit (třeba když faktura patří kampani jen zčásti). Ve finančním plánu se nic nemění.</p>
        </>
      )}
    </section>
  )
}
