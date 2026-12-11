import { authOnOwnAddress } from '../config'

/**
 * How this browser signs in with Google:
 * - 'window': Firebase's sign-in window (computers),
 * - 'google': Google's own sign-in window (`gis.ts`), the default on phones and tablets,
 * - 'redirect': the whole page goes to Google through Firebase's sign-in pages and comes back.
 *
 * Phones used the redirect until 5. 12. 2026. iPhones and iPads then started to lose the half-finished sign-in on
 * the way back: Firebase showed its own page "missing initial state" and the person was stuck there. Google's window
 * never comes back through the app's address, so it has nothing to lose. On other phones (Android) the redirect stays
 * as a fallback the person can choose under the sign-in button; iPhones and iPads never get it. If a redirect gets lost anyway, the app notices it the next time it opens
 * (it left for Google a moment ago and nothing came back) and goes back to Google's window in that browser.
 */
export type SignInWay = 'google' | 'redirect' | 'window'

/** Marks "the page left for Google": one for signing in, one for the Sheets permission. */
export const SIGN_IN_MARK = 'publikacni-plan:sign-in-redirect'
export const SHEETS_MARK = 'publikacni-plan:sheets-redirect'
const WAY = 'publikacni-plan:sign-in-way'
/** A page that left for Google and has not come back within this long is not waiting for an answer any more. */
const FRESH_MS = 15 * 60 * 1000

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

// The mark goes to both kinds of browser storage: some phone browsers drop one of them while the page is away.
function stores(): Store[] {
  const out: Store[] = []
  try { out.push(sessionStorage) } catch { /* not available */ }
  try { out.push(localStorage) } catch { /* not available */ }
  return out
}

function local(): Store | null {
  try { return localStorage } catch { return null }
}

/** The value is the time, so an old mark never swallows a later sign-in. */
export function markLeft(key: string, now = Date.now()): void {
  for (const st of stores()) { try { st.setItem(key, String(now)) } catch { /* the return is then simply not recognised */ } }
}

/** True if the page left for Google within the last 15 minutes. Reading uses the mark up. */
export function takeLeft(key: string, now = Date.now()): boolean {
  let left = false
  for (const st of stores()) {
    try {
      const at = Number(st.getItem(key))
      if (at > 0 && now - at < FRESH_MS) left = true
      st.removeItem(key)
    } catch { /* nothing to read or clean */ }
  }
  return left
}

/** Phones and tablets report a coarse pointer. */
export const isTouchDevice = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

/** Any touch screen, also an iPad with a trackpad (that one reports a fine pointer). */
const hasTouch = (): boolean => isTouchDevice() || (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0)

/**
 * iPhone and iPad, in any browser (they all run on Safari's engine), also an iPad that asks for desktop pages and
 * says it is a Mac. Firebase's redirect loses the sign-in there, so these never use it.
 */
export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent ?? ''
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 0)
}

/** The way the person chose on the sign-in screen in this browser, if any. */
function chosenWay(): SignInWay | null {
  try {
    const v = local()?.getItem(WAY)
    return v === 'google' || v === 'redirect' ? v : null
  } catch { return null }
}

export function rememberWay(way: SignInWay): void {
  try {
    if (way === 'google' || way === 'redirect') local()?.setItem(WAY, way)
    else local()?.removeItem(WAY)
  } catch { /* the choice then lasts for this visit only */ }
}

/**
 * Google's window and the redirect need the project's own address: Google knows only that one for this app, and
 * Firebase's sign-in pages run there. Elsewhere (local development, a preview) Firebase's window stays.
 */
export function signInWay(): SignInWay {
  if (!authOnOwnAddress || !hasTouch()) return 'window'
  if (isIos()) return 'google'
  return chosenWay() ?? 'google'
}

/**
 * Offer the other way on the sign-in screen: on touch screens on the project's own address, except iPhones and iPads.
 * There the redirect ends on Firebase's "missing initial state" page (still seen 5. 12. 2026 after Google's window
 * came), so offering it only leads people back to that page.
 */
export const canChooseWay = (): boolean => authOnOwnAddress && hasTouch() && !isIos()

/** The way offered under the sign-in button. */
export const otherWay = (way: SignInWay): SignInWay => (way === 'redirect' ? 'google' : 'redirect')

export const LOST_SIGN_IN = 'Minulé přihlášení se v tomhle prohlížeči ztratilo cestou od Googlu zpátky. Zkus to znovu: přihlášení se teď otevře v okně Googlu, které se po přihlášení samo zavře.'
export const LOST_SHEETS = 'Připojení Tabulek se v tomhle prohlížeči ztratilo cestou od Googlu zpátky. Zkus to znovu: teď se otevře v okně Googlu, které se po povolení samo zavře.'
