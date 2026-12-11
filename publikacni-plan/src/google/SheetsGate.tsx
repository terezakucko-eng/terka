import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react'
import { Button } from '../components/ui'
import { auth } from '../data/firebase'
import { loadGis } from './gis'
import { connectProblem, connectSheets, hadSheetsToken, onSheetsToken, sheetsRedirectProblem, sheetsToken } from './sheetsAuth'
import { signInWay } from './signInWay'

/** Re-renders when the Sheets token appears or runs out. */
export function useSheetsConnected(): boolean {
  return useSyncExternalStore(onSheetsToken, () => sheetsToken() !== null)
}

/**
 * Shows its content once the signed-in person has let the app use their Google Sheets. Before that, a card with
 * one button. If the permission runs out later the content stays (so nothing typed is lost) and a bar offers to
 * reconnect.
 */
export function SheetsGate({ email, what, children }: { email: string; what: string; children: ReactNode }) {
  const connected = useSheetsConnected()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const was = useSyncExternalStore(onSheetsToken, hadSheetsToken)
  const backFromGoogle = useSyncExternalStore(onSheetsToken, sheetsRedirectProblem)
  // Phones ask in Google's own window: its script is loaded before the tap, so the window opens right on the tap.
  // The window may close without the page learning about it, so the button stays usable meanwhile.
  const inGoogleWindow = signInWay() === 'google'
  useEffect(() => { if (inGoogleWindow) loadGis().catch(() => { /* the tap then explains it */ }) }, [inGoogleWindow])

  const connect = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await connectSheets(auth, email)
    } catch (e) {
      setProblem(connectProblem(e))
    } finally {
      setBusy(false)
    }
  }

  const button = (
    <Button variant="primary" onClick={() => void connect()} disabled={busy && !inGoogleWindow}>
      {busy ? 'Čekám na Google…' : was ? 'Připojit Tabulky znovu' : 'Připojit Google Tabulky'}
    </Button>
  )
  const shown = problem ?? backFromGoogle
  const error = shown && <p className="mt-3 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">{shown}</p>

  if (!connected && !was) {
    return (
      <div className="max-w-xl rounded-2xl bg-surface px-5 py-6 ring-1 ring-line">
        <p className="font-semibold text-ink">{what}</p>
        <p className="mt-1 text-sm text-muted">
          Appka čte data přímo z Google Tabulek pod tvým účtem. Google se při připojení zeptá, jestli to appce povolíš;
          vidíš jen to, k čemu už máš v Tabulkách přístup. Povolení platí zhruba hodinu, pak se připojení obnoví jedním klikem.
        </p>
        <div className="mt-4">{button}</div>
        {error}
      </div>
    )
  }
  return (
    <>
      {!connected && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-accent-soft px-4 py-3 text-sm text-ink" role="status">
          <span className="flex-1">Přístup ke Google Tabulkám vypršel. Data, která vidíš, jsou z doby před vypršením, nic se neztratilo.</span>
          {button}
        </div>
      )}
      {error}
      {children}
    </>
  )
}
