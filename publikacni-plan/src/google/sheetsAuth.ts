import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, type Auth, type UserCredential } from 'firebase/auth'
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
/** A phone that left for Google and has not come back within this long is not waiting for an answer any more. */
const PENDING_MS = 15 * 60 * 1000

let token: { value: string; until: number } | null = null
let expiry: ReturnType<typeof setTimeout> | undefined
let hadToken = false
let redirectProblem: string | null = null
const listeners = new Set<() => void>()

const notify = () => listeners.forEach((l) => l())

export function sheetsToken(now = Date.now()): string | null {
  return token && token.until > now ? token.value : null
}

/** True once a token has been granted in this visit, even if it has run out since. */
export const hadSheetsToken = () => hadToken

/** Why coming back from Google did not give access (the person said no, or Google gave no token); null otherwise. */
export const sheetsRedirectProblem = () => redirectProblem
export function clearSheetsRedirectProblem(): void {
  if (redirectProblem === null) return
  redirectProblem = null
  notify()
}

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

// "I left for Google to ask for Sheets" is written to both kinds of browser storage: some phone browsers drop
// one of them while the page is away. The value is the time, so an old mark never swallows a later ordinary sign-in.
const stores = (): Storage[] => {
  const out: Storage[] = []
  try { out.push(sessionStorage) } catch { /* not available */ }
  try { out.push(localStorage) } catch { /* not available */ }
  return out
}

function markPending(now = Date.now()): void {
  for (const st of stores()) { try { st.setItem(PENDING, String(now)) } catch { /* the answer is then simply not recognised */ } }
}

function takePending(now = Date.now()): boolean {
  let pending = false
  for (const st of stores()) {
    try {
      const at = Number(st.getItem(PENDING))
      if (at > 0 && now - at < PENDING_MS) pending = true
      st.removeItem(PENDING)
    } catch { /* nothing to read or clean */ }
  }
  return pending
}

/**
 * Asks Google for permission to use Sheets as the signed-in person. Must run from a click, or browsers block the
 * window. On phones the page itself goes to Google and returns; `finishSheetsRedirect` picks the answer up.
 */
export async function connectSheets(auth: Auth, email: string): Promise<void> {
  const p = provider(email)
  clearSheetsRedirectProblem()
  if (authOnOwnAddress && isTouchDevice()) {
    markPending()
    await signInWithRedirect(auth, p)
    return
  }
  const result = await signInWithPopup(auth, p)
  if (!remember(result)) throw new Error('Google nevydal přístup k Tabulkám. Zkus to znovu a ve výzvě ho povol.')
}

/**
 * Call with the outcome of the ONE `getRedirectResult` the app makes when it starts. Firebase gives that outcome to
 * the first caller only (any later call gets null), so the app's own sign-in code must pass it on instead of
 * asking again. If the page went to Google for the Sheets permission, the token the person granted is stored here;
 * after an ordinary sign-in redirect nothing happens.
 */
export function finishSheetsRedirect(result: UserCredential | null, error?: unknown): void {
  if (!takePending()) return
  if (error) {
    redirectProblem = connectProblem(error) ?? 'Přihlášení k Tabulkám se nedokončilo. Zkus to znovu.'
    notify()
  } else if (!remember(result)) {
    redirectProblem = 'Google nevydal přístup k Tabulkám. Zkus to znovu a ve výzvě ho povol.'
    notify()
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
