import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { deleteAkce, saveAkce, saveFinance } from '../data/store'
import { hue } from '../lib/colors'
import { formatRange, type ISODate } from '../lib/dates'
import { autoFits, type AutoResults, campaignPublications, cleanFinance, emptyFinance, evaluationChecklist, type Finance, hasEnded } from '../lib/finance'
import { personLine } from '../lib/format'
import { HELP } from '../lib/help'
import { type AkceInput, type Links, type Lists, type Person, type Publikace, SIGNIFICANT_DAY, uniq } from '../lib/model'
import { CostFields, EvaluationFields } from './FinanceFields'
import type { InvoiceSource } from './InvoicePicker'
import { LinkFields } from './LinkFields'
import { DomainPicker, StorePicker } from './pickers'
import { Button, Field, HelpDot, inputClass, Sheet, Tag, useConfirm, useToast } from './ui'

export interface AkceDraft extends AkceInput {
  id: string | null
  createdAt?: number
  createdBy?: Person
  updatedAt?: number
  updatedBy?: Person
}

function toInput(d: AkceDraft): AkceInput {
  const input: AkceInput = {
    name: d.name.trim(), type: d.type, dateFrom: d.dateFrom, dateTo: d.dateTo, domains: d.domains, stores: d.stores,
    benefit: d.benefit, info: d.info, links: d.links,
  }
  return d.legacyKey ? { ...input, legacyKey: d.legacyKey } : input
}

interface Props {
  draft: AkceDraft
  lists: Lists
  publikace: Publikace[]
  person: Person
  today: ISODate
  /** Costs and results of this plan item; left out for people without finance access. */
  finance?: Finance
  /** Approved invoices to pick costs from and where each is already used; left out for people who may not read them. */
  invoices?: Pick<InvoiceSource, 'invoices' | 'usedElsewhere'>
  /** What the daily numbers say about this campaign, when the automatic refresh has counted it. */
  auto?: AutoResults
  onClose: () => void
  onOpenPublikace: (id: string) => void
  onAddPublikace: (akceId: string, d: AkceDraft) => void
}

