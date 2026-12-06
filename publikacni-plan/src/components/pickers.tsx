import { Store } from 'lucide-react'
import { hue } from '../lib/colors'
import { type ChannelGroup, domainsByBrand, splitDomain, uniq } from '../lib/model'
import { Chip, toggle } from './ui'

export function DomainPicker({ all, value, onChange }: { all: string[]; value: string[]; onChange: (v: string[]) => void }) {
  const extra = value.filter((d) => !all.includes(d))
  return (
    <div className="divide-y divide-line rounded-xl ring-1 ring-line">
      {domainsByBrand([...all, ...extra]).map(([brand, ds]) => {
        const allOn = ds.every((d) => value.includes(d))
        const someOn = ds.some((d) => value.includes(d))
        return (
          <div key={brand} className="flex flex-wrap items-center gap-1.5 px-3 py-2">
            <button
              type="button"
              onClick={() => onChange(allOn ? value.filter((d) => !ds.includes(d)) : uniq([...value, ...ds]))}
              className="mr-1 flex w-32 shrink-0 items-center gap-2 text-left text-sm font-semibold text-ink hover:text-accent"
              title={allOn ? 'Odebrat všechny země' : 'Vybrat všechny země'}
            >
              <span className="size-2.5 rounded-full" style={{ background: hue(brand), opacity: someOn ? 1 : 0.4 }} aria-hidden />
              {brand}
            </button>
            {ds.map((d) => (
              <Chip key={d} active={value.includes(d)} onClick={() => onChange(toggle(value, d))} hue={hue(brand)} title={d}>
                {splitDomain(d).country || d}
              </Chip>
            ))}
          </div>
        )
      })}
    </div>
  )
}

/** Channels under their groups (Newsletter a SMS, Instagram, Kampaně…); a channel the list no longer has stays at the end. */
export function ChannelPicker({ groups, value, onChange }: { groups: ChannelGroup[]; value: string[]; onChange: (v: string[]) => void }) {
  const known = new Set(groups.flatMap((g) => g.channels))
  const extra = value.filter((c) => !known.has(c))
  const rows = extra.length ? [...groups, { name: 'Mimo seznam', channels: extra }] : groups
  return (
    <div className="divide-y divide-line rounded-xl ring-1 ring-line">
      {rows.map((g) => (
        <div key={g.name} className="flex flex-wrap items-center gap-1.5 px-3 py-2">
          <span className="mr-1 w-full shrink-0 text-xs font-semibold text-muted sm:w-32">{g.name}</span>
          {g.channels.map((c) => (
            <Chip key={c} active={value.includes(c)} onClick={() => onChange(toggle(value, c))} hue={hue(c)}>
              {c}
            </Chip>
          ))}
        </div>
      ))}
    </div>
  )
}

/** Stores as toggle chips; "Všechny" selects or clears the whole list. */
export function StorePicker({ all, value, onChange }: { all: string[]; value: string[]; onChange: (v: string[]) => void }) {
  const stores = uniq([...all, ...value])
  const allOn = stores.length > 0 && stores.every((s) => value.includes(s))
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(allOn ? [] : stores)}
        aria-pressed={allOn}
        className="mr-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-ink ring-1 ring-line-strong ring-inset hover:bg-raised"
      >
        <Store className="size-3.5" aria-hidden /> {allOn ? 'Žádná' : 'Všechny'}
      </button>
      {stores.map((s) => (
        <Chip key={s} active={value.includes(s)} onClick={() => onChange(toggle(value, s))} hue={hue('Růžový Slon')}>
          {s}
        </Chip>
      ))}
    </div>
  )
}
