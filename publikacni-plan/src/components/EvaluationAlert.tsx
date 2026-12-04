import { ClipboardCheck } from 'lucide-react'
import { useState } from 'react'
import { formatDate } from '../lib/dates'
import { type Akce } from '../lib/model'

const SHOWN = 3

const headline = (n: number): string =>
  n === 1 ? 'Kampaň skončila a čeká na vyhodnocení' : n <= 4 ? `${n} kampaně skončily a čekají na vyhodnocení` : `${n} kampaní skončilo a čeká na vyhodnocení`

/** Campaigns that ended recently without an evaluation; a click opens the campaign with the list of data to supply. */
export function EvaluationAlert({ pending, onOpen }: { pending: Akce[]; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false)
  if (pending.length === 0) return null
  const shown = all ? pending : pending.slice(0, SHOWN)
  return (
    <section aria-label="Kampaně k vyhodnocení" className="rounded-2xl bg-accent-soft px-4 py-3.5 sm:px-5">
      <h2 className="flex items-center gap-2 text-sm font-bold text-ink">
        <ClipboardCheck className="size-4 shrink-0 text-accent" aria-hidden />
        {headline(pending.length)}
      </h2>
      <p className="mt-0.5 text-xs text-muted">Otevři kampaň: ve Vyhodnocení najdeš, jaká data pro ni dodat. Kampaň, kterou vyhodnocovat nebudeš, tam označíš „Nevyhodnocovat“.</p>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {shown.map((a) => (
          <button key={a.id} type="button" onClick={() => onOpen(a.id)} className="rounded-lg bg-surface px-3 py-1.5 text-left text-[13px] ring-1 ring-line transition hover:ring-accent">
            <span className="font-semibold text-ink">{a.name}</span>
            <span className="text-muted"> · skončila {formatDate(a.dateTo, false)}</span>
          </button>
        ))}
        {!all && pending.length > SHOWN && (
          <button type="button" onClick={() => setAll(true)} className="rounded-lg px-3 py-1.5 text-[13px] font-semibold text-accent hover:underline">
            a další {pending.length - SHOWN}
          </button>
        )}
      </div>
    </section>
  )
}
