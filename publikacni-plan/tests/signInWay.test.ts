import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserCredential } from 'firebase/auth'

const fakeStorage = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

/** The module reads the address and the kind of screen when it loads, so each case loads it afresh. */
async function load({ host, touch }: { host: string; touch: boolean }) {
  vi.resetModules()
  vi.stubGlobal('location', { hostname: host })
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: touch && q === '(pointer: coarse)' }))
  vi.stubGlobal('sessionStorage', fakeStorage())
  vi.stubGlobal('localStorage', fakeStorage())
  return import('../src/google/signInWay')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('how this browser signs in', () => {
  it('leaves the page for Google on a phone, opens a window on a computer and on a preview address', async () => {
    expect((await load({ host: 'publikacni-plan.web.app', touch: true })).signInWay()).toBe('redirect')
    expect((await load({ host: 'publikacni-plan.web.app', touch: false })).signInWay()).toBe('window')
    // the sign-in helper is not on a preview address, so the page must not leave for it
    const preview = await load({ host: 'campaign-calendar-git-x.vercel.app', touch: true })
    expect(preview.signInWay()).toBe('window')
    expect(preview.canChooseWay()).toBe(false)
  })

  it('remembers a new tab for this browser once chosen, and can go back', async () => {
    const m = await load({ host: 'publikacni-plan.web.app', touch: true })
    expect(m.canChooseWay()).toBe(true)
    m.rememberWay('window')
    expect(m.windowPreferred()).toBe(true)
    expect(m.signInWay()).toBe('window')
    m.rememberWay('redirect')
    expect(m.signInWay()).toBe('redirect')
  })

  it('offers the other way on an iPad with a trackpad, which reports a fine pointer', async () => {
    const m = await load({ host: 'publikacni-plan.web.app', touch: false })
    expect(m.canChooseWay()).toBe(false)
    vi.stubGlobal('navigator', { maxTouchPoints: 5 })
    expect(m.canChooseWay()).toBe(true)
    expect(m.signInWay()).toBe('window')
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
  it('says so and asks in a new tab from then on', async () => {
    const way = await load({ host: 'publikacni-plan.web.app', touch: true })
    const sheets = await import('../src/google/sheetsAuth')
    way.markLeft(way.SHEETS_MARK)
    sheets.finishSheetsRedirect(null)
    expect(sheets.sheetsRedirectProblem()).toBe(way.LOST_SHEETS)
    expect(way.signInWay()).toBe('window')
    sheets.clearSheetsRedirectProblem()
  })

  it('does not count a Google answer without the permission as lost', async () => {
    const way = await load({ host: 'publikacni-plan.web.app', touch: true })
    const sheets = await import('../src/google/sheetsAuth')
    way.markLeft(way.SHEETS_MARK)
    sheets.finishSheetsRedirect({ _tokenResponse: { providerId: 'google.com' } } as unknown as UserCredential)
    expect(sheets.sheetsRedirectProblem()).toContain('Google nevydal přístup')
    expect(way.signInWay()).toBe('redirect')
    sheets.clearSheetsRedirectProblem()
  })
})
