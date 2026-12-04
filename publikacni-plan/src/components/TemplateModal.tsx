import { useState } from 'react'
import type { Lists, Template } from '../lib/model'
import { daysLabel } from '../lib/templates'
import { ChannelPicker, DomainPicker, StorePicker } from './pickers'
import { Button, Field, inputClass, Sheet, useConfirm } from './ui'

interface Props {
  template: Template
  isNew: boolean
  lists: Lists
  teams: string[]
  onSave: (t: Template) => Promise<void>
  onClose: () => void
}

/** Editor of one preset of the publication form. */
export function TemplateModal({ template, isNew, lists, teams, onSave, onClose }: Props) {
  const [t, setT] = useState<Template>(template)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ask = useConfirm()
  const set = <K extends keyof Template>(k: K, v: Template[K]) => setT((x) => ({ ...x, [k]: v }))
  const dirty = JSON.stringify(t) !== JSON.stringify(template)

  const close = async () => {
    if (!dirty || (await ask('Zavřít bez uložení změn?', { ok: 'Zavřít' }))) onClose()
  }

  const save = async () => {
    const problem = !t.name.trim() ? 'Vyplň název šablony.' : t.channels.length === 0 ? 'Vyber aspoň jeden kanál.' : null
    if (problem) return setError(problem)
    setSaving(true)
    setError(null)
    try {
      await onSave({ ...t, name: t.name.trim(), team: t.team.trim(), days: Math.min(366, Math.max(1, Math.round(t.days) || 1)) })
      onClose()
    } catch (e) {
      setError(`Uložení se nepovedlo: ${(e as Error).message}`)
      setSaving(false)
    }
  }

  return (
    <Sheet
      title={isNew ? 'Nová šablona' : 'Šablona publikace'}
      subtitle="Co se v nové publikaci předvyplní jedním kliknutím."
      onClose={close}
      footer={
        <>
          <span className="flex-1" />
          <Button onClick={close}>Zrušit</Button>
          <Button variant="primary" onClick={save} disabled={saving}>{saving ? 'Ukládám…' : 'Uložit'}</Button>
        </>
      }
    >
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), void save())}>
        <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
          <Field label="Název" required>
            <input className={inputClass} value={t.name} onChange={(e) => set('name', e.target.value)} placeholder="např. Newsletter CZ + SK" autoFocus={isNew} />
          </Field>
          <Field label="Tým" hint="Seskupí šablony ve formuláři.">
            <input className={inputClass} value={t.team} onChange={(e) => set('team', e.target.value)} placeholder="CRM, Sociální sítě…" list="sablona-tymy-editor" />
            <datalist id="sablona-tymy-editor">{teams.map((x) => <option key={x} value={x} />)}</datalist>
          </Field>
        </div>
        <Field label="Kanály" required group>
          <ChannelPicker all={lists.channels} value={t.channels} onChange={(v) => set('channels', v)} />
        </Field>
        <Field label="Domény" group hint="Klikni na název značky pro výběr všech jejích zemí.">
          <DomainPicker all={lists.domains} value={t.domains} onChange={(v) => set('domains', v)} />
        </Field>
        <Field label="Prodejny" group hint="Jen když se šablona týká kamenných prodejen.">
          <StorePicker all={lists.stores} value={t.stores} onChange={(v) => set('stores', v)} />
        </Field>
        <Field label="Délka" hint={`Datum „do“ se nastaví na ${daysLabel(Math.max(1, Math.round(t.days) || 1))} od začátku. Jeden den = začíná i končí ve stejný den.`}>
          <span className="flex items-center gap-2">
            <input type="number" min={1} max={366} className={inputClass} style={{ width: '6rem' }} value={t.days} onChange={(e) => set('days', Number(e.target.value))} />
            <span className="text-sm text-muted">dní</span>
          </span>
        </Field>
        <Field label="Osnova popisu" hint="Zkopíruje se do pole Popis nové publikace, třeba jako seznam toho, co se má vyplnit.">
          <textarea className={`${inputClass} min-h-24`} value={t.description} onChange={(e) => set('description', e.target.value)} placeholder={'Předmět:\nSegment:\nKupon:'} />
        </Field>
        {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  )
}
