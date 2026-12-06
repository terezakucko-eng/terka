import { AlertTriangle, ExternalLink, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { type PlanVia } from '../data/planSheet'
import { type Problem } from '../lib/sheetPlan'
import { cx } from './ui'

const time = (at: number) => new Date(at).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })
const dayTime = (at: number) => new Date(at).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })

const HOW: Record<PlanVia, string> = {
  relay: 'Plán do appky posílá skript z Google Tabulky hned po každé změně. Appka ho načte každou minutu a pokaždé, když se k ní vrátíš.',
  sheet: 'Appka čte plán z Google Tabulky každou minutu a pokaždé, když se k ní vrátíš.',
}

/** When the plan was read from the spreadsheet, with a button to read it again now. */
export function SheetStatus({ at, via, loading, onRefresh }: { at: number | null; via: PlanVia | null; loading: boolean; onRefresh: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-muted" title={HOW[via ?? 'sheet']}>
      {at ? `z tabulky v ${time(at)}` : 'čtu tabulku…'}
      <button
        type="button"
        onClick={onRefresh}
        disabled={loading}
        className="rounded-md p-1 text-faint hover:bg-raised hover:text-ink disabled:opacity-60"
        aria-label="Načíst plán z tabulky znovu"
        title="Načíst znovu"
      >
        <RefreshCw className={cx('size-3.5', loading && 'animate-spin')} aria-hidden />
      </button>
    </span>
  )
}

/** The script that sends the plan to the app stopped; the app reads the spreadsheet itself meanwhile. */
export function RelayStale({ since }: { since: number }) {
  return (
    <p className="flex items-start gap-2 rounded-xl bg-warn/10 px-4 py-3 text-sm text-ink ring-1 ring-warn/30" role="status">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
      <span>
        Skript „Plán do appky“ poslal plán naposledy {dayTime(since)}, asi přestal běžet. Appka zatím čte tabulku přímo,
        proto chce připojit Google Tabulky. Návod na opravu je v README appky (Plán do appky bez připojování).
      </span>
    </p>
  )
}

const plural = (n: number, one: string, few: string, many: string) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`

const SHOWN = 3

/** Rows of the spreadsheet the calendar cannot show as typed, each with a link straight to the row. */
export function PlanProblems({ problems, rowUrl }: { problems: Problem[]; rowUrl: (p: Problem) => string | undefined }) {
  const [all, setAll] = useState(false)
  if (!problems.length) return null
  const hidden = problems.filter((p) => p.hidden).length
  const list = all ? problems : problems.slice(0, SHOWN)
  return (
    <section className="rounded-xl bg-warn/10 px-4 py-3 text-sm text-ink ring-1 ring-warn/30" aria-label="Co opravit v tabulce">
      <p className="flex items-start gap-2 font-semibold">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
        <span>
          V tabulce {problems.length === 1 ? 'je 1 řádek' : `je ${plural(problems.length, 'řádek', 'řádky', 'řádků')}`} k opravě
          {hidden > 0 && <span className="font-normal text-muted"> · {hidden === problems.length ? 'v kalendáři chybí' : `${hidden} v kalendáři chybí`}</span>}
        </span>
      </p>
      <ul className="mt-2 space-y-1 pl-6">
        {list.map((p) => {
          const href = rowUrl(p)
          const where = p.row ? `${p.tab}, řádek ${p.row}` : `List ${p.tab}`
          return (
            <li key={`${p.tab}-${p.row}-${p.text}`} className="flex flex-wrap items-baseline gap-x-2">
              <span>
                <span className="text-muted">{where}</span>
                {p.name && <> · <b className="font-semibold">{p.name}</b></>}: {p.text}
              </span>
              {href && (
                <a href={href} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                  Otevřít <ExternalLink className="size-3" aria-hidden />
                </a>
              )}
            </li>
          )
        })}
      </ul>
      {problems.length > SHOWN && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-1 pl-6 text-xs font-semibold text-muted hover:text-ink">
          {all ? 'Méně' : `Zobrazit všech ${problems.length}`}
        </button>
      )}
    </section>
  )
}
