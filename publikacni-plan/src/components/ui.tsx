import { CircleHelp, X } from 'lucide-react'
import { cloneElement, createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { tint } from '../lib/colors'
import { STATUS, type Status } from '../lib/model'

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:brightness-110 shadow-sm',
  secondary: 'bg-surface text-ink ring-1 ring-line-strong hover:bg-raised',
  ghost: 'text-muted hover:bg-raised hover:text-ink',
  danger: 'text-danger ring-1 ring-danger/30 hover:bg-danger/10',
}

const BUTTON = 'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'

export function Button({ variant = 'secondary', className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...props} className={cx(BUTTON, VARIANTS[variant], className)} />
}

/**
 * A button that opens a page in a new tab (the plan's spreadsheet). Without an address (the preview has no real
 * spreadsheet) it stays a button and `onMissing` explains why nothing opens.
 */
export function LinkButton({ href, onMissing, variant = 'secondary', className, children, title, 'aria-label': label, 'aria-describedby': describedBy }: {
  href: string | undefined
  onMissing?: () => void
  variant?: Variant
  className?: string
  children: ReactNode
  title?: string
  'aria-label'?: string
  'aria-describedby'?: string
}) {
  const props = { className: cx(BUTTON, VARIANTS[variant], className), title, 'aria-label': label, 'aria-describedby': describedBy }
  if (!href) return <button type="button" {...props} onClick={onMissing}>{children}</button>
  return <a href={href} target="_blank" rel="noreferrer noopener" {...props}>{children}</a>
}

/** Toggle chip; with a hue it shows a colored dot and a tinted fill when on. */
export function Chip({ active, onClick, children, hue, title }: { active: boolean; onClick: () => void; children: ReactNode; hue?: string; title?: string }) {
  const style = active ? (hue ? { background: tint(hue, 16), boxShadow: `inset 0 0 0 1px ${tint(hue, 55)}` } : undefined) : undefined
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      onClick={onClick}
      style={style}
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition',
        active ? (hue ? 'text-ink' : 'bg-accent text-accent-ink') : 'text-muted ring-1 ring-line ring-inset hover:bg-raised hover:text-ink',
      )}
    >
      {hue && <span className="size-2 shrink-0 rounded-full" style={{ background: hue, opacity: active ? 1 : 0.55 }} aria-hidden />}
      {children}
    </button>
  )
}

export function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

const HINT_WIDTH = 272

/**
 * Explanation in a bubble under what it wraps, on mouse hover or keyboard focus (with `tap` also on click,
 * for a help icon on touch screens). Drawn at the page level, so a scrolling panel does not clip it.
 */
export function Hint({ text, children, className, tap }: { text: ReactNode; children: ReactElement<{ 'aria-describedby'?: string }>; className?: string; tap?: boolean }) {
  const id = useId()
  const wrap = useRef<HTMLSpanElement>(null)
  const [at, setAt] = useState<{ left: number; top: number; width: number; above: boolean } | null>(null)
  const show = () => {
    const r = wrap.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(HINT_WIDTH, window.innerWidth - 16)
    const above = r.bottom + 130 > window.innerHeight
    setAt({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)), top: above ? r.top - 8 : r.bottom + 8, width, above })
  }
  const hide = () => setAt(null)
  const open = at !== null
  useEffect(() => {
    if (!open || !tap) return
    // A tapped help icon may never get focus (and so no blur): close on the next tap elsewhere.
    const away = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setAt(null)
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open, tap])
  return (
    <span
      ref={wrap}
      className={cx('inline-flex', className)}
      onPointerEnter={(e) => e.pointerType === 'mouse' && show()}
      onPointerLeave={(e) => e.pointerType === 'mouse' && hide()}
      onFocus={(e) => e.target.matches(':focus-visible') && show()}
      onBlur={hide}
      onClick={() => (tap && !open ? show() : hide())}
    >
      {cloneElement(children, { 'aria-describedby': open ? id : undefined })}
      {at && createPortal(
        <span
          role="tooltip"
          id={id}
          style={{ left: at.left, top: at.top, width: at.width, transform: at.above ? 'translateY(-100%)' : undefined }}
          className="fade-in pointer-events-none fixed z-[80] rounded-lg bg-ink px-3 py-2 text-left text-xs leading-relaxed font-medium text-surface shadow-panel"
        >
          {text}
        </span>,
        document.body,
      )}
    </span>
  )
}