export function AkceModal({ draft, lists, publikace, person, today, finance, invoices, auto, onClose, onOpenPublikace, onAddPublikace }: Props) {
  const [d, setD] = useState<AkceDraft>(draft)
  const [f, setF] = useState<Finance>(finance ?? emptyFinance())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()
  const ask = useConfirm()
  const set = <K extends keyof AkceDraft>(k: K, v: AkceDraft[K]) => setD((x) => ({ ...x, [k]: v }))
  const setLink = (k: keyof Links, v: string) => setD((x) => ({ ...x, links: { ...x.links, [k]: v } }))
  const akceDirty = JSON.stringify(d) !== JSON.stringify(draft)
  const financeDirty = finance !== undefined && JSON.stringify(cleanFinance(f)) !== JSON.stringify(cleanFinance(finance))
  const dirty = akceDirty || financeDirty
  const linked = d.id ? publikace.filter((p) => p.akceId === d.id).sort((a, b) => a.dateFrom.localeCompare(b.dateFrom)) : []
  // What the campaign went out through: linked publications, else the ones that ran during it.
  const used = campaignPublications({ id: d.id ?? '', dateFrom: d.dateFrom, dateTo: d.dateTo, domains: d.domains }, publikace)
  const isDay = d.type === SIGNIFICANT_DAY

  const close = async () => {
    if (!dirty || (await ask('Zavřít bez uložení změn?', { ok: 'Zavřít' }))) onClose()
  }

  const leaveTo = async (go: () => void) => {
    if (!dirty || (await ask('Zahodit neuložené změny akce?', { ok: 'Zahodit' }))) go()
  }

  const validate = () =>
    !d.name.trim() ? 'Vyplň název.'
      : !d.type ? 'Vyber typ.'
      : !d.dateFrom || !d.dateTo ? 'Vyplň datum od i do.'
      : d.dateFrom > d.dateTo ? 'Datum od je později než datum do.'
      : null

  const persist = async (): Promise<string | null> => {
    const problem = validate()
    if (problem) {
      setError(problem)
      return null
    }
    setSaving(true)
    setError(null)
    try {
      const id = d.id && !akceDirty ? d.id : await saveAkce(toInput(d), d.id, person)
      if (financeDirty) await saveFinance(id, f, person)
      return id
    } catch (e) {
      setError(`Uložení se nepovedlo: ${(e as Error).message}`)
      return null
    } finally {
      setSaving(false)
    }
  }

  const save = async () => {
    const id = await persist()
    if (!id) return
    toast(d.id ? 'Akce uložena' : 'Akce přidána')
    onClose()
  }

  /** A new plan item is saved first, so the publication has something to link to. */
  const addPublikace = async () => {
    const id = d.id && !dirty ? d.id : await persist()
    if (id) onAddPublikace(id, d)
  }

  const remove = async () => {
    if (!d.id) return
    const msg = linked.length ? `Smazat „${d.name}“? ${linked.length} navázaných publikací zůstane, jen bez akce.` : `Opravdu smazat „${d.name}“?`
    if (!(await ask(msg, { ok: 'Smazat', danger: true }))) return
    await deleteAkce(d.id, person, finance !== undefined)
    toast('Akce smazána')
    onClose()
  }

  const meta = [personLine('Vytvořil(a)', d.createdBy, d.createdAt), personLine('Upravil(a)', d.updatedBy, d.updatedAt)].filter(Boolean)

  return (
    <Sheet
      title={<span className="inline-flex items-center gap-1.5">{d.id ? (isDay ? 'Významný den' : 'Akce z ročního plánu') : 'Nová akce do ročního plánu'} {!isDay && <HelpDot text={HELP.akce} label="Co je akce" />}</span>}
      subtitle={d.id && d.dateFrom && d.dateTo ? <span className="flex items-center gap-2"><Tag hue={hue(d.type)}>{d.type}</Tag> · {formatRange(d.dateFrom, d.dateTo)}</span> : undefined}
      onClose={close}
      footer={
        <>
          {d.id && <Button variant="danger" onClick={remove}><Trash2 className="size-4" /> Smazat</Button>}
          <span className="flex-1" />
          <Button onClick={close}>Zrušit</Button>
          <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Ukládám…' : 'Uložit'}</Button>
        </>
      }
    >
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), void save())}>
        <div className="grid gap-3 sm:grid-cols-[1fr_190px]">
          <Field label="Název" required>
            <input className={inputClass} value={d.name} onChange={(e) => set('name', e.target.value)} placeholder="např. Black Friday 2027" autoFocus={!d.id} />
          </Field>
          <Field label="Typ" required>
            <select className={inputClass} value={d.type} onChange={(e) => set('type', e.target.value)}>
              {uniq([...lists.akceTypes, d.type]).filter(Boolean).map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Od" required>
            <input type="date" className={inputClass} value={d.dateFrom} onChange={(e) => setD((x) => ({ ...x, dateFrom: e.target.value, dateTo: !x.dateTo || x.dateTo < e.target.value ? e.target.value : x.dateTo }))} />
          </Field>
          <Field label="Do" required>
            <input type="date" className={inputClass} value={d.dateTo} min={d.dateFrom} onChange={(e) => set('dateTo', e.target.value)} />
          </Field>
        </div>
        <Field label="Domény" group hint={isDay ? 'U významného dne nech prázdné, pokud platí všude.' : 'Klikni na název značky pro výběr všech jejích zemí.'}>
          <DomainPicker all={lists.domains} value={d.domains} onChange={(v) => set('domains', v)} />
        </Field>
        {!isDay && (
          <Field label="Prodejny" group hint="Jen když akce probíhá i v kamenných prodejnách.">
            <StorePicker all={lists.stores} value={d.stores} onChange={(v) => set('stores', v)} />
          </Field>
        )}
        {!isDay && (
          <Field label="Dárek / benefit">
            <input className={inputClass} value={d.benefit} onChange={(e) => set('benefit', e.target.value)} placeholder="např. Slevy až 70 %, doprava zdarma" />
          </Field>
        )}
        <Field label="Informace o akci / poznámky">
          <textarea className={`${inputClass} min-h-20`} value={d.info} onChange={(e) => set('info', e.target.value)} />
        </Field>
        {!isDay && (
          <LinkFields links={d.links} onChange={setLink} />
        )}
        {!isDay && finance !== undefined && (
          <CostFields costs={f.costs} onChange={(costs) => setF((x) => ({ ...x, costs }))} invoices={invoices && d.dateFrom && d.dateTo ? { ...invoices, name: d.name, from: d.dateFrom, to: d.dateTo } : undefined} />
        )}

        <section className="rounded-xl ring-1 ring-line">
          <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
            <h3 className="text-sm font-bold text-ink">Publikace k akci <span className="font-medium text-faint">{linked.length}</span></h3>
            <Button onClick={addPublikace} disabled={saving}><Plus className="size-4" /> Přidat</Button>
          </header>
          {linked.length === 0 ? (
            <p className="px-3 py-3 text-sm text-muted">Zatím žádné. Přidej newsletter, posty, banner…</p>
          ) : (
            <ul className="divide-y divide-line/70">
              {linked.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => leaveTo(() => onOpenPublikace(p.id))} className="grid w-full gap-1 px-3 py-2 text-left hover:bg-raised/60 sm:grid-cols-[120px_1fr]">
                    <span className="text-xs font-semibold text-muted tabular-nums">{formatRange(p.dateFrom, p.dateTo)}</span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-ink">{p.name}</span>
                      <span className="mt-0.5 flex flex-wrap gap-x-3">{p.channels.map((c) => <Tag key={c} hue={hue(c)}>{c}</Tag>)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {!isDay && finance !== undefined && d.dateFrom && d.dateTo && (
          <EvaluationFields
            finance={f}
            onChange={(patch) => setF((x) => ({ ...x, ...patch }))}
            checklist={evaluationChecklist(d, used.pubs)}
            basis={used.guessed ? 'during' : used.pubs.length ? 'linked' : 'none'}
            started={today >= d.dateFrom}
            ended={hasEnded(d, today)}
            dateTo={d.dateTo}
            auto={auto && autoFits(auto, d) ? auto : undefined}
            allDomains={lists.domains}
          />
        )}

        {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
        {meta.length > 0 && <p className="text-xs text-faint">{meta.join(' · ')}</p>}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  )
}
