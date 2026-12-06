import { CalendarDays, CalendarHeart, ChevronDown, ExternalLink, FileSpreadsheet, LogOut, Monitor, Moon, Plus, Store, Sun, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { isDemo } from '../config'
import { logOut } from '../data/store'
import { hue } from '../lib/colors'
import { EMPTY_FILTERS, type Filters, groupState, isFiltered, toggleGroup } from '../lib/filters'
import { HELP } from '../lib/help'
import { brandsOf, type ChannelGroup, countriesOf, type Lists, type Person } from '../lib/model'
import { useTheme, type ThemePref } from '../lib/theme'
import { type View } from '../lib/urlState'
import { cx, Hint, LinkButton, toggle } from './ui'

/** The month and the year are one page with a switch; the plan itself is edited in the spreadsheet. */
const NAV: [View, string, typeof CalendarDays][] = [
  ['kalendar', 'Kalendář', CalendarDays],
]

interface Props {
  view: View
  onView: (v: View) => void
  lists: Lists
  filters: Filters
  onFilters: (f: Filters) => void
  showChannels: boolean
  brandCounts: Map<string, number>
  person: Person
  photo: string | null
  /** The spreadsheet with the plan, and its tabs on the first free row; missing in the preview. */
  sheet: { all?: string; publikace?: string; akce?: string }
  onNoSheet: () => void
  onClose?: () => void
}

export function Logo() {
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink shadow-sm">
      <CalendarHeart className="size-5" aria-hidden />
    </span>
  )
}

function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between px-2">
      <h3 className="text-[11px] font-bold tracking-[0.08em] text-faint uppercase">{children}</h3>
      {action}
    </div>
  )
}

/** A group's checkbox: ticked when the whole group is marked, a dash when part of it is. */
function GroupBox({ state, label, onChange }: { state: 'all' | 'some' | 'none'; label: string; onChange: () => void }) {
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (box.current) box.current.indeterminate = state === 'some'
  }, [state])
  return <input ref={box} type="checkbox" className="size-3.5 accent-accent" checked={state === 'all'} onChange={onChange} aria-label={label} />
}

const SMALL_ACTION = 'text-[11px] font-semibold text-accent hover:underline'

/**
 * Channels under their groups. A group's box marks or unmarks all its channels at once; the arrow shows them one by one.
 * „Označit vše“ marks every channel, so a few can then be left out; „Zrušit“ clears the choice (no choice shows everything).
 */
