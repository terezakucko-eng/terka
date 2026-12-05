import { ExternalLink, Pencil } from 'lucide-react'
import React, { useEffect, useRef, useState } from 'react'
import { formatRange, type ISODate } from '../lib/dates'
import { hostOf, lengthText, linkParts, marketsByBrand, webUrl, whenText } from '../lib/detail'
import { brandColor, groupOf, LINK_LABELS, STATUS, type Activity, type Links, type Lists, type Result } from '../lib/model'
import { count, money, signedMoney } from '../lib/parse'
import { totals } from '../lib/stats'
import { GroupDot, Stars, StatusPill, useEscape, vivid } from './common'

/** The pencil that leads to the form; the same on a row, in a table and in the summary. */
export function EditButton({ name, onClick, className = '' }: { name: string; onClick: () => void; className?: string }) {
  return (
    <button type="button" className={`icon-btn edit ${className}`.trim()} aria-label={`Upravit: ${name}`} title="Upravit" onClick={(e) => { e.stopPropagation(); onClick() }}>
      <Pencil aria-hidden />
    </button>
  )
}

/** Numbers of the result in one line; shared by the summary and the form. */
export function ResultSummary({ results }: { results: Result[] }) {
  if (!results.length) return <span className="muted">Zatím bez výsledku.</span>
  const t = totals(results)
  return (
    <div className="stack num">
      <div className="row" style={{ gap: 18 }}>
        {t.cost != null && <span>Náklad <b>{money(t.cost)}</b></span>}
        {t.revenue != null && <span>Tržby <b>{money(t.revenue)}</b></span>}
        {t.orders != null && <span>Objednávky <b>{count(t.orders)}</b></span>}
        {t.profit != null && <span>MKT profit 1 <b className={t.profit < 0 ? 'loss' : 'gain'}>{signedMoney(t.profit)}</b></span>}
        <Stars value={t.rating} />
      </div>
      {t.lesson && <span className="muted">Co příště jinak: {t.lesson}</span>}
    </div>
  )
}

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    // The clipboard is refused in some frames and older browsers; the code stays readable either way.
    navigator.clipboard?.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800) }).catch(() => {})
  }
  return (
    <span className="row" style={{ gap: 6 }}>
      <code className="code">{code}</code>
      <button type="button" className="btn small quiet" onClick={copy} aria-live="polite">{copied ? 'Zkopírováno' : 'Kopírovat'}</button>
    </span>
  )
}

/** A text with its web addresses turned into links; line breaks are kept. */
function Linked({ text }: { text: string }) {
  return <>{linkParts(text).map((p, i) => (p.href ? <a key={i} href={p.href} target="_blank" rel="noreferrer noopener">{p.text}</a> : <React.Fragment key={i}>{p.text}</React.Fragment>))}</>
}

export interface DetailProps {
  activity: Activity
  lists: Lists
  results: Result[]
  status: string
  today: ISODate
  readOnly: boolean
  onEdit: () => void
  onEvaluate: () => void
  onClose: () => void
}

/** Everything about one activity on a single page to read: when, where, who, what was agreed and the links to open. Changing it is one tap away. */
export function ActivityDetail({ activity: a, lists, results, status, today, readOnly, onEdit, onEvaluate, onClose }: DetailProps) {
  useEscape(onClose)
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { closeRef.current?.focus() }, [])
  const group = groupOf(lists, a.channel)
  const brands = marketsByBrand(lists, a.markets)
  const links = (Object.keys(LINK_LABELS) as (keyof Links)[]).filter((k) => a.links[k].trim())
  const off = status === STATUS.cancelled || status === STATUS.deleted
  const fact = (label: string, value: React.ReactNode) => (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  )

  return (
    <div className="scrim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="drawer detail" role="dialog" aria-modal="true" aria-label={a.name}>
        <header>
          <div className="detail-title">
            <h2>{a.name}</h2>
            <p className="detail-when">
              <StatusPill status={status} />
              {!off && <span className="muted">{whenText(a.from, a.to, today)}</span>}
            </p>
          </div>
          {!readOnly && <EditButton name={a.name} onClick={onEdit} />}
          <button type="button" className="icon-btn" aria-label="Zavřít" ref={closeRef} onClick={onClose}>✕</button>
        </header>
        <div className="body">
          <dl className="facts">
            {fact('Termín', <span className="num">{formatRange(a.from, a.to)} <span className="muted">· {lengthText(a.from, a.to)}</span></span>)}
            {fact('Kanál', <span className="row" style={{ gap: 6 }}>{a.channel ? <><GroupDot lists={lists} group={group} /><span>{a.channel}</span>{group && group !== a.channel && <span className="muted">· {group}</span>}</> : '–'}</span>)}
            {fact('Značka a země', brands.length ? (
              <span className="stack" style={{ gap: 4 }}>
                {brands.map((b) => (
                  <span key={b.brand} className="row" style={{ gap: 6 }}>
                    <span className="dot" style={{ background: vivid(b.brand ? brandColor(lists, b.brand) : '#8a817d') }} />
                    {b.brand && <b>{b.brand}</b>}<span>{b.countries.join(', ')}</span>
                  </span>
                ))}
              </span>
            ) : '–')}
            {fact('Odpovědný', a.owner || '–')}
            {a.type && fact('Typ', a.type)}
            {a.theme && a.theme !== a.name && fact('Téma nebo produkt', a.theme)}
            {a.mechanics && fact('Sleva / mechanika', a.mechanics)}
            {a.code && fact('Slevový kód', <CopyCode code={a.code} />)}
            {a.budget != null && fact('Rozpočet', <span className="num">{money(a.budget)}</span>)}
          </dl>

          {a.note && (
            <section className="detail-part">
              <h3>Popis</h3>
              <p className="detail-note"><Linked text={a.note} /></p>
            </section>
          )}

          <section className="detail-part">
            <h3>Odkazy</h3>
            {links.length ? (
              <ul className="detail-links">
                {links.map((k) => {
                  const url = webUrl(a.links[k])
                  return (
                    <li key={k}>
                      {url ? (
                        <a className="link-card" href={url} target="_blank" rel="noreferrer noopener">
                          <span className="grow"><b>{LINK_LABELS[k]}</b><span className="muted">{hostOf(url)}</span></span>
                          <ExternalLink aria-hidden />
                        </a>
                      ) : (
                        <span className="link-card plain"><span className="grow"><b>{LINK_LABELS[k]}</b><span className="muted">{a.links[k]}</span></span></span>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : <span className="muted">Žádné odkazy.{!readOnly && ' Přidáš je v úpravě (Basecamp, Disk, grafika, rodný list, Targito).'}</span>}
          </section>

          <div className="panel">
            <div className="head"><h2>Výsledek</h2><span className="grow" />{!readOnly && <button type="button" className="btn small" onClick={onEvaluate}>{results.length ? 'Upravit výsledek' : 'Vyplnit výsledek'}</button>}</div>
            <ResultSummary results={results} />
          </div>

          {a.source && <span className="hint">Zdroj záznamu: {a.source}</span>}
        </div>
        <footer>
          {!readOnly && <button type="button" className="btn primary" onClick={onEdit}><Pencil aria-hidden /> Upravit</button>}
          <button type="button" className="btn" onClick={onClose}>Zavřít</button>
        </footer>
      </div>
    </div>
  )
}
