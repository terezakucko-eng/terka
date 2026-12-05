import { authOnOwnAddress } from '../config'

/**
 * How this browser signs in with Google. Phones and tablets leave the whole page for Google and come back
 * ('redirect'), computers open a window ('window'). Some browsers lose the half-finished sign-in on the way back
 * (seen in Chrome on an iPad): Firebase then shows its own page "missing initial state" and the person is stuck
 * there. The app notices it the next time it opens, because it left for Google a moment ago and nothing came back,
 * and from then on this browser signs in in a new tab instead. The choice is remembered in this browser only.
 */
export type SignInWay = 'redirect' | 'window'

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

/** This browser lost a sign-in on the way back from Google before, or the person chose the new tab themselves. */
export function windowPreferred(): boolean {
  try { return local()?.getItem(WAY) === 'window' } catch { return false }
}

export function rememberWay(way: SignInWay): void {
  try {
    if (way === 'window') local()?.setItem(WAY, 'window')
    else local()?.removeItem(WAY)
  } catch { /* the choice then lasts for this visit only */ }
}

/** Phones and tablets: a sign-in window opens there as another tab, so by default the page itself goes to Google. */
export const isTouchDevice = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

/**
 * Leaving the page for Google is only reliable with the sign-in helper on the app's own address (elsewhere, e.g. in
 * local development, the window stays), and only where it has not got lost before.
 */
export const signInWay = (): SignInWay => (authOnOwnAddress && isTouchDevice() && !windowPreferred() ? 'redirect' : 'window')

/** Any touch screen, also an iPad with a trackpad (that one reports a fine pointer). */
const hasTouch = (): boolean => isTouchDevice() || (typeof navigator !== 'undefined' && (navigator.maxTouchPoints ?? 0) > 0)

/** Offer the other way on the sign-in screen: on touch screens, and only where the page can leave for Google at all. */
export const canChooseWay = (): boolean => authOnOwnAddress && hasTouch()

export const LOST_SIGN_IN = 'Minulé přihlášení se v tomhle prohlížeči ztratilo cestou od Googlu zpátky. Zkus to znovu: přihlášení se teď otevře v novém panelu a po přihlášení se samo zavře.'
export const LOST_SHEETS = 'Připojení Tabulek se v tomhle prohlížeči ztratilo cestou od Googlu zpátky. Zkus to znovu: teď se otevře v novém panelu a po povolení se samo zavře.'
