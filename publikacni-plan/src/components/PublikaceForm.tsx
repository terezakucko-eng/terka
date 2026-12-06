import { Copy, Link2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { isDemo } from '../config'
import { deletePublikace, saveCosts, savePublikace } from '../data/store'
import { formatRange } from '../lib/dates'
import { personLine } from '../lib/format'
import { HELP } from '../lib/help'
import { type Costs, emptyLinks, type Links, type Lists, MAX_NAME, NO_COSTS, type Person, type PublikaceInput, statusOf } from '../lib/model'
import { money, parseNumber } from '../lib/parse'
import { LinkFields } from './LinkFields'
import { ChannelPicker, DomainPicker, StorePicker } from './pickers'
import { Button, Field, HelpDot, inputClass, Sheet, StatusPill, useConfirm, useToast } from './ui'

/** Costs as typed: amounts stay text until saving, so „12 500“ or „12 500 Kč“ can be written. */
interface CostDraft {
  brand: string
  performance: string
  indirect: string
  note: string
}

export interface PublikaceDraft extends PublikaceInput {
  id: string | null
  costs: CostDraft
  createdAt?: number
  createdBy?: Person
  updatedAt?: number
  updatedBy?: Person
}

const amountText = (n: number) => (n ? String(n) : '')

export const costDraft = (c: Costs | undefined): CostDraft =>
  ({ brand: amountText(c?.brand ?? 0), performance: amountText(c?.performance ?? 0), indirect: amountText(c?.indirect ?? 0), note: c?.note ?? '' })

export const blankDraft = (dateFrom: string): PublikaceDraft => ({
  id: null, name: '', dateFrom, dateTo: dateFrom, channels: [], domains: [], stores: [], description: '', links: emptyLinks(), ready: false, costs: costDraft(NO_COSTS),
})

const toInput = (d: PublikaceDraft): PublikaceInput => ({
  name: d.name.trim(), dateFrom: d.dateFrom, dateTo: d.dateTo, channels: d.channels, domains: d.domains, stores: d.stores,
  description: d.description.trim(), links: d.links, ready: d.ready,
})

/** A typed amount: empty is nothing, anything else must be a whole number of crowns, not below zero. */
const amount = (raw: string): number | null => {
  if (!raw.trim()) return 0
  const n = parseNumber(raw)
  return n === null || n < 0 ? null : Math.round(n)
}

interface Props {
  draft: PublikaceDraft
  lists: Lists
  person: Person
  today: string
  /** The person is on the money list: costs are shown and saved. */
  withMoney: boolean
  onClose: () => void
  onDuplicate: (d: PublikaceDraft) => void
}

export function PublikaceForm({ draft, lists, person, today, withMoney, onClose, onDuplicate }: Props) {
  const [d, setD] = useState<PublikaceDraft>(draft)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()
  const ask = useConfirm()
  const set = <K extends keyof PublikaceDraft>(k: K, v: PublikaceDraft[K]) => setD((x) => ({ ...x, [k]: v }))
  const setLink = (k: keyof Links, v: string) => setD((x) => ({ ...x, links: { ...x.links, [k]: v } }))
  const setCost = (k: keyof CostDraft, v: string) => setD((x) => ({ ...x, costs: { ...x.costs, [k]: v } }))
  const dirty = JSON.stringify(d) !== JSON.stringify(draft)

  const close = async () => {
    if (!dirty || (await ask('Zavřít bez uložení změn?', { ok: 'Zavřít' }))) onClose()
  }

  const brand = amount(d.costs.brand), performance = amount(d.costs.performance), indirect = amount(d.costs.indirect)

  const save = async () => {
    const problem = !d.name.trim() ? 'Vyplň název.'
      : !d.dateFrom || !d.dateTo ? 'Vyplň datum od i do.'
      : d.dateFrom > d.dateTo ? 'Datum od je později než datum do.'
      : d.channels.length === 0 ? 'Vyber aspoň jeden kanál.'
      : withMoney && (brand === null || performance === null || indirect === null) ? 'Náklady piš jako celé koruny, třeba 12 500.'
      : withMoney && indirect! > brand! + performance! ? 'Vedlejší náklady nemůžou být vyšší než Brand a Performance dohromady.'
      : null
    if (problem) return setError(problem)
    setSaving(true)
    setError(null)
    try {
      const id = await savePublikace(toInput(d), d.id, person)
      const costsChanged = JSON.stringify(d.costs) !== JSON.stringify(draft.costs)
      if (withMoney && costsChanged) await saveCosts(id, { brand: brand!, performance: performance!, indirect: indirect!, note: d.costs.note }, person)
      toast(d.id ? 'Publikace uložena' : 'Publikace přidána')
      onClose()
    } catch (e) {
      setError(`Uložení se nepovedlo: ${(e as Error).message}`)
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!d.id || !(await ask(`Opravdu smazat „${d.name}“?`, { ok: 'Smazat', danger: true }))) return
    try {
      await deletePublikace(d.id, withMoney)
      toast('Publikace smazána')
      onClose()
    } catch (e) {
      setError(`Smazání se nepovedlo: ${(e as Error).message}`)
    }
  }

  const copyLink = async () => {
    const url = new URL(location.href)
    url.searchParams.set('open', `p:${d.id}`)
    try {
      await navigator.clipboard.writeText(url.toString())
      toast('Odkaz zkopírován')
    } catch {
      toast('Odkaz se nepodařilo zkopírovat, zkopíruj adresu z prohlížeče.', 'error')
    }
  }

  const status = d.dateFrom && d.dateTo ? statusOf(d, today) : null
  const meta = [personLine('Vytvořil(a)', d.createdBy, d.createdAt), personLine('Upravil(a)', d.updatedBy, d.updatedAt)].filter(Boolean)
  const total = (brand ?? 0) + (performance ?? 0)

  return (
    <Sheet
      title={<span className="inline-flex items-center gap-1.5">{d.id ? 'Upravit publikaci' : 'Nová publikace'} <HelpDot text={HELP.publikace} label="Co je publikace" /></span>}
      subtitle={status && d.id ? <span className="flex items-center gap-2"><StatusPill status={status} /> {formatRange(d.dateFrom, d.dateTo)}</span> : undefined}
      onClose={close}
      footer={
        <>
          {d.id && (
            <>
              <Button variant="danger" onClick={remove}><Trash2 className="size-4" /> Smazat</Button>
              <Button variant="ghost" onClick={() => onDuplicate({ ...d, id: null, ready: false, costs: costDraft(NO_COSTS), createdAt: undefined, createdBy: undefined, updatedAt: undefined, updatedBy: undefined })}>
                <Copy className="size-4" /> Duplikovat
              </Button>
              {!isDemo && <Button variant="ghost" onClick={copyLink} title="Zkopírovat odkaz na tuto publikaci" aria-label="Zkopírovat odkaz"><Link2 className="size-4" /></Button>}
            </>
          )}
          <span className="flex-1" />
          <Button onClick={close}>Zrušit</Button>
          <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Ukládám…' : 'Uložit'}</Button>
        </>
      }
    >
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), void save())}>
        <Field label="Název" required>
          <input className={inputClass} value={d.name} maxLength={MAX_NAME} onChange={(e) => set('name', e.target.value)} placeholder="např. Newsletter – Valentýn pro páry" autoFocus={!d.id} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Od" required>
            <input type="date" className={inputClass} value={d.dateFrom} onChange={(e) => setD((x) => ({ ...x, dateFrom: e.target.value, dateTo: !x.dateTo || x.dateTo < e.target.value ? e.target.value : x.dateTo }))} />
          </Field>
          <Field label="Do" required>
            <input type="date" className={inputClass} value={d.dateTo} min={d.dateFrom} onChange={(e) => set('dateTo', e.target.value)} />
          </Field>
        </div>
        <Field label="Kanály" required group hint={<>{HELP.kampan} {HELP.vyznamnyDen}</>}>
          <ChannelPicker groups={lists.channelGroups} value={d.channels} onChange={(v) => set('channels', v)} />
        </Field>
        <Field label="Domény" group hint="Klikni na název značky pro výběr všech jejích zemí.">
          <DomainPicker all={lists.domains} value={d.domains} onChange={(v) => set('domains', v)} />
        </Field>
        <Field label="Prodejny" group hint="Jen když se publikace týká kamenných prodejen (plakát, akce na prodejně, event).">
          <StorePicker all={lists.stores} value={d.stores} onChange={(v) => set('stores', v)} />
        </Field>
        <Field label="Popis / poznámky">
          <textarea className={`${inputClass} min-h-28`} value={d.description} onChange={(e) => set('description', e.target.value)} placeholder="Co, pro koho, dárek nebo benefit, kupon, produkty, claim…" />
        </Field>
        <LinkFields links={d.links} onChange={setLink} />
        {withMoney && (
          <fieldset className="space-y-3 rounded-xl bg-raised p-3">
            <legend className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">Náklady bez DPH</legend>
            <p className="text-xs text-muted">Vidí je jen lidé ze seznamu pro peníze (Nastavení). Ostatním se tahle část neukazuje.</p>
            <div className="grid grid-cols-3 gap-2">
              {([['brand', 'Brand'], ['performance', 'Performance'], ['indirect', 'Z toho vedlejší']] as const).map(([k, label]) => (
                <label key={k} className="block">
                  <span className="mb-1 block text-[13px] text-muted">{label}</span>
                  <input className={`${inputClass} tabular-nums`} inputMode="numeric" value={d.costs[k]} onChange={(e) => setCost(k, e.target.value)} placeholder="Kč" />
                </label>
              ))}
            </div>
            <label className="block">
              <span className="mb-1 block text-[13px] text-muted">Za co</span>
              <input className={inputClass} value={d.costs.note} onChange={(e) => setCost('note', e.target.value)} placeholder="PPC, výroba videa, influenceři…" />
            </label>
            {total > 0 && <p className="text-xs text-muted">Celkem {money(total)}{indirect ? `, z toho vedlejší ${money(indirect)}` : ''}.</p>}
          </fieldset>
        )}
        <label className="flex cursor-pointer items-center gap-3 rounded-xl p-3 ring-1 ring-line hover:bg-raised/60">
          <input type="checkbox" className="size-4 accent-accent" checked={d.ready} onChange={(e) => set('ready', e.target.checked)} />
          <span className="flex-1 text-sm">
            <span className="block font-semibold text-ink">Vše připraveno</span>
            <span className="block text-xs text-muted">Texty, grafika i nastavení jsou hotové. Před startem pak stav ukazuje „Ke spuštění“.</span>
          </span>
          {status && <StatusPill status={status} />}
        </label>
        {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
        {meta.length > 0 && <p className="text-xs text-faint">{meta.join(' · ')}</p>}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  )
}
