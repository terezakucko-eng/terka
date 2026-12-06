import { FileText, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { type Cost, COST_KIND_LABEL, COST_KINDS, COST_TAGS, type CostKind, costTotals, type CostTag, formatMoney, parseAmount } from '../lib/finance'
import { costFromInvoice } from '../lib/invoices'
import { InvoicePicker, type InvoiceSource } from './InvoicePicker'
import { Button, cx, HelpDot, inputClass, Segmented } from './ui'

const TAG_OPTIONS = COST_TAGS.map((t): [CostTag, string] => [t, t])
const KIND_OPTIONS = COST_KINDS.map((k): [CostKind, string] => [k, COST_KIND_LABEL[k]])

const grouped = (n: number | null): string => (n === null ? '' : n.toLocaleString('cs-CZ').replace(/\u00a0/g, ' '))

/** Whole number typed on the phone's number pad; shown grouped by thousands so long amounts stay readable. */
function AmountInput({ value, onChange, label, placeholder, id }: { value: number | null; onChange: (v: number | null) => void; label?: string; placeholder?: string; id?: string }) {
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      placeholder={placeholder}
      className={cx(inputClass, 'tabular-nums')}
      value={grouped(value)}
      onChange={(e) => onChange(parseAmount(e.target.value))}
    />
  )
}

export const COST_HELP = 'Brand buduje značku (influenceři, TV, billboardy, PR, obsah). Performance přivádí návštěvy a objednávky hned (PPC, srovnávače, affiliate, SMS, newsletter). Podle štítku se náklady sčítají zvlášť.'
export const KIND_HELP = 'Přímý náklad platí kampaň sama za to, aby se dostala k lidem: média, honoráře, kredit v reklamních systémech. Vedlejší náklad je všechno kolem: výroba spotu, grafika, tisk, překlady, licence, cestovné.'

/** Costs of a campaign: each row an amount, what it pays for, its Brand / Performance label and whether it is direct or indirect. */
export function CostFields({ costs, onChange, invoices }: { costs: Cost[]; onChange: (costs: Cost[]) => void; invoices?: InvoiceSource }) {
  const [picking, setPicking] = useState(false)
  const totals = costTotals(costs)
  const set = (i: number, patch: Partial<Cost>) => onChange(costs.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  const added = new Set(costs.flatMap((c) => (c.invoice ? [c.invoice] : [])))
  return (
    <fieldset className="space-y-2 rounded-xl bg-raised p-3">
      <legend className="mb-1 inline-flex items-center gap-1 text-xs font-semibold tracking-wide text-muted uppercase">
        Náklady <HelpDot text={<>{COST_HELP}<br /><br />{KIND_HELP}</>} label="Co je Brand a Performance, přímý a vedlejší náklad" />
      </legend>
      {costs.map((c, i) => (
        // Amount and what it pays for on the first line, the two labels under them.
        <div key={i} className="space-y-2 rounded-lg bg-surface p-2 ring-1 ring-line" role="group" aria-label={`Náklad ${i + 1}`}>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[112px_minmax(0,1fr)_auto]">
            <AmountInput value={c.amount || null} onChange={(v) => set(i, { amount: v ?? 0 })} label="Částka v Kč bez DPH" placeholder="Kč" />
            {/* Phone: the note gets a line of its own, so a supplier and an invoice number fit. */}
            <input className={cx(inputClass, 'order-last col-span-2 sm:order-none sm:col-span-1')} value={c.note} onChange={(e) => set(i, { note: e.target.value })} placeholder="Za co (SMS, influencerka, PPC…)" aria-label="Za co" />
            <button type="button" onClick={() => onChange(costs.filter((_, j) => j !== i))} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-danger" aria-label={`Odebrat náklad ${i + 1}`}>
              <X className="size-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented label="Štítek" value={c.tag} options={TAG_OPTIONS} onChange={(tag) => set(i, { tag })} />
            <Segmented label="Přímý nebo vedlejší náklad" value={c.kind} options={KIND_OPTIONS} onChange={(kind) => set(i, { kind })} />
            {c.invoice && <span className="text-[11px] font-semibold text-faint">z faktury</span>}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => onChange([...costs, { amount: 0, tag: costs.at(-1)?.tag ?? 'Performance', kind: costs.at(-1)?.kind ?? 'direct', note: '' }])}><Plus className="size-4" /> Přidat náklad</Button>
        {invoices && !picking && <Button onClick={() => setPicking(true)}><FileText className="size-4" /> Přidat z faktur</Button>}
      </div>
      {invoices && picking && (
        <InvoicePicker source={invoices} added={added} onClose={() => setPicking(false)} onAdd={(inv) => onChange([...costs.filter((c) => c.amount || c.note.trim()), costFromInvoice(inv)])} />
      )}
      {totals.total > 0 && (
        <dl className="grid grid-cols-3 gap-x-3 gap-y-1 rounded-lg bg-surface px-3 py-2 text-[13px] tabular-nums ring-1 ring-line">
          <div><dt className="text-[11px] font-semibold text-muted">Přímé</dt><dd className="font-bold text-ink">{formatMoney(totals.direct)}</dd></div>
          <div><dt className="text-[11px] font-semibold text-muted">Vedlejší</dt><dd className="font-bold text-ink">{formatMoney(totals.indirect)}</dd></div>
          <div><dt className="text-[11px] font-semibold text-muted">Celkem</dt><dd className="font-bold text-ink">{formatMoney(totals.total)}</dd></div>
          <p className="col-span-3 text-xs text-muted">Brand {formatMoney(totals.Brand)} · Performance {formatMoney(totals.Performance)}</p>
        </dl>
      )}
      {costs.length === 0 && <p className="text-xs text-faint">Částky v Kč bez DPH. Náklady vidí jen lidé s přístupem k financím.</p>}
    </fieldset>
  )
}
