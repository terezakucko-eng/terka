import { ChevronDown, ExternalLink, Plus, X } from 'lucide-react'
import { useId, useState } from 'react'
import { formatDate, type ISODate } from '../lib/dates'
import {
  type AutoResults, autoFields, autoNote, change, type ChecklistGroup, type Cost, COST_TAGS, costTotals, type CostTag, type Finance, formatChange, formatMoney, formatPercent, kpis, parseAmount,
  type Results, withAuto,
} from '../lib/finance'
import { isWebLink } from '../lib/model'
import { Button, cx, HelpDot, inputClass, Segmented } from './ui'

const TAG_OPTIONS = COST_TAGS.map((t): [CostTag, string] => [t, t])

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

export const COST_HELP = 'Brand buduje značku (influenceři, TV, billboardy, PR, obsah). Performance přivádí návštěvy a objednávky hned (PPC, srovnávače, affiliate, SMS, newsletter). Podle štítku se náklady dělí v dashboardu.'

/** Costs of a campaign: each row an amount, what it pays for and its Brand / Performance label. */
export function CostFields({ costs, onChange }: { costs: Cost[]; onChange: (costs: Cost[]) => void }) {
  const totals = costTotals(costs)
  const set = (i: number, patch: Partial<Cost>) => onChange(costs.map((c, j) => (j === i ? { ...c, ...patch } : c)))
  return (
    <fieldset className="space-y-2 rounded-xl bg-raised p-3">
      <legend className="mb-1 inline-flex items-center gap-1 text-xs font-semibold tracking-wide text-muted uppercase">
        Náklady <HelpDot text={COST_HELP} label="Co je Brand a Performance" />
      </legend>
      {costs.map((c, i) => (
        // Phone: amount and label on the first line, the note with the remove button on the second.
        <div key={i} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded-lg bg-surface p-2 ring-1 ring-line sm:grid-cols-[112px_auto_minmax(0,1fr)_auto]" role="group" aria-label={`Náklad ${i + 1}`}>
          <AmountInput value={c.amount || null} onChange={(v) => set(i, { amount: v ?? 0 })} label="Částka v Kč bez DPH" placeholder="Kč" />
          <div className="col-span-2 sm:col-span-1"><Segmented label="Štítek" value={c.tag} options={TAG_OPTIONS} onChange={(tag) => set(i, { tag })} /></div>
          <input className={cx(inputClass, 'col-span-2 sm:col-span-1')} value={c.note} onChange={(e) => set(i, { note: e.target.value })} placeholder="Za co (SMS, influencerka, PPC…)" aria-label="Za co" />
          <button type="button" onClick={() => onChange(costs.filter((_, j) => j !== i))} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-danger" aria-label={`Odebrat náklad ${i + 1}`}>
            <X className="size-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Button onClick={() => onChange([...costs, { amount: 0, tag: costs.at(-1)?.tag ?? 'Performance', note: '' }])}><Plus className="size-4" /> Přidat náklad</Button>
        {totals.total > 0 && (
          <p className="text-[13px] text-muted tabular-nums">
            Brand <strong className="text-ink">{formatMoney(totals.Brand)}</strong> · Performance <strong className="text-ink">{formatMoney(totals.Performance)}</strong> · celkem <strong className="text-ink">{formatMoney(totals.total)}</strong>
          </p>
        )}
      </div>
      {costs.length === 0 && <p className="text-xs text-faint">Částky v Kč bez DPH. Náklady vidí jen lidé s přístupem k financím.</p>}
    </fieldset>
  )
}

const RESULT_FIELDS: [keyof Results, string][] = [
  ['revenue', 'Tržby bez DPH (Kč)'],
  ['orders', 'Objednávky'],
  ['sessions', 'Návštěvy (sessions)'],
  ['views', 'Zhlédnutí / dosah'],
]

const BASIS_NOTE: Record<EvaluationProps['basis'], string> = {
  linked: 'Seznam vychází z kanálů publikací navázaných na kampaň.',
  during: 'Na kampaň není navázaná žádná publikace, seznam proto vychází z publikací, které během ní běžely ve stejných zemích.',
  none: 'V plánu během kampaně žádné publikace nejsou, seznam je proto jen obecný. Jakmile k ní publikace přibydou, rozšíří se o jejich kanály.',
}

interface EvaluationProps {
  finance: Finance
  onChange: (patch: Partial<Finance>) => void
  checklist: ChecklistGroup[]
  /** Where the channel groups of the list come from: linked publications, publications that ran during the campaign, or none. */
  basis: 'linked' | 'during' | 'none'
  /** The campaign has started: results can be filled in. */
  started: boolean
  ended: boolean
  dateTo: ISODate
  /** What the daily numbers say about the campaign; fills the results nobody typed. */
  auto?: AutoResults
  /** Every domain of the plan, to name the campaign's markets briefly. */
  allDomains: string[]
}

/** After the campaign: what data to supply, the results themselves and the numbers that follow from them. */
export function EvaluationFields({ finance, onChange, checklist, basis, started, ended, dateTo, auto, allDomains }: EvaluationProps) {
  const id = useId()
  const waiting = ended && !finance.evaluated && !finance.skipped
  const [open, setOpen] = useState(waiting)
  const filled = autoFields(finance, auto)
  const k = kpis(withAuto(finance, auto))
  const setResult = (key: keyof Results, v: number | null) => onChange({ results: { ...finance.results, [key]: v } })
  // Plan and last year belong to the daily revenue; next to a typed revenue they would compare different things.
  const daily = auto && filled.includes('revenue') ? auto : undefined
  const facts: [string, string, string][] = [
    ['PNO', formatPercent(k.pno), 'Podíl všech nákladů na tržbách.'],
    ['Cena za návštěvu', formatMoney(k.costPerSession), 'Performance náklady děleno návštěvami.'],
    ['Cena za zhlédnutí', formatMoney(k.costPerView), 'Brand náklady děleno zhlédnutími.'],
    ['Průměrná objednávka', formatMoney(k.aov), 'Tržby děleno objednávkami.'],
    ['Konverze', formatPercent(k.conversion, 2), 'Objednávky děleno návštěvami.'],
    ['Plnění plánu', formatPercent(daily?.plan ? daily.revenue / daily.plan : null, 0), 'Tržby děleno plánem tržeb na stejné dny.'],
    ['Proti stejným dnům loni', formatChange(daily ? change(daily.revenue, daily.lastYear) : null), 'Tržby proti stejným dnům v týdnu před rokem.'],
  ]
  const shown = facts.filter(([, value]) => value !== '–')
  return (
    <section className="rounded-xl ring-1 ring-line" aria-label="Vyhodnocení">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2.5">
        <h3 className="text-sm font-bold text-ink">Vyhodnocení</h3>
        <span className={cx('rounded-full px-2 py-0.5 text-[11px] font-semibold', finance.evaluated ? 'bg-ok/15 text-ok' : waiting ? 'bg-accent-soft text-accent' : 'bg-raised text-muted')}>
          {finance.evaluated ? 'Vyhodnoceno' : finance.skipped ? 'Bez vyhodnocení' : waiting ? `Skončila ${formatDate(dateTo, false)}, čeká na vyhodnocení` : `Po skončení ${formatDate(dateTo, false)}`}
        </span>
      </header>
      <div className="space-y-4 p-3">
        <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="rounded-lg bg-raised px-3 py-2">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-ink">
            Jaká data dodat
            <ChevronDown className={cx('size-4 text-muted transition', open && 'rotate-180')} aria-hidden />
          </summary>
          <div className="mt-2 space-y-3 pb-1">
            {checklist.map((g) => (
              <div key={g.title}>
                <h4 className="text-xs font-bold tracking-wide text-muted uppercase">
                  {g.title}
                  {g.count !== undefined && <span className="ml-1.5 font-semibold tracking-normal text-faint normal-case">{g.count}× v plánu</span>}
                </h4>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px] text-ink">
                  {g.items.map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            ))}
            <p className="text-xs text-faint">{BASIS_NOTE[basis]}</p>
          </div>
        </details>

        {started ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              {RESULT_FIELDS.map(([key, label]) => (
                <div key={key}>
                  <label htmlFor={`${id}-${key}`} className="mb-1.5 block text-xs font-semibold tracking-wide text-muted uppercase">{label}</label>
                  <AmountInput
                    id={`${id}-${key}`}
                    value={finance.results[key]}
                    onChange={(v) => setResult(key, v)}
                    placeholder={auto && key !== 'views' && filled.includes(key) ? grouped(auto[key]) : undefined}
                  />
                  {key !== 'views' && filled.includes(key) && <p className="mt-1 text-[11px] text-faint">z denních dat</p>}
                </div>
              ))}
            </div>
            {auto && <p className="text-xs text-muted">{autoNote(finance, auto, allDomains)}</p>}
            {shown.length > 0 && (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-raised px-3 py-2.5 sm:grid-cols-3">
                {shown.map(([label, value, how]) => (
                  <div key={label} title={how}>
                    <dt className="text-[11px] font-semibold text-muted">{label}</dt>
                    <dd className="text-[15px] font-bold text-ink tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div>
              <label htmlFor={`${id}-link`} className="mb-1.5 block text-xs font-semibold tracking-wide text-muted uppercase">Odkaz na vyhodnocení</label>
              <span className="flex items-center gap-1">
                <input id={`${id}-link`} type="url" className={inputClass} value={finance.link} onChange={(e) => onChange({ link: e.target.value })} placeholder="https://… (prezentace, tabulka)" />
                {isWebLink(finance.link) && (
                  <a href={finance.link.trim()} target="_blank" rel="noreferrer" aria-label="Otevřít odkaz: vyhodnocení" className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-2 text-sm font-semibold text-accent hover:bg-accent-soft">
                    Otevřít
                    <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                )}
              </span>
            </div>
            <div>
              <label htmlFor={`${id}-summary`} className="mb-1.5 block text-xs font-semibold tracking-wide text-muted uppercase">Shrnutí</label>
              <textarea id={`${id}-summary`} className={`${inputClass} min-h-20`} value={finance.summary} onChange={(e) => onChange({ summary: e.target.value })} placeholder="Co fungovalo, co ne, co příště jinak" />
            </div>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-1 ring-line hover:bg-raised/60">
              <input type="checkbox" className="size-4 accent-accent" checked={finance.evaluated} onChange={(e) => onChange(e.target.checked ? { evaluated: true, skipped: false } : { evaluated: false })} />
              <span className="flex-1 text-sm">
                <span className="block font-semibold text-ink">Vyhodnoceno</span>
                <span className="block text-xs text-muted">Data jsou dodaná. Kampaň přestane být v upozornění „K vyhodnocení“.</span>
              </span>
            </label>
          </>
        ) : (
          <p className="text-[13px] text-muted">Výsledky se vyplňují, až kampaň poběží. Po jejím skončení na ni appka upozorní.</p>
        )}
        <label className="flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-1 ring-line hover:bg-raised/60">
          <input type="checkbox" className="size-4 accent-accent" checked={finance.skipped} onChange={(e) => onChange(e.target.checked ? { skipped: true, evaluated: false } : { skipped: false })} />
          <span className="flex-1 text-sm">
            <span className="block font-semibold text-ink">Nevyhodnocovat</span>
            <span className="block text-xs text-muted">Tuhle kampaň vyhodnocovat nebudeme. Po skončení na ni appka neupozorní.</span>
          </span>
        </label>
      </div>
    </section>
  )
}
