import { getRedirectResult, GoogleAuthProvider, signInWithPopup, signInWithRedirect, type Auth, type UserCredential } from 'firebase/auth'
import { allowedDomains, authOnOwnAddress } from '../config'

/**
 * Access to the Google Sheets of the person who is signed in. Firebase signs people in with Google but only for
 * their identity; to read or write a spreadsheet the app asks Google for one more permission and keeps the answer
 * (an access token that lives about an hour) in memory only. Nothing about it is stored on a server.
 */
export const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets'

/** A token is treated as expired a little before Google says so. */
const LIFETIME_MS = 55 * 60 * 1000
const PENDING = 'publikacni-plan:sheets-redirect'

let token: { value: string; until: number } | null = null
let expiry: ReturnType<typeof setTimeout> | undefined
let hadToken = false
const listeners = new Set<() => void>()

const notify = () => listeners.forEach((l) => l())

export function sheetsToken(now = Date.now()): string | null {
  return token && token.until > now ? token.value : null
}

/** True once a token has been granted in this visit, even if it has run out since. */
export const hadSheetsToken = () => hadToken

export function setSheetsToken(value: string | null, now = Date.now()): void {
  token = value ? { value, until: now + LIFETIME_MS } : null
  if (value) hadToken = true
  clearTimeout(expiry)
  // Screens learn that the token ran out without having to ask for it.
  if (token) expiry = setTimeout(notify, LIFETIME_MS + 50)
  notify()
}

/** Forget the token, e.g. when Google answered that it no longer works. */
export const dropSheetsToken = () => setSheetsToken(null)

export function onSheetsToken(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

function remember(result: UserCredential | null): boolean {
  const value = result ? GoogleAuthProvider.credentialFromResult(result)?.accessToken : null
  if (!value) return false
  setSheetsToken(value)
  return true
}

const isTouchDevice = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

function provider(email: string): GoogleAuthProvider {
  const p = new GoogleAuthProvider()
  p.addScope(SHEETS_SCOPE)
  p.setCustomParameters({ login_hint: email, ...(allowedDomains.length === 1 ? { hd: allowedDomains[0] } : {}) })
  return p
}

/**
 * Asks Google for permission to use Sheets as the signed-in person. Must run from a click, or browsers block the
 * window. On phones the page itself goes to Google and returns; `finishSheetsRedirect` picks the answer up.
 */
export async function connectSheets(auth: Auth, email: string): Promise<void> {
  const p = provider(email)
  if (authOnOwnAddress && isTouchDevice()) {
    try { sessionStorage.setItem(PENDING, '1') } catch { /* the answer is then simply not recognised */ }
    await signInWithRedirect(auth, p)
    return
  }
  const result = await signInWithPopup(auth, p)
  if (!remember(result)) throw new Error('Google nevydal přístup k Tabulkám. Zkus to znovu a ve výzvě ho povol.')
}

/** Call once when the app starts: after a redirect to Google it stores the token the person just granted. */
export async function finishSheetsRedirect(auth: Auth): Promise<void> {
  let pending = false
  try { pending = sessionStorage.getItem(PENDING) === '1' } catch { /* no storage, no redirect to finish */ }
  if (!pending) return
  try {
    remember(await getRedirectResult(auth))
  } finally {
    try { sessionStorage.removeItem(PENDING) } catch { /* nothing to clean */ }
  }
}

/** Plain-language text for what can go wrong while asking for the permission. */
export function connectProblem(e: unknown): string | null {
  const code = (e as { code?: string })?.code
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null
  if (code === 'auth/popup-blocked') return 'Prohlížeč zablokoval okno s přihlášením. Povol vyskakovací okna pro tuhle stránku a zkus to znovu.'
  if (code === 'auth/access-denied' || code === 'auth/admin-restricted-operation') return 'Google přístup k Tabulkám nepovolil. Zkus to znovu, případně ho musí povolit správce firemního Google účtu.'
  return (e as Error)?.message || 'Přihlášení k Tabulkám se nepovedlo.'
}