function ChannelFilter({ groups, all, picked, onChange }: { groups: ChannelGroup[]; all: string[]; picked: string[]; onChange: (next: string[]) => void }) {
  // A group that is marked only in part opens by itself, so the choice can be seen.
  const [open, setOpen] = useState<string[]>(() => groups.filter((g) => groupState(g.channels, picked) === 'some').map((g) => g.name))
  const everything = all.length > 0 && all.every((c) => picked.includes(c))
  return (
    <section>
      <SectionTitle action={
        <span className="flex items-center gap-3">
          {!everything && <button type="button" onClick={() => onChange(all)} className={SMALL_ACTION}>Označit vše</button>}
          {picked.length > 0 && <button type="button" onClick={() => onChange([])} className={SMALL_ACTION}>Zrušit</button>}
        </span>
      }>
        Kanály
      </SectionTitle>
      <div className="space-y-0.5">
        {groups.map((g) => {
          const state = groupState(g.channels, picked)
          const expanded = open.includes(g.name)
          const marked = g.channels.filter((c) => picked.includes(c)).length
          return (
            <div key={g.name}>
              <div className="flex items-center rounded-lg transition hover:bg-raised">
                <label className={cx('flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 py-1 pl-2 text-[13px]', state === 'none' ? 'text-muted' : 'font-semibold text-ink')}>
                  <GroupBox state={state} label={`Celá skupina ${g.name}`} onChange={() => onChange(toggleGroup(picked, g.channels))} />
                  <span className="truncate">{g.name}</span>
                  <span className="ml-auto shrink-0 text-[11px] font-normal text-faint tabular-nums">{state === 'some' ? `${marked} z ${g.channels.length}` : g.channels.length}</span>
                </label>
                <button
                  type="button"
                  onClick={() => setOpen(toggle(open, g.name))}
                  aria-expanded={expanded}
                  aria-label={`${expanded ? 'Skrýt' : 'Ukázat'} kanály ve skupině ${g.name}`}
                  className="ml-1 rounded-md p-1 text-faint hover:text-ink"
                >
                  <ChevronDown className={cx('size-3.5 transition-transform', expanded && 'rotate-180')} aria-hidden />
                </button>
              </div>
              {expanded && (
                <div className="mt-0.5 mb-1 ml-[15px] space-y-0.5 border-l border-line pl-1.5">
                  {g.channels.map((c) => {
                    const on = picked.includes(c)
                    return (
                      <label key={c} className={cx('flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-[13px] transition hover:bg-raised', on ? 'font-semibold text-ink' : 'text-muted')}>
                        <input type="checkbox" className="size-3.5 accent-accent" checked={on} onChange={() => onChange(toggle(picked, c))} />
                        <span className="size-2 shrink-0 rounded-full" style={{ background: hue(c) }} aria-hidden />
                        <span className="truncate">{c}</span>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function Sidebar({ view, onView, lists, filters, onFilters, showChannels, brandCounts, person, photo, sheet, onNoSheet, onClose }: Props) {
  const brands = brandsOf(lists.domains)
  const countries = countriesOf(lists.domains)
  const go = (v: View) => {
    onView(v)
    onClose?.()
  }

  return (
    <aside className="flex h-full flex-col gap-6 overflow-y-auto bg-surface px-3 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
      <div className="flex items-center gap-3 px-2">
        <Logo />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="font-display text-[17px] font-semibold text-ink">Publikační plán</p>
          <p className="truncate text-[11px] text-muted">Růžový Slon · Kondomshop · Flagranti</p>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-raised" aria-label="Zavřít menu">
            <X className="size-5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2 px-1">
        <Hint text={`${HELP.publikace} ${HELP.novyRadek('Publikace')}`}>
          <LinkButton variant="primary" className="flex-1" href={sheet.publikace} onMissing={onNoSheet}><Plus className="size-4" /> Publikace</LinkButton>
        </Hint>
        <Hint text={`${HELP.akce} ${HELP.novyRadek('Akce')}`}>
          <LinkButton href={sheet.akce} onMissing={onNoSheet}><Plus className="size-4" /> Akce</LinkButton>
        </Hint>
      </div>

      <nav aria-label="Pohledy" className="space-y-0.5">
        {NAV.map(([v, label, Icon]) => {
          const on = view === v || (v === 'kalendar' && view === 'rok')
          return (
            <button
              key={v}
              type="button"
              onClick={() => go(v)}
              aria-current={on ? 'page' : undefined}
              className={cx(
                'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition',
                on ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-raised hover:text-ink',
              )}
            >
              <Icon className="size-[18px]" /> {label}
            </button>
          )
        })}
        <a
          href={sheet.all}
          target="_blank"
          rel="noreferrer noopener"
          onClick={(e) => {
            if (sheet.all) return
            e.preventDefault()
            onNoSheet()
          }}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold text-muted transition hover:bg-raised hover:text-ink"
          title="Plán se píše do Google Tabulky. Co v ní změníš, appka do minuty ukáže."
        >
          <FileSpreadsheet className="size-[18px]" /> Tabulka s plánem <ExternalLink className="ml-auto size-3.5 text-faint" aria-hidden />
        </a>
      </nav>

      <div className="space-y-5">
        <section>
          <SectionTitle action={isFiltered(filters) && (
            <button type="button" onClick={() => onFilters({ ...EMPTY_FILTERS, q: filters.q })} className="text-[11px] font-semibold text-accent hover:underline">
              Zrušit filtry
            </button>
          )}>
            Značky
          </SectionTitle>
          <div className="space-y-0.5">
            {brands.map((b) => {
              const on = filters.brands.includes(b)
              return (
                <button
                  key={b}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onFilters({ ...filters, brands: toggle(filters.brands, b) })}
                  className={cx('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition', on ? 'bg-raised font-semibold text-ink' : 'text-muted hover:bg-raised hover:text-ink')}
                >
                  <span className={cx('flex size-4 items-center justify-center rounded-[5px] ring-1', on ? 'ring-transparent' : 'ring-line-strong')} style={on ? { background: hue(b) } : undefined} aria-hidden>
                    {on && <span className="size-1.5 rounded-full bg-white" />}
                  </span>
                  <span className="flex-1 text-left">{b}</span>
                  <span className="text-xs text-faint tabular-nums">{brandCounts.get(b) ?? 0}</span>
                </button>
              )
            })}
          </div>
        </section>

        <section>
          <SectionTitle>Země</SectionTitle>
          <div className="grid grid-cols-4 gap-1 px-1">
            {countries.map((c) => {
              const on = filters.countries.includes(c)
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onFilters({ ...filters, countries: toggle(filters.countries, c) })}
                  className={cx('rounded-md py-1.5 text-xs font-bold tracking-wide transition', on ? 'bg-ink text-surface' : 'bg-raised text-muted hover:text-ink')}
                >
                  {c}
                </button>
              )
            })}
          </div>
        </section>

        {lists.stores.length > 0 && (
          <section>
            <SectionTitle>Prodejny</SectionTitle>
            <div className="space-y-0.5">
              {lists.stores.map((st) => {
                const on = filters.stores.includes(st)
                return (
                  <label key={st} className={cx('flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-[13px] transition hover:bg-raised', on ? 'font-semibold text-ink' : 'text-muted')}>
                    <input type="checkbox" className="size-3.5 accent-accent" checked={on} onChange={() => onFilters({ ...filters, stores: toggle(filters.stores, st) })} />
                    <Store className="size-3.5 shrink-0 text-faint" aria-hidden />
                    <span className="truncate">{st}</span>
                  </label>
                )
              })}
            </div>
          </section>
        )}

        {showChannels && (
          <ChannelFilter groups={lists.channelGroups} all={lists.channels} picked={filters.channels} onChange={(channels) => onFilters({ ...filters, channels })} />
        )}
      </div>

      <div className="mt-auto space-y-3 border-t border-line px-2 pt-4">
        {!isDemo && <ThemeSwitch />}
        <div className="flex items-center gap-2.5" title={person.email}>
          {photo ? (
            <img src={photo} alt="" className="size-8 rounded-full" referrerPolicy="no-referrer" />
          ) : (
            <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-accent">{person.name.slice(0, 1)}</span>
          )}
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold text-ink">{person.name}</p>
            <p className="truncate text-[11px] text-faint">{person.email}</p>
          </div>
          {!isDemo && (
            <button type="button" onClick={() => void logOut()} className="rounded-lg p-1.5 text-muted hover:bg-raised hover:text-ink" title="Odhlásit" aria-label="Odhlásit">
              <LogOut className="size-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}

const THEMES: [ThemePref, string, typeof Sun][] = [
  ['light', 'Světlý', Sun],
  ['auto', 'Podle systému', Monitor],
  ['dark', 'Tmavý', Moon],
]

function ThemeSwitch() {
  const [pref, setPref] = useTheme()
  return (
    <div className="flex rounded-lg bg-raised p-0.5" role="group" aria-label="Vzhled">
      {THEMES.map(([v, label, Icon]) => (
        <button
          key={v}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={pref === v}
          onClick={() => setPref(v)}
          className={cx('flex flex-1 items-center justify-center rounded-md py-1.5 transition', pref === v ? 'bg-surface text-ink shadow-sm' : 'text-faint hover:text-ink')}
        >
          <Icon className="size-4" />
        </button>
      ))}
    </div>
  )
}
