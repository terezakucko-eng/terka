import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserCredential } from 'firebase/auth'
import { clearSheetsRedirectProblem, dropSheetsToken, finishSheetsRedirect, setSheetsToken, sheetsRedirectProblem, sheetsToken } from '../src/google/sheetsAuth'
import { restSheets, SheetsError } from '../src/google/sheetsRest'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  dropSheetsToken()
  clearSheetsRedirectProblem()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Sheets token', () => {
  it('lives for under an hour and can be dropped', () => {
    const t0 = 1_000_000
    setSheetsToken('abc', t0)
    expect(sheetsToken(t0 + 10 * 60_000)).toBe('abc')
    expect(sheetsToken(t0 + 56 * 60_000)).toBeNull()
    setSheetsToken('abc')
    dropSheetsToken()
    expect(sheetsToken()).toBeNull()
  })
})

describe('Sheets REST client', () => {
  it('reads one range as displayed text, encodes sheet names and sends the token', async () => {
    const fetcher = vi.fn(async () => json({ range: 'x', values: [['a', 1, null], ['b']] }))
    const sheets = restSheets('SPREAD', () => 'tok', fetcher as unknown as typeof fetch)
    expect(await sheets.get("'2026_12 Přehled trhů'!A2:F8")).toEqual([['a', '1', ''], ['b']])
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/spreadsheets/SPREAD/values/' + encodeURIComponent("'2026_12 Přehled trhů'!A2:F8"))
    expect(url).toContain('valueRenderOption=FORMATTED_VALUE')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok')
  })

  it('treats an empty range as an empty list and keeps the order of a batch', async () => {
    const fetcher = vi.fn(async () => json({ valueRanges: [{ range: 'A' }, { range: 'B', values: [['x']] }] }))
    const sheets = restSheets('S', () => 'tok', fetcher as unknown as typeof fetch)
    expect(await sheets.batchGet(['A1:A2', 'B1:B2'])).toEqual([[], [['x']]])
    expect(await sheets.batchGet([])).toEqual([])
    expect((fetcher.mock.calls[0] as unknown as [string])[0]).toContain('ranges=A1%3AA2&ranges=B1%3AB2')
  })

  it('writes with PUT, keeps null cells as null and enters values as a person would type them', async () => {
    const fetcher = vi.fn(async () => json({}))
    const sheets = restSheets('S', () => 'tok', fetcher as unknown as typeof fetch)
    await sheets.update('Aktivity!A5:C5', [['x', null, 3]])
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('valueInputOption=USER_ENTERED')
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body as string)).toEqual({ range: 'Aktivity!A5:C5', majorDimension: 'ROWS', values: [['x', null, 3]] })
  })

  it('reads the links behind texts tab by tab, whatever order Google lists the tabs in', async () => {
    const fetcher = vi.fn(async () => json({ sheets: [
      { properties: { title: 'Publikace' }, data: [{ rowData: [{}, { values: [{}, { hyperlink: 'https://example.com/p' }] }] }] },
      { properties: { title: 'Akce' }, data: [{ rowData: [{ values: [{ hyperlink: 'https://example.com/a' }] }] }] },
    ] }))
    const sheets = restSheets('S', () => 'tok', fetcher as unknown as typeof fetch)
    expect(await sheets.hyperlinks(["'Akce'!A1:AZ", "'Publikace'!A1:AZ", 'Seznamy!A1:Z'])).toEqual([
      [['https://example.com/a']],
      [[], [null, 'https://example.com/p']],
      [],
    ])
    const url = (fetcher.mock.calls[0] as unknown as [string])[0]
    expect(url).toContain('fields=sheets.properties.title%2Csheets.data.rowData.values.hyperlink')
    expect(url).toContain("?ranges='Akce'!A1%3AAZ&ranges='Publikace'!A1%3AAZ&")
  })

  it('sends changes of cells as one batch update', async () => {
    const fetcher = vi.fn(async () => json({}))
    const sheets = restSheets('S', () => 'tok', fetcher as unknown as typeof fetch)
    await sheets.batchUpdate([{ updateCells: { fields: 'userEnteredValue' } }])
    await sheets.batchUpdate([])
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://sheets.googleapis.com/v4/spreadsheets/S:batchUpdate')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ requests: [{ updateCells: { fields: 'userEnteredValue' } }] })
  })

  it('asks for a new connection when there is no token or Google refuses it', async () => {
    await expect(restSheets('S', () => null).get('A1')).rejects.toMatchObject({ code: 'needs_reauth' })
    const refused = restSheets('S', () => 'tok', (async () => json({ error: { message: 'bad token' } }, 401)) as unknown as typeof fetch)
    await expect(refused.get('A1')).rejects.toMatchObject({ code: 'needs_reauth' })
  })

  it('explains the setup problems a person can fix', async () => {
    const answer = (status: number, message: string) => restSheets('S', () => 't', (async () => json({ error: { message } }, status)) as unknown as typeof fetch)
    await expect(answer(403, 'Google Sheets API has not been used in project 1 before or it is disabled.').get('A1')).rejects.toMatchObject({ code: 'api_disabled' })
    await expect(answer(403, 'The caller does not have permission').get('A1')).rejects.toMatchObject({ code: 'forbidden' })
    await expect(answer(403, 'Request had insufficient authentication scopes.').get('A1')).rejects.toMatchObject({ code: 'needs_reauth' })
    await expect(answer(404, 'Requested entity was not found.').get('A1')).rejects.toMatchObject({ code: 'not_found' })
    await expect(answer(400, "Unable to parse range: '2027_01 Přehled trhů'!A2:F8").get('A1')).rejects.toMatchObject({ code: 'range_not_found' })
    await expect(answer(400, 'Range (X!A1:B2) exceeds grid limits. Max rows: 1000').update('X!A1:B2', [['a']])).rejects.toMatchObject({ code: 'sheet_full' })
  })

  it('retries a read once when Google is busy, but never a write', async () => {
    vi.useFakeTimers()
    let calls = 0
    const flaky = restSheets('S', () => 't', (async () => (++calls === 1 ? json({ error: { message: 'busy' } }, 429) : json({ values: [['ok']] }))) as unknown as typeof fetch)
    const read = flaky.get('A1')
    await vi.advanceTimersByTimeAsync(3000)
    expect(await read).toEqual([['ok']])
    expect(calls).toBe(2)

    let writes = 0
    const busy = restSheets('S', () => 't', (async () => { writes++; return json({ error: { message: 'busy' } }, 429) }) as unknown as typeof fetch)
    await expect(busy.update('A1', [['x']])).rejects.toBeInstanceOf(SheetsError)
    expect(writes).toBe(1)
  })
})

