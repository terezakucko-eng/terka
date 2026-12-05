import { useMemo, useState } from 'react'
import { formatRange } from '../lib/dates'
import { Empty } from './common'
import { CompetitorReport } from './CompetitorReport'
import { type Ctx } from './ctx'

export function CompetitorsView({ ctx, standalone = false }: { ctx: Ctx; standalone?: boolean }) {
  const [who, setWho] = useState('')
  const watched = ctx.data.lists.competitors.filter((c) => c.watch)
  const rows = useMemo(() => [...ctx.competitors].filter((r) => !who || r.competitor === who).sort((a, b) => b.from.localeCompare(a.from)), [ctx.competitors, who])
  return (
    <section aria-label="Konkurence" className="stack" style={{ gap: 14 }}>
      {!standalone && (
        <div className="row">
          <h2 style={{ fontSize: 20 }}>Konkurence</h2>
          <span style={{ flex: 1 }} />
          <button type="button" className="btn primary" disabled={ctx.readOnly} onClick={() => ctx.newCompetitor()}>Zapsat akci konkurence</button>
        </div>
      )}
      <CompetitorReport ctx={ctx} />
      <h3 style={{ fontSize: 16, marginTop: 6 }}>Ruční zápisy v plánu</h3>
      <div className="chipset">
        <span className="label">Sledovaní</span>
        <button type="button" className="chip" aria-pressed={who === ''} onClick={() => setWho('')}>Všichni</button>
        {watched.map((c) => <button key={c.name} type="button" className="chip" aria-pressed={who === c.name} onClick={() => setWho(who === c.name ? '' : c.name)}>{c.name} <span className="faint">{c.country}</span></button>)}
      </div>
      {rows.length ? (
        <div className="panel scroll-x" style={{ padding: 0 }}>
          <table className="t">
            <thead><tr><th>Datum</th><th>Konkurent</th><th>Země</th><th>Kanál</th><th>Co dělali</th><th>Sleva / mechanika</th><th>Jistota</th><th>Zdroj</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id || i}>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>{formatRange(r.from, r.to)}</td>
                  <td><b>{r.competitor}</b></td><td>{r.country}</td><td>{r.channel}</td>
                  <td style={{ minWidth: 220 }}>{/^https:\/\//.test(r.link) ? <a href={r.link} target="_blank" rel="noreferrer noopener">{r.what}</a> : r.what}</td>
                  <td>{r.mechanics}</td><td>{r.confidence}</td><td className="faint">{r.source}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty title="Zatím žádné záznamy">Zapiš první akci konkurence. V kalendáři ji pak jde zapnout jako šedou vrstvu přepínačem „Konkurence“.</Empty>}
    </section>
  )
}