/** Small "?" next to a heading; the explanation shows on hover, focus or tap. */
export function HelpDot({ text, label = 'Nápověda' }: { text: ReactNode; label?: string }) {
  return (
    <Hint text={text} tap className="align-middle">
      <button type="button" aria-label={label} className="rounded-full p-0.5 text-faint hover:text-ink">
        <CircleHelp className="size-4" aria-hidden />
      </button>
    </Hint>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label, hints }: { value: T; options: [T, string][]; onChange: (v: T) => void; label?: string; hints?: Partial<Record<T, string>> }) {
  return (
    <div className="inline-flex rounded-lg bg-raised p-0.5" role="group" aria-label={label}>
      {options.map(([v, text]) => {
        const button = (
          <button
            key={v}
            type="button"
            aria-pressed={value === v}
            onClick={() => onChange(v)}
            className={cx('rounded-md px-2.5 py-1 text-[13px] font-semibold transition', value === v ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
          >
            {text}
          </button>
        )
        return hints?.[v] ? <Hint key={v} text={hints[v]}>{button}</Hint> : button
      })}
    </div>
  )
}

/** A labelled form row. Groups of buttons (chips) get a group role instead of a <label>, so clicking the caption toggles nothing. */
export function Field({ label, children, hint, required, group }: { label: string; children: ReactNode; hint?: ReactNode; required?: boolean; group?: boolean }) {
  const caption = (
    <span className="mb-1.5 block text-xs font-semibold tracking-wide text-muted uppercase">
      {label}
      {required && <span className="text-accent"> *</span>}
    </span>
  )
  const note = hint && <span className="mt-1.5 block text-xs text-faint">{hint}</span>
  if (group) {
    return (
      <div role="group" aria-label={label}>
        {caption}
        {children}
        {note}
      </div>
    )
  }
  return (
    <label className="block">
      {caption}
      {children}
      {note}
    </label>
  )
}

export const inputClass =
  'block w-full rounded-lg border-0 bg-surface px-3 py-2 text-sm text-ink ring-1 ring-line-strong ring-inset placeholder:text-faint focus:ring-2 focus:ring-accent focus:outline-none'

/** Side sheet for editing and reading: the plan stays visible next to it. Full screen on phones. `actions` sit by the close button. */
export function Sheet({ title, subtitle, onClose, children, footer, actions, label }: { title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; actions?: ReactNode; label?: string }) {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <div className="fade-in fixed inset-0 z-50 flex justify-end bg-ink/25" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={label} className="sheet-in flex h-full w-full flex-col bg-surface shadow-panel sm:max-w-[560px] sm:border-l sm:border-line">
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-4">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-semibold text-ink">{title}</h2>
            {subtitle && <div className="mt-1 text-sm text-muted">{subtitle}</div>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {actions}
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-raised hover:text-ink" aria-label="Zavřít">
              <X className="size-5" />
            </button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-5">{children}</div>
        {footer && <footer className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">{footer}</footer>}
      </div>
    </div>
  )
}

export function StatusPill({ status, className }: { status: Status; className?: string }) {
  const { label, tone } = STATUS[status]
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap', className)} style={{ color: tone, background: `color-mix(in oklab, ${tone} 13%, var(--surface))` }}>
      <span className="size-1.5 rounded-full" style={{ background: tone }} aria-hidden />
      {label}
    </span>
  )
}

/** A colored dot with a label, used for channels, brands and plan types. */
export function Tag({ hue, children, className }: { hue: string; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-muted', className)}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: hue }} aria-hidden />
      {children}
    </span>
  )
}

export function Spinner({ label = 'Načítám…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-muted">
      <span className="size-5 animate-spin rounded-full border-2 border-line border-t-accent" />
      {label}
    </div>
  )
}

// ---------- toasty ----------

interface ToastAction {
  label: string
  run: () => void
}

interface Toast {
  id: number
  text: string
  kind: 'ok' | 'error'
  action?: ToastAction
}

const ToastContext = createContext<(text: string, kind?: Toast['kind'], action?: ToastAction) => void>(() => {})

export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((text: string, kind: Toast['kind'] = 'ok', action?: ToastAction) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t, { id, text, kind, action }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' || action ? 7000 : 3000)
  }, [])
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom,0px))] z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={cx('fade-in pointer-events-auto flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium shadow-panel', t.kind === 'error' ? 'bg-danger text-white' : 'bg-ink text-surface')}>
            {t.text}
            {t.action && (
              <button
                type="button"
                className="rounded-md px-2 py-0.5 text-xs font-bold ring-1 ring-current/40 hover:bg-white/10"
                onClick={() => {
                  t.action!.run()
                  setToasts((all) => all.filter((x) => x.id !== t.id))
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

// ---------- potvrzení ----------

interface Ask {
  message: string
  ok: string
  danger: boolean
  resolve: (v: boolean) => void
}

type ConfirmFn = (message: string, opts?: { ok?: string; danger?: boolean }) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn>(async () => false)

/** In-page yes/no question; the browser's own confirm() is blocked in embedded views. */
export const useConfirm = () => useContext(ConfirmContext)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null)
  const confirm = useCallback<ConfirmFn>(
    (message, opts = {}) => new Promise((resolve) => setAsk({ message, ok: opts.ok ?? 'Ano', danger: opts.danger ?? false, resolve })),
    [],
  )
  const answer = useCallback((v: boolean) => {
    setAsk((a) => {
      a?.resolve(v)
      return null
    })
  }, [])
  useEffect(() => {
    if (!ask) return
    // Capture phase, so Escape closes this question and not the sheet underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      answer(false)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [ask, answer])
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {ask && (
        <div className="fade-in fixed inset-0 z-[70] flex items-center justify-center bg-ink/30 p-4" onMouseDown={(e) => e.target === e.currentTarget && answer(false)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-message" className="w-full max-w-sm rounded-2xl bg-surface p-5 shadow-panel ring-1 ring-line">
            <p id="confirm-message" className="text-[15px] text-ink">{ask.message}</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button onClick={() => answer(false)}>Zpět</Button>
              <Button variant={ask.danger ? 'danger' : 'primary'} onClick={() => answer(true)} autoFocus>{ask.ok}</Button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}

export { cx }
