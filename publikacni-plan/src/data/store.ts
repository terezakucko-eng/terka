import { getRedirectResult, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth'
import { useEffect, useState } from 'react'
import { allowedDomains, authOnOwnAddress, isAllowedEmail, useEmulators } from '../config'
import { finishSheetsRedirect } from '../google/sheetsAuth'
import { googleToken } from '../google/gis'
import { LOST_SIGN_IN, markLeft, rememberWay, SIGN_IN_MARK, signInWay, type SignInWay, takeLeft } from '../google/signInWay'
import { type Person } from '../lib/model'
import { auth } from './firebase'

/**
 * Sign-in to the app. The plan itself is not here: it lives in a Google spreadsheet (`planSheet.ts`). The Firestore
 * collections of the earlier versions (plan_*) stay as they were; this app no longer reads them.
 */

// ---------- přihlášení ----------

export type AuthState =
  | { status: 'loading' }
  | { status: 'out'; error?: string }
  | { status: 'in'; user: User; person: Person }

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ status: 'loading' })
  useEffect(() => onAuthStateChanged(auth, (user) => {
    if (!user) return setState((s) => (s.status === 'out' ? s : { status: 'out' }))
    if (!isAllowedEmail(user.email)) {
      void signOut(auth)
      return setState({ status: 'out', error: `Účet ${user.email} nemá přístup. Přihlas se firemním účtem (@${allowedDomains.join(', @')}).` })
    }
    setState({ status: 'in', user, person: { uid: user.uid, name: user.displayName || user.email || '', email: user.email || '' } })
  }), [])
  useEffect(() => {
    // Coming back from Google after signIn() left the page: success arrives through the listener above, a failure only here.
    // Firebase hands the outcome of the redirect to this one caller only, so the Sheets permission is passed on from here.
    getRedirectResult(auth).then(
      (result) => {
        finishSheetsRedirect(result)
        // The page left for Google a moment ago and nothing came back: the browser lost the sign-in on the way
        // (Firebase showed "missing initial state"). From now on this browser signs in in Google's window.
        if (takeLeft(SIGN_IN_MARK) && !result) {
          rememberWay('google')
          setState((s) => (s.status === 'in' ? s : { status: 'out', error: LOST_SIGN_IN }))
        }
      },
      (e: Error) => {
        takeLeft(SIGN_IN_MARK)
        finishSheetsRedirect(null, e)
        setState((s) => (s.status === 'in' ? s : { status: 'out', error: `Přihlášení se nepovedlo: ${e.message}` }))
      },
    )
  }, [])
  return state
}

const POPUP_UNAVAILABLE = ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment']

/** On a phone Google's own window, on a computer Firebase's window; the redirect as a fallback (see `signInWay`). */
export async function signIn(way: SignInWay = signInWay()): Promise<void> {
  if (way === 'google') {
    const hd = allowedDomains.length === 1 ? allowedDomains[0] : undefined
    const { token } = await googleToken({ scope: 'openid email profile', hd, prompt: 'select_account' })
    await signInWithCredential(auth, GoogleAuthProvider.credential(null, token))
    return
  }
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters(allowedDomains.length === 1 ? { hd: allowedDomains[0], prompt: 'select_account' } : { prompt: 'select_account' })
  if (way === 'redirect' && authOnOwnAddress) {
    markLeft(SIGN_IN_MARK)
    await signInWithRedirect(auth, provider)
    return
  }
  try {
    await signInWithPopup(auth, provider)
  } catch (e) {
    if (!authOnOwnAddress || !POPUP_UNAVAILABLE.includes((e as { code?: string }).code ?? '')) throw e
    markLeft(SIGN_IN_MARK)
    await signInWithRedirect(auth, provider)
  }
}

/** Emulator only: a fake Google account, so the app can be tried without real sign-in. */
export async function signInTestUser(email = `test@${allowedDomains[0]}`) {
  if (!useEmulators) throw new Error('Testovací přihlášení funguje jen s emulátory.')
  const token = JSON.stringify({ sub: email, email, email_verified: true, name: 'Testovací uživatel' })
  await signInWithCredential(auth, GoogleAuthProvider.credential(token))
}

export const logOut = () => signOut(auth)