describe('Coming back from Google on a phone', () => {
  const KEY = 'publikacni-plan:sheets-redirect'
  const fakeStorage = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
  }
  // what Firebase hands back after a redirect: the Google access token sits in the token response
  const granted = (token: string | undefined) => ({ _tokenResponse: { oauthAccessToken: token, providerId: 'google.com' } }) as unknown as UserCredential

  it('stores the token when the page had left for the Sheets permission', () => {
    const session = fakeStorage()
    vi.stubGlobal('sessionStorage', session)
    vi.stubGlobal('localStorage', fakeStorage())
    session.setItem(KEY, String(Date.now()))
    finishSheetsRedirect(granted('tok-123'))
    expect(sheetsToken()).toBe('tok-123')
    expect(sheetsRedirectProblem()).toBeNull()
    // the mark is used up: a later ordinary sign-in redirect does not replace the token
    finishSheetsRedirect(granted('other'))
    expect(sheetsToken()).toBe('tok-123')
  })

  it('still recognises the answer when the phone kept only one of the two storages', () => {
    const local = fakeStorage()
    vi.stubGlobal('sessionStorage', fakeStorage())
    vi.stubGlobal('localStorage', local)
    local.setItem(KEY, String(Date.now()))
    finishSheetsRedirect(granted('tok-local'))
    expect(sheetsToken()).toBe('tok-local')
  })

  it('ignores an ordinary sign-in redirect and a mark that is too old', () => {
    const session = fakeStorage()
    vi.stubGlobal('sessionStorage', session)
    vi.stubGlobal('localStorage', fakeStorage())
    finishSheetsRedirect(granted('plain-sign-in'))
    expect(sheetsToken()).toBeNull()
    session.setItem(KEY, String(Date.now() - 20 * 60_000))
    finishSheetsRedirect(granted('late'))
    expect(sheetsToken()).toBeNull()
    expect(sheetsRedirectProblem()).toBeNull()
  })

  it('says why when Google came back without the permission', () => {
    const session = fakeStorage()
    vi.stubGlobal('sessionStorage', session)
    vi.stubGlobal('localStorage', fakeStorage())
    session.setItem(KEY, String(Date.now()))
    finishSheetsRedirect(granted(undefined))
    expect(sheetsToken()).toBeNull()
    expect(sheetsRedirectProblem()).toContain('Google nevydal přístup')
    clearSheetsRedirectProblem()
    expect(sheetsRedirectProblem()).toBeNull()
  })

  it('explains an error from Google, with a general sentence when there is nothing more specific to say', () => {
    const session = fakeStorage()
    vi.stubGlobal('sessionStorage', session)
    vi.stubGlobal('localStorage', fakeStorage())
    session.setItem(KEY, String(Date.now()))
    finishSheetsRedirect(null, { code: 'auth/access-denied' })
    expect(sheetsRedirectProblem()).toContain('nepovolil')
    clearSheetsRedirectProblem()
    session.setItem(KEY, String(Date.now()))
    finishSheetsRedirect(null, { code: 'auth/cancelled-popup-request' })
    expect(sheetsRedirectProblem()).toContain('nedokončilo')
  })
})
