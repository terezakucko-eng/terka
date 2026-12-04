import { Download, ExternalLink, Pencil, Plus, Sheet, Trash2, Upload, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { isAllowedEmail, isDemo } from '../config'
import { createMissing, readEverything, readOldApp, saveFinanceAccess, saveLists, saveTemplates, useExportState } from '../data/store'
import { hue } from '../lib/colors'
import { download } from '../lib/csv'
import { exportCounts } from '../lib/exportState'
import { type FinanceAccess, isFinanceAdmin, normalizeAccess } from '../lib/finance'
import { significantDayId, significantDays } from '../lib/holidays'
import { type Migrated, migrateCampaign, migrateYearly, type OldCampaign, type OldYearDoc, unknownDomains } from '../lib/migrate'
import { type Akce, type AkceInput, DEFAULT_TEMPLATES, type Lists, type Person, type PublikaceInput, SIGNIFICANT_DAY, type Template, uniq } from '../lib/model'
import { groupByTeam, newTemplateId, templateSummary } from '../lib/templates'
import { TemplateModal } from './TemplateModal'
import { Button, inputClass, useConfirm, useToast } from './ui'

function Card({ title, children, description }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-5 ring-1 ring-line sm:p-6">
      <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
      {description && <p className="mt-1 max-w-prose text-sm text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function ListEditor({ label, items, locked = [], onChange }: { label: string; items: string[]; locked?: string[]; onChange: (v: string[]) => void }) {
  const [value, setValue] = useState('')
  const add = () => {
    const v = value.trim().replace(/,/g, ' ')
    if (v && !items.includes(v)) onChange([...items, v])
    setValue('')
  }
  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{label} <span className="font-medium text-faint">{items.length}</span></h3>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <span key={it} className="inline-flex items-center gap-1 rounded-full bg-raised py-1 pr-1 pl-2.5 text-xs font-medium text-ink">
            {it}
            {!locked.includes(it) && (
              <button type="button" onClick={() => onChange(items.filter((x) => x !== it))} className="rounded-full p-0.5 text-faint hover:bg-line hover:text-ink" aria-label={`Odebrat ${it}`}>
                <X className="size-3" />
              </button>
            )}
          </span>
        ))}
      </div>
      <form className="mt-2 flex max-w-md gap-2" onSubmit={(e) => (e.preventDefault(), add())}>
        <input className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Přidat…" />
        <Button type="submit" disabled={!value.trim()}><Plus className="size-4" /> Přidat</Button>
      </form>
    </div>
  )
}

