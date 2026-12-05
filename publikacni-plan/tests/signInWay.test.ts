import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Auth, UserCredential } from 'firebase/auth'

const fakeStorage = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

/** The module reads the address when it loads, so each case loads it afresh. */
async function load({ host, touch }: { host: string; touch: boolean }) {
  vi.resetModules()
  vi.stubGlobal('location', { hostname: host })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: touch && q === '(pointer: coarse)' }))
  vi.stubGlobal('navigator', { maxTouchPoints: touch ? 5 : 0 })
  vi.stubGlobal('sessionStorage', fakeStorage())
  vi.stubGlobal('localStorage', fakeStorage())
  return import('../src/google/signInWay')
}

/** Google's script as the page sees it once loaded: answers with what `answer` gives for the scope asked. */
function fakeGoogle(answer: (scope: string) => Record<string, unknown> | { fail: string }) {
  const asked: Record<string, unknown>[] = []
  vi.stubGlobal('window', {
    google: {
      accounts: {
        oauth2: {
          initTokenClient: (cfg: { scope: string; callback: (r: unknown) => void; error_callback: (e: unknown) => void }) => {
            asked.push(cfg)
            return {
              requestAccessToken: () => {
                const r = answer(cfg.scope)
                if ('fail' in r) cfg.error_callback({ type: r.fail })
                else cfg.callback(r)
              },
            }
          },
          hasGrantedAllScopes: (r: { scope?: string }, ...scopes: string[]) => scopes.every((s) => (r.scope ?? '').split(' ').includes(s)),
        },
      },
    },
  })
  return asked
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('how this browser signs in', () => {
  it("uses Google's window on a phone, Firebase's window on a computer and on a preview address", async () => {
    expect((await load({ host: 'publikacni-plan.web.app', touch: true })).signInWay()).toBe('google')
    expect((await load({ host: 'publikacni-plan.web.app', touch: false })).signInWay()).toBe('window')
    // Google knows only the project's own address for this app, and Firebase's sign-in pages run only there
    const preview = await load({ host: 'campaign-calendar-git-x.vercel.app', touch: true })
    expect(preview.signInWay()).toBe('window')
    expect(preview.canChooseWay()).toBe(false)
  })

  it('remembers the redirect once chosen, and goes back', async () => {
    const m = await load({ host: 'publikacni-plan.web.app', touch: true })
    expect(m.canChooseWay()).toBe(true)
    expect(m.otherWay('google')).toBe('redirect')
    m.rememberWay('redirect')
    expect(m.signInWay()).toBe('redirect')
    expect(m.otherWay('redirect')).toBe('google')
    m.rememberWay('google')
    expect(m.signInWay()).toBe('google')
  })

  it("counts an iPad with a trackpad as a touch screen (it reports a fine pointer)", async () => {
    const m = await load({ host: 'publikacni-plan.web.app', touch: false })
    expect(m.canChooseWay()).toBe(false)
    vi.stubGlobal('navigator', { maxTouchPoints: 5 })
    expect(m.canChooseWay()).toBe(true)
    expect(m.signInWay()).toBe('google')
  })

  it('recognises a return from Google only once and only within 15 minutes, from either storage', async () => {
    const m = await load({ host: 'publikacni-plan.web.app', touch: true })
    const now = Date.parse('2026-12-05T08:00:00Z')
    m.markLeft(m.SIGN_IN_MARK, now)
    expect(m.takeLeft(m.SIGN_IN_MARK, now + 60_000)).toBe(true)
    expect(m.takeLeft(m.SIGN_IN_MARK, now + 60_000)).toBe(false)
    m.markLeft(m.SIGN_IN_MARK, now)
    expect(m.takeLeft(m.SIGN_IN_MARK, now + 16 * 60_000)).toBe(false)
    // a phone browser that dropped the tab's storage on the way still has the other one
    m.markLeft(m.SIGN_IN_MARK, now)
    sessionStorage.removeItem(m.SIGN_IN_MARK)
    expect(m.takeLeft(m.SIGN_IN_MARK, now + 60_000)).toBe(true)
    // the two marks do not mix
    m.markLeft(m.SHEETS_MARK, now)
    expect(m.takeLeft(m.SIGN_IN_MARK, now + 60_000)).toBe(false)
    expect(m.takeLeft(m.SHEETS_MARK, now + 60_000)).toBe(true)
  })
})

describe('a Sheets permission lost on the way back from Google', () => {
  it("says so and goes back to Google's window", async () => {
    const way = await load({ host: 'publikacni-plan.web.app', touch: true })
    const sheets = await import('../src/google/sheetsAuth')
    way.rememberWay('redirect')
    way.markLeft(way.SHEETS_MARK)
    sheets.finishSheetsRedirect(null)
    expect(sheets.sheetsRedirectProblem()).toBe(way.LOST_SHEETS)
    expect(way.signInWay()).toBe('google')
    sheets.clearSheetsRedirectProblem()
  })

  it('does not count a Google answer without the permission as lost', async () => {
    const way = await load({ host: 'publikacni-plan.web.app', touch: true })
    const sheets = await import('../src/google/sheetsAuth')
    way.rememberWay('redirect')
    way.markLeft(way.SHEETS_MARK)
    sheets.finishSheetsRedirect({ _tokenResponse: { providerId: 'google.com' } } as unknown as UserCredential)
    expect(sheets.sheetsRedirectProblem()).toContain('Google nevydal přístup')
    expect(way.signInWay()).toBe('redirect')
    sheets.clearSheetsRedirectProblem()
  })
})

describe("Google's own window", () => {
  it('hands back the token, how long it lives and whether everything asked for was granted', async () => {
    vi.resetModules()
    const asked = fakeGoogle((scope) => ({ access_token: 'tok-1', expires_in: '3599', scope }))
    const { googleToken } = await import('../src/google/gis')
    await expect(googleToken({ scope: 'openid email profile', hd: 'ruzovyslon.cz', prompt: 'select_account' })).resolves.toEqual({ token: 'tok-1', expiresIn: 3599, allGranted: true })
    expect(asked[0]).toMatchObject({ scope: 'openid email profile', hd: 'ruzovyslon.cz', prompt: 'select_account' })
    expect(asked[0]).not.toHaveProperty('hint')
  })

  it('explains in Czech what went wrong and stays quiet when the person closed the window', async () => {
    vi.resetModules()
    let fail = 'popup_closed'
    fakeGoogle(() => ({ fail }))
    const { googleToken } = await import('../src/google/gis')
    await expect(googleToken({ scope: 'openid' })).rejects.toMatchObject({ code: 'auth/popup-closed-by-user' })
    fail = 'popup_failed_to_open'
    await expect(googleToken({ scope: 'openid' })).rejects.toMatchObject({ code: 'auth/popup-blocked' })
  })

  it('connects Sheets on a phone without leaving the page, and refuses a half-granted permission', async () => {
    const way = await load({ host: 'publikacni-plan.web.app', touch: true })
    let scope = 'https://www.googleapis.com/auth/spreadsheets'
    const asked = fakeGoogle(() => ({ access_token: 'sheets-tok', expires_in: 3599, scope }))
    const sheets = await import('../src/google/sheetsAuth')
    expect(way.signInWay()).toBe('google')
    await sheets.connectSheets({} as Auth, 'kdo@ruzovyslon.cz')
    expect(sheets.sheetsToken()).toBe('sheets-tok')
    // Google's own lifetime (an hour) minus five minutes
    expect(sheets.sheetsToken(Date.now() + 54 * 60_000)).toBe('sheets-tok')
    expect(sheets.sheetsToken(Date.now() + 56 * 60_000)).toBeNull()
    expect(asked[0]).toMatchObject({ hint: 'kdo@ruzovyslon.cz', hd: 'ruzovyslon.cz' })
    sheets.dropSheetsToken()
    scope = 'openid'
    await expect(sheets.connectSheets({} as Auth, 'kdo@ruzovyslon.cz')).rejects.toThrow('Google nevydal přístup k Tabulkám')
    expect(sheets.sheetsToken()).toBeNull()
  })
})
