import { useMemo, useState } from 'react'
import { cx, inputClass, Segmented } from '../components/ui'
import { advice, type Goal } from './advice'
import { type KanalRow, MARKETS } from './model'

const FIRST = 5
const GOALS: [Goal, string][] = [['trzba', 'Splnit tržbu'], ['mp1', 'Marketing profit']]
const GOAL_NOTE: Record<Goal, string> = {
  trzba: 'Cíl měsíce je tržba: nahoře je, kde tržba chybí. Rozpočet appka doporučí přidat i při PNO mírně nad targetem a drahé kanály, kterým chybí tržba, krátit nechce. Drahé PNO je až na konci.',
  mp1: 'Cíl měsíce je marketing profit: PNO se drží targetu a přečerpané nebo drahé kanály jdou hned mezi ostatní problémy.',
}

/** "Doporučení": what to do, channel by channel, most money first; the first five, the rest on request. */
export function AdviceList({ kanaly, den }: { kanaly: KanalRow[]; den: number | null }) {
  const [goal, setGoal] = useState<Goal>('trzba')
  const every = useMemo(() => advice(kanaly, goal), [kanaly, goal])
  const [trh, setTrh] = useState('VŠE')
  const [all, setAll] = useState(false)
  const items = trh === 'VŠE' ? every : every.filter((a) => a.trh === trh)
  const shown = all ? items : items.slice(0, FIRST)
  const count = (m: string) => every.filter((a) => a.trh === m).length

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
      <label className="flex items-center gap-2">
        Trh
        <select className={cx(inputClass, 'w-auto')} value={trh} onChange={(e) => { setTrh(e.target.value); setAll(false) }} aria-label="Trh pro doporučení">
          <option value="VŠE">Všechny trhy ({every.length})</option>
          {MARKETS.map((m) => <option key={m} value={m}>{m} ({count(m)})</option>)}
        </select>
      </label>
      <span className="flex items-center gap-2">Cíl měsíce <Segmented label="Cíl měsíce" value={goal} onChange={(g) => { setGoal(g); setAll(false) }} options={GOALS} /></span>
      </div>
      <p className="max-w-[76ch] text-sm text-muted">{GOAL_NOTE[goal]}</p>
      {den != null && den <= 7 && (
        <p className="max-w-[76ch] rounded-lg bg-warn/15 px-3 py-2 text-sm text-ink">
          Je teprve {den}. den měsíce a runrate stojí na pár dnech. Ber doporučení jako tip, kam se podívat, ne jako jistotu.
        </p>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-muted">Čísla teď nedávají důvod k žádnému doporučení: kanály plní target, nebo jim chybí jen drobné částky.</p>
      ) : (
        <>
          <ol className="grid gap-3 lg:grid-cols-2">
            {shown.map((a) => (
              <li key={`${a.trh}|${a.kanal}`} className={cx('flex min-w-0 flex-col gap-1.5 rounded-2xl bg-surface px-4 py-3 ring-1', a.good ? 'ring-ok/50' : 'ring-danger/40')}>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs text-muted"><b className="font-semibold text-ink">{a.trh}</b> · {a.kanal}</span>
                  <span className={cx('shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums', a.good ? 'bg-ok/15 text-ok' : 'bg-danger/15 text-danger')}>{a.amount}</span>
                </div>
                <h3 className="text-base leading-snug font-semibold text-ink">{a.title}</h3>
                <p className="text-sm leading-snug text-muted">{a.fact}</p>
                <p className="text-sm leading-snug text-ink"><span aria-hidden className="font-semibold text-accent">→ </span>{a.todo}</p>
              </li>
            ))}
          </ol>
          {items.length > FIRST && (
            <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-semibold text-accent hover:underline">
              {all ? `Ukázat jen ${FIRST} hlavních` : `Ukázat všechna doporučení (${items.length})`}
            </button>
          )}
        </>
      )}
      <details className="max-w-[80ch] text-sm text-muted">
        <summary className="cursor-pointer text-ink">Jak doporučení vznikají</summary>
        <div className="space-y-2 pt-2">
          <p>Appka projde každý kanál na každém trhu a vybere pro něj nejvýš jedno doporučení, v tomto pořadí:</p>
          <ul className="list-disc space-y-1 pl-5">
            <li><b className="text-ink">Kanál bez tržby</b>: runrate je pod 5 % targetu. U CRM jde většinou o neodeslané rozesílky.</li>
            <li><b className="text-ink">Přidat rozpočet</b>: kanál placený za proklik (Google Ads, Sklik, Facebook, srovnávače) čerpá spend pod 90 % targetu a PNO má na targetu nebo pod ním. Brand a affiliate sem nepatří, tam víc peněz víc tržby nepřinese.</li>
            <li><b className="text-ink">Drahá tržba</b>: PNO je o víc než 15 % nad targetem a marketing profit 1 je pod targetem. Když je spend navíc nad 110 % targetu, jde o přečerpaný rozpočet.</li>
            <li><b className="text-ink">Málo návštěv, nakupuje méně lidí, nakupují za míň</b>: runrate tržby je pod 95 % targetu. Podle hlavní příčiny a druhu kanálu (srovnávač, brand, organic, CRM…) appka navrhne, co zkontrolovat.</li>
            <li><b className="text-ink">Daří se</b>: kanál placený za proklik má runrate aspoň 110 % targetu a PNO o víc než 15 % pod targetem.</li>
          </ul>
          <p>S cílem „Splnit tržbu“ appka smí přidat rozpočet i při PNO až o 30 % nad targetem, když kanálu chybí tržba, a drahou tržbu ukáže jen u kanálů, které target tržby plní. Pořadí: nejdřív chybějící tržba, pak příležitosti, nakonec drahé PNO. S cílem „Marketing profit“ se drží PNO targetu a pořadí určují jen peníze.</p>
          <p>Peníze jsou to, kolik tržby chybí, u drahé tržby kolik chybí marketing profitu 1. Doporučení pod 5 000 Kč nebo pod 0,5 % targetu trhu se nezobrazí. Pravidla vidí jen čísla z tabulky, ne to, co se v kampaních stalo, takže ukazují, kam se podívat.</p>
        </div>
      </details>
    </div>
  )
}
