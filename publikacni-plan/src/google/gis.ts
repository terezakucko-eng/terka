import { googleClientId } from '../config'

/**
 * Google's own sign-in window (Google Identity Services). Phones and tablets use it instead of Firebase's sign-in
 * pages: Firebase leaves for Google and has to find its half-finished sign-in again on the way back, and iPhones and
 * iPads lose it ("missing initial state", seen 5. 12. 2026 in Safari and Chrome). Google's window stays on Google
 * the whole time and hands the answer to the app directly, so there is nothing to lose on the way back.
 * The answer is an access token; Firebase signs in with it, or the app uses it for Google Sheets.
 */

const SRC = 'https://accounts.google.com/gsi/client'

interface TokenResponse {
  access_token?: string
  expires_in?: number | string
  scope?: string
  error?: string
  error_description?: string
}

interface TokenClient {
  requestAccessToken: () => void
}

interface Oauth2 {
  initTokenClient: (config: {
    client_id: string
    scope: string
    hd?: string
    hint?: string
    prompt?: string
    include_granted_scopes?: boolean
    callback: (r: TokenResponse) => void
    error_callback?: (e: { type?: string }) => void
  }) => TokenClient
  hasGrantedAllScopes: (r: TokenResponse, ...scopes: string[]) => boolean
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: Oauth2 } }
  }
}

const oauth2 = (): Oauth2 | undefined => (typeof window === 'undefined' ? undefined : window.google?.accounts?.oauth2)

let loading: Promise<void> | null = null

/** Loads Google's script once. Call it early (when a sign-in button appears), so the window can open right on the tap. */
export function loadGis(): Promise<void> {
  if (oauth2()) return Promise.resolve()
  if (loading) return loading
  if (typeof document === 'undefined') return Promise.reject(new Error('Bez prohlížeče se Google nenačte.'))
  loading = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SRC
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      s.remove()
      reject(new GisError('load_failed'))
    }
    document.head.appendChild(s)
  })
  return loading
}

/** Errors in the words the screens show. `code` follows Firebase where it means the same, so screens treat both alike. */
export class GisError extends Error {
  code: string
  constructor(type: string, detail?: string) {
    super(gisMessage(type, detail))
    this.name = 'GisError'
    this.code = type === 'popup_closed' ? 'auth/popup-closed-by-user' : type === 'popup_failed_to_open' ? 'auth/popup-blocked' : `gis/${type}`
  }
}

export function gisMessage(type: string, detail?: string): string {
  switch (type) {
    case 'popup_closed': return 'Okno Googlu se zavřelo dřív, než přihlášení skončilo.'
    case 'popup_failed_to_open': return 'Prohlížeč nepustil okno Googlu. Klepni na tlačítko ještě jednou, případně povol vyskakovací okna pro tuhle stránku.'
    case 'load_failed': return 'Nepodařilo se načíst přihlášení Googlu. Zkontroluj připojení k internetu a zkus to znovu.'
    case 'access_denied': return 'Google přístup nepovolil. Zkus to znovu a ve výzvě ho povol.'
    case 'no_token': return 'Google nevydal přístup. Zkus to znovu.'
    default: return `Přihlášení přes Google se nepovedlo${detail ? `: ${detail}` : ` (${type})`}.`
  }
}

export interface GoogleToken {
  token: string
  /** Seconds, as Google says. */
  expiresIn: number | null
  /** Every scope asked for was granted (a person can untick some). */
  allGranted: boolean
}

/**
 * Opens Google's window and resolves with an access token. Must start from a tap: the window opens right away when
 * the script is loaded already (see `loadGis`); otherwise it loads first and the browser may refuse the window.
 */
export async function googleToken(opts: { scope: string; hint?: string; hd?: string; prompt?: string }): Promise<GoogleToken> {
  if (!oauth2()) await loadGis()
  const api = oauth2()
  if (!api) throw new GisError('load_failed')
  return new Promise<GoogleToken>((resolve, reject) => {
    const client = api.initTokenClient({
      client_id: googleClientId,
      scope: opts.scope,
      ...(opts.hd ? { hd: opts.hd } : {}),
      ...(opts.hint ? { hint: opts.hint } : {}),
      ...(opts.prompt ? { prompt: opts.prompt } : {}),
      callback: (r) => {
        if (r.error) return reject(new GisError(r.error, r.error_description))
        if (!r.access_token) return reject(new GisError('no_token'))
        const exp = Number(r.expires_in)
        resolve({ token: r.access_token, expiresIn: Number.isFinite(exp) && exp > 0 ? exp : null, allGranted: api.hasGrantedAllScopes(r, ...opts.scope.split(' ')) })
      },
      error_callback: (e) => reject(new GisError(e?.type || 'unknown')),
    })
    client.requestAccessToken()
  })
}