/** Who sees costs, results and the dashboard. Only finance admins get this card. */
function AccessCard({ access, person }: { access: FinanceAccess; person: Person }) {
  const toast = useToast()
  const [draft, setDraft] = useState(access)
  const [saving, setSaving] = useState(false)
  const next = normalizeAccess(draft)
  const dirty = JSON.stringify(next) !== JSON.stringify(access)
  const foreign = [...next.admins, ...next.viewers].filter((e) => !isAllowedEmail(e))
  const save = async () => {
    setSaving(true)
    try {
      await saveFinanceAccess(next)
      toast('Přístup uložen')
    } catch (e) {
      toast(`Uložení se nepovedlo: ${(e as Error).message}`, 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Card title="Kdo vidí peníze" description="Náklady a výsledky kampaní i dashboard vidí jen lidé z tohoto seznamu, ostatní z firmy ne. Zapiš firemní e-mail, kterým se člověk do appky přihlašuje.">
      <div className="space-y-5">
        <ListEditor label="Vidí a zapisují náklady a výsledky" items={draft.viewers} onChange={(viewers) => setDraft({ ...draft, viewers })} />
        <ListEditor label="Správci (navíc spravují tento seznam, data dashboardu a export do tabulky)" items={draft.admins} locked={[person.email.toLowerCase()]} onChange={(admins) => setDraft({ ...draft, admins })} />
      </div>
      {foreign.length > 0 && <p className="mt-3 text-sm text-warn">Tyhle adresy se do appky nepřihlásí, nejsou firemní: {foreign.join(', ')}</p>}
      <div className="mt-5 flex gap-2">
        <Button variant="primary" disabled={!dirty || saving} onClick={save}>Uložit přístup</Button>
        {dirty && <Button onClick={() => setDraft(access)}>Vrátit změny</Button>}
      </div>
    </Card>
  )
}

const dateTime = (ms: number) => new Date(ms).toLocaleString('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' })

/** The plan copied into a Google spreadsheet twice a day; admins see how it went and can run it now. */
/** The job that exports the plan; starting it by hand needs access to the repository on GitHub. */
const EXPORT_JOB_URL = 'https://github.com/terezakucko-eng/terka/actions/workflows/export-publikacni-plan.yml'

const cardLink = 'inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-sm font-semibold text-accent hover:bg-accent-soft'

function ExportCard() {
  const state = useExportState(true)
  const last = state?.last ?? null
  return (
    <Card title="Export do Google tabulky" description="Akce a publikace se každý den kolem 6:00 a 13:00 přepíšou do Google tabulky. Čtou je z ní nástroje, které se do appky přihlásit neumí. Náklady a výsledky se neexportují.">
      {state === null ? <p className="text-sm text-muted">Načítám…</p> : (
        <>
          {!state.sheet && <p className="text-sm text-warn">Tabulka zatím není nastavená, export nemá kam zapisovat.</p>}
          {last === null
            ? <p className="text-sm text-muted">Export zatím neproběhl.</p>
            : last.ok
              ? <p className="text-sm text-ink">Poslední export {dateTime(last.at)}: {exportCounts(last)} <span className="text-muted">({last.trigger === 'manual' ? `ručně${last.by ? `, ${last.by}` : ''}` : 'automaticky'})</span></p>
              : <p className="text-sm text-warn">Poslední export {dateTime(last.at)} se nepovedl: {last.error || 'neznámá chyba'}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-1">
            {state.sheet && (
              <a href={state.sheet} target="_blank" rel="noreferrer" className={cardLink}>
                <Sheet className="size-4" /> Otevřít tabulku <ExternalLink className="size-3.5" />
              </a>
            )}
            <a href={EXPORT_JOB_URL} target="_blank" rel="noreferrer" className={cardLink}>
              Spustit ručně na GitHubu <ExternalLink className="size-3.5" />
            </a>
          </div>
          <p className="mt-1 text-xs text-muted">Ruční spuštění je tlačítko „Run workflow“ a potřebuje přístup do repozitáře na GitHubu.</p>
        </>
      )}
    </Card>
  )
}

interface Preview {
  publikace: Migrated<PublikaceInput>[]
  akce: Migrated<AkceInput>[]
  skipped: number
  unknown: string[]
}

interface Props {
  lists: Lists
  templates: Template[]
  akce: Akce[]
  person: Person
  year: number
  /** Who may see money; null while it loads. */
  access: FinanceAccess | null
  /** This person sees costs and results, so the backup includes them. */
  money: boolean
}

export function SettingsView({ lists, templates, akce, person, year, access, money }: Props) {
  const toast = useToast()
  const ask = useConfirm()
  const [editing, setEditing] = useState<{ template: Template; isNew: boolean; key: number } | null>(null)
  const [draft, setDraft] = useState<Lists>(lists)
  const [savingLists, setSavingLists] = useState(false)
  const [daysYear, setDaysYear] = useState(Math.max(year, new Date().getFullYear() + 1))
  const [busy, setBusy] = useState<string | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const listsDirty = JSON.stringify(draft) !== JSON.stringify(lists)

  const run = async (label: string, job: () => Promise<void>) => {
    setBusy(label)
    try {
      await job()
    } catch (e) {
      toast(`${label} se nepovedlo: ${(e as Error).message}`, 'error')
    } finally {
      setBusy(null)
    }
  }

  const newDays = significantDays(daysYear).filter((n) => !akce.some((a) => a.type === SIGNIFICANT_DAY && a.name === n.name && a.dateFrom === n.dateFrom))

  const addDays = () => run('Přidání významných dnů', async () => {
    const items = newDays.map((d) => ({ id: significantDayId(d), data: d }))
    const n = await createMissing('akce', items, person)
    toast(`Přidáno ${n} významných dnů pro rok ${daysYear}`)
  })

  const loadOld = () => run('Načtení staré appky', async () => {
    const old = await readOldApp()
    const migrated = (old.campaigns as OldCampaign[]).map(migrateCampaign)
    setPreview({
      publikace: migrated.filter((m): m is Migrated<PublikaceInput> => m !== null),
      akce: migrateYearly(old.yearly as Record<string, OldYearDoc>),
      skipped: migrated.filter((m) => m === null).length,
      unknown: unknownDomains(old.campaigns as OldCampaign[]),
    })
  })

  const importOld = () => run('Import', async () => {
    if (!preview) return
    const a = await createMissing('akce', preview.akce, person)
    const p = await createMissing('publikace', preview.publikace, person)
    toast(`Importováno: ${p} publikací a ${a} akcí (už importované se přeskočily).`)
    setPreview(null)
  })

  const blankTemplate = (): Template => ({ id: newTemplateId(), name: '', team: '', channels: [], domains: [], stores: [], days: 1, description: '' })

  const storeTemplate = async (t: Template) => {
    await saveTemplates(templates.some((x) => x.id === t.id) ? templates.map((x) => (x.id === t.id ? t : x)) : [...templates, t])
    toast(`Šablona „${t.name}“ uložena`)
  }

  const removeTemplate = (t: Template) => run('Smazání šablony', async () => {
    if (!(await ask(`Smazat šablonu „${t.name}“? Už vytvořených publikací se to nedotkne.`, { ok: 'Smazat', danger: true }))) return
    await saveTemplates(templates.filter((x) => x.id !== t.id))
    toast('Šablona smazána')
  })

  const restoreTemplates = () => run('Obnovení šablon', async () => {
    if (templates.length > 0 && !(await ask('Nahradit všechny šablony výchozí sadou? Vlastní šablony a úpravy týmu se smažou.', { ok: 'Nahradit', danger: true }))) return
    await saveTemplates(DEFAULT_TEMPLATES)
    toast('Výchozí šablony obnoveny')
  })

  const backup = () => run('Záloha', async () => {
    if (isDemo) return toast('V ukázce se soubory nestahují, v ostré verzi ano.')
    const data = await readEverything(money)
    download(`publikacni-plan-zaloha-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1), 'application/json')
  })

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
      <div className="space-y-5 lg:col-span-2">
        <Card title="Seznamy" description="Co se nabízí ve formulářích. Odebraná položka u starších záznamů zůstane, jen ji nepůjde vybrat znovu.">
          <div className="space-y-5">
            <ListEditor label="Domény (značka + země, např. „Kondomshop CZ“)" items={draft.domains} onChange={(domains) => setDraft({ ...draft, domains })} />
            <ListEditor label="Kanály" items={draft.channels} onChange={(channels) => setDraft({ ...draft, channels })} />
            <ListEditor label="Prodejny" items={draft.stores} onChange={(stores) => setDraft({ ...draft, stores })} />
            <ListEditor label="Typy akcí v ročním plánu" items={draft.akceTypes} locked={[SIGNIFICANT_DAY]} onChange={(akceTypes) => setDraft({ ...draft, akceTypes })} />
          </div>
          <div className="mt-5 flex gap-2">
            <Button variant="primary" disabled={!listsDirty || savingLists} onClick={async () => {
              setSavingLists(true)
              try {
                await saveLists(draft)
                toast('Seznamy uloženy')
              } catch (e) {
                toast(`Uložení se nepovedlo: ${(e as Error).message}`, 'error')
              } finally {
                setSavingLists(false)
              }
            }}>
              Uložit seznamy
            </Button>
            {listsDirty && <Button onClick={() => setDraft(lists)}>Vrátit změny</Button>}
          </div>
        </Card>
      </div>

      <div className="lg:col-span-2">
        <Card
          title="Šablony publikací"
          description="Co který tým zadává pořád stejně: kanály, domény, prodejny a délka. V nové publikaci se šablona vybere jedním kliknutím a appka si u každého pamatuje tu naposledy použitou. Šablonu jde uložit i přímo z formuláře publikace."
        >
          <div className="space-y-4">
            {groupByTeam(templates).map(([team, ts]) => (
              <div key={team}>
                <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">{team || 'Ostatní'}</h3>
                <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
                  {ts.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 px-3 py-2">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: hue(t.channels[0] ?? '') }} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-ink">{t.name}</span>
                        <span className="block truncate text-xs text-muted">{templateSummary(t, lists)}</span>
                      </span>
                      <Button variant="ghost" className="px-2" onClick={() => setEditing({ template: t, isNew: false, key: Date.now() })} aria-label={`Upravit šablonu ${t.name}`}><Pencil className="size-4" /></Button>
                      <Button variant="ghost" className="px-2" onClick={() => removeTemplate(t)} disabled={!!busy} aria-label={`Smazat šablonu ${t.name}`}><Trash2 className="size-4" /></Button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {templates.length === 0 && <p className="text-sm text-muted">Žádné šablony. Přidej vlastní, nebo obnov výchozí sadu.</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => setEditing({ template: blankTemplate(), isNew: true, key: Date.now() })}><Plus className="size-4" /> Nová šablona</Button>
              <Button onClick={restoreTemplates} disabled={!!busy}>Obnovit výchozí šablony</Button>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Významné dny" description="Doplní do ročního plánu svátky a dny, kolem kterých plánujete (Valentýn, Den matek podle zemí, Black Friday…). Data se dopočítají pro zvolený rok; co už v plánu je, se nepřidá znovu.">
        <div className="flex flex-wrap items-center gap-2">
          <select className={inputClass} style={{ width: '7rem' }} value={daysYear} onChange={(e) => setDaysYear(Number(e.target.value))}>
            {[0, 1, 2].map((i) => new Date().getFullYear() + i).map((y) => <option key={y}>{y}</option>)}
          </select>
          <Button variant="primary" disabled={!!busy || newDays.length === 0} onClick={addDays}>
            {newDays.length === 0 ? 'Vše už v plánu je' : `Přidat ${newDays.length} dnů`}
          </Button>
        </div>
      </Card>

      <Card title="Záloha" description={money ? 'Všechny akce, publikace, nastavení a náklady s výsledky v jednom souboru.' : 'Všechny akce, publikace a nastavení v jednom souboru.'}>
        <Button onClick={backup} disabled={!!busy}><Download className="size-4" /> Stáhnout zálohu (JSON)</Button>
      </Card>

      {access && isFinanceAdmin(access, person.email) && (
        <div className="lg:col-span-2">
          <AccessCard key={JSON.stringify(access)} access={access} person={person} />
        </div>
      )}

      {/* the preview build has no server to export from */}
      {!isDemo && access && isFinanceAdmin(access, person.email) && (
        <div className="lg:col-span-2">
          <ExportCard />
        </div>
      )}

      <div className="lg:col-span-2">
        <Card
          title="Import ze staré appky"
          description="Načte kampaně a roční plán z rs-publikacni-plan.netlify.app a převede je sem: sjednotí zápisy domén a kanálů a vyhodí zdvojené záznamy. Import jde pustit opakovaně, co už tu je, nepřepíše."
        >
          {!preview ? (
            <Button onClick={loadOld} disabled={!!busy}><Upload className="size-4" /> {busy === 'Načtení staré appky' ? 'Načítám…' : 'Načíst data ze staré appky'}</Button>
          ) : (
            <div className="space-y-3">
              <ul className="list-inside list-disc space-y-0.5 text-sm text-ink">
                <li><strong>{preview.publikace.length}</strong> publikací (kampaní z kalendáře)</li>
                <li><strong>{preview.akce.length}</strong> položek ročního plánu, z toho {preview.akce.filter((a) => a.data.type === SIGNIFICANT_DAY).length} významných dnů</li>
                {preview.skipped > 0 && <li className="text-warn">{preview.skipped} kampaní bez názvu nebo data přeskočím</li>}
                {preview.unknown.length > 0 && <li className="text-warn">Neznámé domény (u kampaní zůstanou bez nich): {preview.unknown.join(', ')}</li>}
              </ul>
              <div className="flex gap-2">
                <Button variant="primary" onClick={importOld} disabled={!!busy}>{busy === 'Import' ? 'Importuji…' : 'Importovat'}</Button>
                <Button onClick={() => setPreview(null)} disabled={!!busy}>Zrušit</Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      {editing && (
        <TemplateModal
          key={editing.key}
          template={editing.template}
          isNew={editing.isNew}
          lists={lists}
          teams={uniq(templates.map((t) => t.team).filter(Boolean))}
          onSave={storeTemplate}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}
