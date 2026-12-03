import { ExternalLink } from 'lucide-react'
import { useId } from 'react'
import { isWebLink, LINK_LABELS, type Links } from '../lib/model'
import { inputClass } from './ui'

/** The five link fields of an akce or a publikace; a filled field gets a link that opens it in a new tab. */
export function LinkFields({ links, onChange }: { links: Links; onChange: (key: keyof Links, value: string) => void }) {
  const id = useId()
  return (
    <fieldset className="space-y-2 rounded-xl bg-raised p-3">
      <legend className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">Odkazy</legend>
      {(Object.keys(LINK_LABELS) as (keyof Links)[]).map((k) => (
        <div key={k} className="grid items-center gap-1 sm:grid-cols-[130px_1fr] sm:gap-2">
          {/* The link stays outside the label, otherwise its text becomes part of the field's name. */}
          <label htmlFor={`${id}-${k}`} className="text-[13px] text-muted">{LINK_LABELS[k]}</label>
          <span className="flex items-center gap-1">
            <input id={`${id}-${k}`} type="url" className={inputClass} value={links[k]} onChange={(e) => onChange(k, e.target.value)} placeholder="https://…" />
            {isWebLink(links[k]) && (
              <a
                href={links[k].trim()}
                target="_blank"
                rel="noreferrer"
                aria-label={`Otevřít odkaz: ${LINK_LABELS[k]}`}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-2 text-sm font-semibold text-accent hover:bg-accent-soft"
              >
                Otevřít
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
          </span>
        </div>
      ))}
    </fieldset>
  )
}
