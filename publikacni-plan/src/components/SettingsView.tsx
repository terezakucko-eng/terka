import { ExternalLink, FileSpreadsheet, Plus, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { isAllowedEmail, isDemo } from '../config'
import { PLAN_SHEET_URL, readSheetPlan } from '../data/planSheet'
import { importPlan, type ImportInfo, saveFinanceAccess, saveLists, saveTracking, useImportInfo } from '../data/store'
import { SheetsGate } from '../google/SheetsGate'
import { hue } from '../lib/colors'
import { type SheetImport } from '../lib/importSheet'
import {
  CAMPAIGN_GROUP, canSeeMoney, type ChannelGroup, type ChannelTracking, type FinanceAccess, isMoneyAdmin, type Lists, normalizeAccess, type Person, SIGNIFICANT_DAY,
} from '../lib/model'
import { Button, inputClass, useConfirm, useToast } from './ui'

function Card({ title, children, description }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-5 ring-1 ring-line sm:p-6">
      <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
      {description && <div className="mt-1 max-w-prose text-sm text-muted">{description}</div>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

function ListEditor({ label, items, locked = [], onChange }: { label: ReactNode; items: string[]; locked?: string[]; onChange: (v: string[]) => void }) {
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
        <input className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Přidat…" aria-label={typeof label === 'string' ? `Přidat: ${label}` : 'Přidat'} />
        <Button type="submit" disabled={!value.trim()}><Plus className="size-4" /> Přidat</Button>
      </form>
    </div>
  )
}

/** Channels in their groups; a channel belongs to one group, so adding it to another moves it. An emptied group disappears. */
function ChannelGroupsEditor({ groups, onChange }: { groups: ChannelGroup[]; onChange: (g: ChannelGroup[]) => void }) {
  const [name, setName] = useState('')
  const setGroup = (i: number, channels: string[]) => {
    const added = channels.filter((c) => !groups[i].channels.includes(c))
    onChange(groups
      .map((g, j) => (j === i ? { ...g, channels } : { ...g, channels: g.channels.filter((c) => !added.includes(c)) }))
      .filter((g) => g.channels.length > 0 || g.name === groups[i].name))
  }
  const addGroup = () => {
    const n = name.trim()
    if (n && !groups.some((g) => g.name.toLowerCase() === n.toLowerCase())) onChange([...groups, { name: n, channels: [] }])
    setName('')
  }
  return (
    <div className="space-y-4">
      {groups.map((g, i) => (
        <ListEditor key={g.name} label={`Kanály – ${g.name}`} items={g.channels} locked={[SIGNIFICANT_DAY]} onChange={(channels) => setGroup(i, channels)} />
      ))}
      <form className="flex max-w-md gap-2" onSubmit={(e) => (e.preventDefault(), addGroup())}>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nová skupina kanálů…" aria-label="Nová skupina kanálů" />
        <Button type="submit" disabled={!name.trim()}><Plus className="size-4" /> Skupina</Button>
      </form>
    </div>
  )
}

const cleanLists = (l: Lists): Lists => {
  const channelGroups = l.channelGroups.filter((g) => g.channels.length > 0)
  return { ...l, channelGroups, channels: channelGroups.flatMap((g) => g.channels) }
}

function ListsCard({ lists }: { lists: Lists }) {
  const toast = useToast()
  const [draft, setDraft] = useState<Lists>(lists)
  const [saving, setSaving] = useState(false)
  const next = cleanLists(draft)
  const dirty = JSON.stringify(next) !== JSON.stringify(lists)
  const save = async () => {
    setSaving(true)
    try {
      await saveLists(next)
      toast('Seznamy uloženy')
    } catch (e) {
      toast(`Uložení se nepovedlo: ${(e as Error).message}`, 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Card
      title="Seznamy"
      description={<>Co se nabízí ve formuláři a ve filtrech. Odebraná položka u starších publikací zůstane, jen ji nepůjde vybrat znovu. Kanály ze skupiny „{CAMPAIGN_GROUP}“ jsou v kalendáři jako pruh nad ostatním plánem.</>}
    >
      <div className="space-y-5">
        <ChannelGroupsEditor groups={draft.channelGroups} onChange={(channelGroups) => setDraft({ ...draft, channelGroups })} />
        <ListEditor label="Domény (značka + země, např. „Kondomshop CZ“)" items={draft.domains} onChange={(domains) => setDraft({ ...draft, domains })} />
        <ListEditor label="Prodejny" items={draft.stores} onChange={(stores) => setDraft({ ...draft, stores })} />
      </div>
      <div className="mt-5 flex gap-2">
        <Button variant="primary" disabled={!dirty || saving} onClick={save}>Uložit seznamy</Button>
        {dirty && <Button onClick={() => setDraft(lists)}>Vrátit změny</Button>}
      </div>
    </Card>
  )
}

/** What each paid medium tracks and which documents to ask the supplier for once a publication ends. */
function TrackingCard({ tracking, channels }: { tracking: ChannelTracking[]; channels: string[] }) {
  const toast = useToast()
  const [draft, setDraft] = useState(tracking)
  const [pick, setPick] = useState('')
  const [saving, setSaving] = useState(false)
  const dirty = JSON.stringify(draft) !== JSON.stringify(tracking)
  const free = channels.filter((c) => c !== SIGNIFICANT_DAY && !draft.some((t) => t.channel === c))
  const setOne = (i: number, patch: Partial<ChannelTracking>) => setDraft(draft.map((t, j) => (j === i ? { ...t, ...patch } : t)))
  const add = () => {
    if (pick && free.includes(pick)) setDraft([...draft, { channel: pick, metrics: [], documents: '' }])
    setPick('')
  }
  const save = async () => {
    setSaving(true)
    try {
      await saveTracking(draft)
      toast('Uloženo')
    } catch (e) {
      toast(`Uložení se nepovedlo: ${(e as Error).message}`, 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Card
      title="Co sledujeme"
      description={
        <>
          U placených médií zapiš, co sledujeme a jaké podklady si po skončení vyžádat od dodavatele. Publikace s těmito kanály pak mají
          ve formuláři plán a skutečnost a po skončení se ukážou v přehledu „Čeká na podklady“ vedle kalendáře. Peníze (cena za bod, cena
          za tisíc) sem nepiš, patří do nákladů.
        </>
      }
    >
      <div className="space-y-4">
        {draft.map((t, i) => (
          <div key={t.channel} className="space-y-3 rounded-xl p-3 ring-1 ring-line">
            <div className="flex items-center gap-2">
              <span className="size-2 shrink-0 rounded-full" style={{ background: hue(t.channel) }} aria-hidden />
              <h3 className="flex-1 text-sm font-semibold text-ink">{t.channel}</h3>
              <Button variant="ghost" onClick={() => setDraft(draft.filter((_, j) => j !== i))}><X className="size-4" aria-hidden /> Nesledovat</Button>
            </div>
            <ListEditor label="Metriky" items={t.metrics} onChange={(metrics) => setOne(i, { metrics })} />
            <label className="block max-w-prose">
              <span className="mb-2 block text-xs font-semibold tracking-wide text-muted uppercase">Jaké podklady si vyžádat</span>
              <textarea
                className={`${inputClass} min-h-20`}
                value={t.documents}
                onChange={(e) => setOne(i, { documents: e.target.value })}
                placeholder="např. post-buy vyhodnocení, potvrzení o odvysílání, fotodokumentace"
              />
            </label>
          </div>
        ))}
        {draft.length === 0 && <p className="text-sm text-muted">Zatím se nesleduje žádný kanál.</p>}
        {free.length > 0 && (
          <form className="flex max-w-md gap-2" onSubmit={(e) => (e.preventDefault(), add())}>
            <select className={inputClass} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Kanál, který začneme sledovat">
              <option value="">Sledovat další kanál…</option>
              {free.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <Button type="submit" disabled={!pick}><Plus className="size-4" /> Přidat</Button>
          </form>
        )}
      </div>
      <div className="mt-5 flex gap-2">
        <Button variant="primary" disabled={!dirty || saving} onClick={save}>Uložit</Button>
        {dirty && <Button onClick={() => setDraft(tracking)}>Vrátit změny</Button>}
      </div>
    </Card>
  )
}

/** Who sees the costs. Only money admins get this card. */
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
    <Card title="Kdo vidí peníze" description="Náklady publikací vidí a zapisují jen lidé z tohoto seznamu, ostatní z firmy ne. Jen oni vidí i Avengers. Zapiš firemní e-mail, kterým se člověk do appky přihlašuje.">
      <div className="space-y-5">
        <ListEditor label="Vidí a zapisují náklady" items={draft.viewers} onChange={(viewers) => setDraft({ ...draft, viewers })} />
        <ListEditor label="Správci (navíc spravují tento seznam)" items={draft.admins} locked={[person.email.toLowerCase()]} onChange={(admins) => setDraft({ ...draft, admins })} />
      </div>
      {foreign.length > 0 && !isDemo && <p className="mt-3 text-sm text-warn">Tyhle adresy se do appky nepřihlásí, nejsou firemní: {foreign.join(', ')}</p>}
      <div className="mt-5 flex gap-2">
        <Button variant="primary" disabled={!dirty || saving} onClick={save}>Uložit přístup</Button>
        {dirty && <Button onClick={() => setDraft(access)}>Vrátit změny</Button>}
      </div>
    </Card>
  )
}

const dateTime = (ms: number) => new Date(ms).toLocaleString('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' })

const count = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`

function lastImport(info: ImportInfo): string {
  return `Naposledy ${dateTime(info.at)} (${info.by}): ${count(info.saved, 'publikace', 'publikace', 'publikací')}${info.costs ? `, náklady u ${info.costs}` : ''}.`
}

/** Reads the spreadsheet, shows what would move, and moves it after a confirmation. */
function ImportCard({ person, withMoney }: { person: Person; withMoney: boolean }) {
  const toast = useToast()
  const ask = useConfirm()
  const info = useImportInfo(true)
  const [read, setRead] = useState<SheetImport | null>(null)
  const [busy, setBusy] = useState<'cteni' | 'prenos' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fromAkce = read?.items.filter((i) => i.tab === 'Akce').length ?? 0
  const withCosts = read?.items.filter((i) => i.costs).length ?? 0

  const load = async () => {
    setBusy('cteni')
    setError(null)
    try {
      setRead(await readSheetPlan())
    } catch (e) {
      setError(`Tabulku se nepodařilo přečíst: ${(e as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  const move = async () => {
    if (!read) return
    const sure = await ask(
      info
        ? 'Plán už se jednou přenesl. Přenést ho znovu? Co se mezitím v appce zapsalo nebo změnilo, nahradí stav z tabulky.'
        : 'Přenést plán z tabulky do appky? Publikace, které v tabulce nejsou, se z appky smažou.',
      { ok: 'Přenést', danger: !!info },
    )
    if (!sure) return
    setBusy('prenos')
    setError(null)
    try {
      const r = await importPlan(read, person, withMoney)
      toast(`Přeneseno ${count(r.saved, 'publikace', 'publikace', 'publikací')}${r.removed ? `, smazáno ${r.removed} starých` : ''}.`)
      setRead(null)
    } catch (e) {
      setError(`Přenos se nepovedl: ${(e as Error).message}. Nic se neztratilo, tabulka zůstala, jak byla. Zkus to znovu.`)
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card
      title="Přenést plán z tabulky"
      description={
        <>
          Jednorázově přenese Google Tabulku „Publikační plán“ do appky: řádky z listu Publikace jako publikace a řádky z listu Akce taky jako
          publikace, s kanálem podle typu (Hlavní kampaň, Vendor, Významný den…). Dárek a informace z akce se přepíšou do popisu.
          {withMoney ? ' Náklady z listu Akce se uloží k publikaci a uvidí je jen seznam pro peníze.' : ' Náklady přenese jen někdo ze seznamu pro peníze.'}
          {' '}Tabulka zůstane beze změny jako archiv.
        </>
      }
    >
      {info && <p className="mb-3 text-sm text-ink">{lastImport(info)}</p>}
      <SheetsGate email={person.email} what="Pro přenos si appka jednou přečte Google Tabulku s plánem.">
        {read ? (
          <div className="space-y-3">
            <p className="text-sm text-ink">
              V tabulce je {count(read.items.length - fromAkce, 'publikace', 'publikace', 'publikací')} a {count(fromAkce, 'akce', 'akce', 'akcí')}.
              {withMoney && withCosts > 0 && <> Náklady má {count(withCosts, 'akce', 'akce', 'akcí')}.</>}
            </p>
            {read.problems.length > 0 && (
              <div className="rounded-xl bg-warn/10 px-3 py-2 text-sm text-ink">
                <p className="font-semibold">Tyhle řádky se nepřenesou nebo ne úplně, opravte je v tabulce a načtěte ji znovu:</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {read.problems.map((p, i) => (
                    <li key={i}>{p.tab}{p.row ? `, řádek ${p.row}` : ''}{p.name ? ` (${p.name})` : ''}: {p.text}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={move} disabled={busy !== null}>{busy === 'prenos' ? 'Přenáším…' : 'Přenést do appky'}</Button>
              <Button onClick={load} disabled={busy !== null}>Načíst znovu</Button>
              <Button variant="ghost" onClick={() => setRead(null)} disabled={busy !== null}>Zrušit</Button>
            </div>
          </div>
        ) : (
          <Button variant="primary" onClick={load} disabled={busy !== null}><FileSpreadsheet className="size-4" /> {busy === 'cteni' ? 'Čtu tabulku…' : 'Načíst tabulku'}</Button>
        )}
      </SheetsGate>
      {error && <p className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
      <a href={PLAN_SHEET_URL} target="_blank" rel="noreferrer noopener" className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
        Otevřít tabulku (archiv) <ExternalLink className="size-3.5" aria-hidden />
      </a>
    </Card>
  )
}

interface Props {
  lists: Lists
  tracking: ChannelTracking[]
  person: Person
  /** Who may see money; null while it loads. */
  access: FinanceAccess | null
}

export function SettingsView({ lists, tracking, person, access }: Props) {
  const admin = isMoneyAdmin(access, person.email)
  const withMoney = canSeeMoney(access, person.email)
  // Until somebody runs the money list, anyone in the team may move the plan; afterwards its admins.
  const mayImport = !isDemo && !!access && (admin || access.admins.length === 0)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      {mayImport && <ImportCard person={person} withMoney={withMoney} />}
      {/* The draft starts from the saved lists; a save elsewhere re-reads them. */}
      <ListsCard key={JSON.stringify(lists)} lists={lists} />
      <TrackingCard key={JSON.stringify(tracking)} tracking={tracking} channels={lists.channels} />
      {admin && access && <AccessCard key={JSON.stringify(access)} access={access} person={person} />}
    </div>
  )
}
