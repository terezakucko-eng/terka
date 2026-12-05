import { GoogleAuthProvider, signInWithPopup, signInWithRedirect, type Auth, type UserCredential } from 'firebase/auth'
import { allowedDomains } from '../config'
import { googleToken } from './gis'
import { LOST_SHEETS, markLeft, rememberWay, SHEETS_MARK, signInWay, takeLeft } from './signInWay'

/**
 * Access to the Google Sheets of the person who is signed in. Firebase signs people in with Google but only for
 * their identity; to read or write a spreadsheet the app asks Google for one more permission and keeps the answer
 * (an access token that lives about an hour) in memory only. Nothing about it is stored on a server.
 */
export const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets'

/** A token is treated as expired a little before Google says so. */
const LIFETIME_MS = 55 * 60 * 1000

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

export function setSheetsToken(value: string | null, now = Date.now(), lifetimeMs = LIFETIME_MS): void {
  token = value ? { value, until: now + Math.min(lifetimeMs, LIFETIME_MS) } : null
  if (value) hadToken = true
  clearTimeout(expiry)
  // Screens learn that the token ran out without having to ask for it.
  if (token) expiry = setTimeout(notify, token.until - now + 50)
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

function provider(email: string): GoogleAuthProvider {
  const p = new GoogleAuthProvider()
  p.addScope(SHEETS_SCOPE)
  p.setCustomParameters({ login_hint: email, ...(allowedDomains.length === 1 ? { hd: allowedDomains[0] } : {}) })
  return p
}

/**
 * Asks Google for permission to use Sheets as the signed-in person. Must run from a click, or browsers block the
 * window. On phones Google's own window asks (see `gis.ts`); if the person chose the redirect instead, the page goes
 * to Google and returns and `finishSheetsRedirect` picks the answer up.
 */
export async function connectSheets(auth: Auth, email: string): Promise<void> {
  clearSheetsRedirectProblem()
  const way = signInWay()
  if (way === 'google') {
    const r = await googleToken({ scope: SHEETS_SCOPE, hint: email, ...(allowedDomains.length === 1 ? { hd: allowedDomains[0] } : {}) })
    if (!r.allGranted) throw new Error('Google nevydal přístup k Tabulkám. Zkus to znovu a ve výzvě ho povol.')
    // Google says how long the token lives; a little is taken off, like for Firebase's tokens.
    setSheetsToken(r.token, Date.now(), r.expiresIn ? r.expiresIn * 1000 - 5 * 60 * 1000 : LIFETIME_MS)
    return
  }
  const p = provider(email)
  if (way === 'redirect') {
    markLeft(SHEETS_MARK)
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
 * after an ordinary sign-in redirect nothing happens. If the page left for Google and nothing came back, the browser
 * lost the half-finished sign-in on the way; it asks in a new tab from then on.
 */
export function finishSheetsRedirect(result: UserCredential | null, error?: unknown): void {
  if (!takeLeft(SHEETS_MARK)) return
  if (error) {
    redirectProblem = connectProblem(error) ?? 'Přihlášení k Tabulkám se nedokončilo. Zkus to znovu.'
    notify()
  } else if (!result) {
    rememberWay('google')
    redirectProblem = LOST_SHEETS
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
