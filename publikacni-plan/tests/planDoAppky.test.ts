import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { collect, rowCount, type SheetsCalls } from '../scripts/apps-script/plan-do-appky/core'
import { problem } from '../scripts/apps-script/plan-do-appky/main'
import { buildPlanDoAppky, OUT } from '../scripts/apps-script/build-plan-do-appky.mjs'
import { AKCE_HEADERS, PUBLIKACE_HEADERS } from '../src/data/planExample'
import { readRelay, relayDocOf } from '../src/data/planRelay'
import { RELAY_FORMAT, RELAY_STALE_MS, relayCostsOf, relayFresh, relayPlanOf, splitCosts, withCosts } from '../src/lib/relay'
import { parsePlan, withLinks } from '../src/lib/sheetPlan'

const BC = 'https://example.com/basecamp/todo'
const row = (headers: string[], cells: Record<string, string>) => headers.map((h) => cells[h] ?? '')

/**
 * A spreadsheet in memory that answers right away, like the Sheets calls of the Apps Script: values cut after the
 * last filled cell and row, addresses behind texts by position, and the updates the script sends.
 */
function fakeSheets(tabs: Record<string, string[][]>, gids: Record<string, number>) {
  const links: Record<string, (string | null)[][]> = Object.fromEntries(Object.keys(tabs).map((t) => [t, []]))
  const calls = { update: 0, batchUpdate: 0 }
  const area = (range: string) => {
    const m = /^(?:'((?:[^']|'')+)'|([^!]+))!([A-Z]+)(\d+)?:([A-Z]+)(\d+)?$/.exec(range)
    if (!m) throw new Error(`Bad range: ${range}`)
    const col = (s: string) => [...s].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
    return { tab: (m[1] ?? m[2]).replace(/''/g, "'"), c1: col(m[3]), r1: Number(m[4] ?? 1) - 1, c2: col(m[5]), r2: m[6] ? Number(m[6]) - 1 : 99999 }
  }
  function read<T>(grid: T[][], range: string, empty: (v: T | undefined) => boolean): T[][] {
    const { c1, r1, c2, r2 } = area(range)
    const rows: T[][] = []
    for (let r = r1; r <= Math.min(r2, grid.length - 1); r++) {
      // The API answers with full rows (an empty cell is {} or ""), never with holes.
      const cells = Array.from((grid[r] ?? []).slice(c1, c2 + 1))
      while (cells.length && empty(cells[cells.length - 1])) cells.pop()
      rows.push(cells)
    }
    while (rows.length && !rows[rows.length - 1].length) rows.pop()
    return rows
  }
  const api: SheetsCalls = {
    batchGet: (ranges) => ranges.map((r) => read(tabs[area(r).tab], r, (v) => !v)),
    hyperlinks: (ranges) => ranges.map((r) => read(links[area(r).tab], r, (v) => v == null)),
    sheetIds: () => gids,
    update(range, values) {
      calls.update++
      const { tab, c1, r1 } = area(range)
      values.forEach((cells, i) => cells.forEach((v, j) => {
        if (v === null) return
        const target = tabs[tab][r1 + i]
        while (target.length <= c1 + j) target.push('')
        target[c1 + j] = v
      }))
    },
    batchUpdate(requests) {
      calls.batchUpdate++
      type Req = { updateCells: { range: { sheetId: number; startRowIndex: number; startColumnIndex: number }; rows: { values: { userEnteredValue: { stringValue: string }; textFormatRuns: { format: { link: { uri: string } } }[] }[] }[] } }
      for (const { updateCells: { range, rows } } of requests as Req[]) {
        const tab = Object.keys(gids).find((t) => gids[t] === range.sheetId)!
        const cell = rows[0].values[0]
        tabs[tab][range.startRowIndex][range.startColumnIndex] = cell.userEnteredValue.stringValue
        const target = (links[tab][range.startRowIndex] ??= [])
        target[range.startColumnIndex] = cell.textFormatRuns[0].format.link.uri
      }
    },
  }
  return { api, tabs, calls }
}

const sheet = () => fakeSheets({
  Publikace: [
    PUBLIKACE_HEADERS,
    row(PUBLIKACE_HEADERS, { Od: '1. 2. 2027', Název: 'Newsletter Valentýn', Kanál: 'Newsletter', Basecamp: BC }),
    row(PUBLIKACE_HEADERS, { Od: '3. 2. 2027', Název: 'SMS Valentýn', Kanál: 'SMS', ID: 'P-HOTOVO' }),
  ],
  Akce: [AKCE_HEADERS, row(AKCE_HEADERS, { Od: '1. 2. 2027', Do: '14. 2. 2027', Název: 'Valentýn', Typ: 'Hlavní kampaň', 'Náklady Brand (Kč)': '120000', 'Za co (náklady)': 'TV', Grafika: 'https://example.com/g' })],
  Seznamy: [['Typy akcí', 'Kanály'], ['Hlavní kampaň', 'Newsletter'], ['', 'SMS']],
}, { Publikace: 11, Akce: 22, Seznamy: 33 })

const ID = PUBLIKACE_HEADERS.indexOf('ID'), BASECAMP = PUBLIKACE_HEADERS.indexOf('Basecamp')

describe('Apps Script "Plán do appky"', () => {
  it('fills missing IDs and shortens links like the app, then sends what the sheet holds afterwards', () => {
    const { api, tabs, calls } = sheet()
    const before = parsePlan({ publikace: tabs.Publikace, akce: tabs.Akce, seznamy: tabs.Seznamy })
    const { plan, tidied } = collect(api)
    expect(tidied).toBe(4)
    expect(calls).toEqual({ update: 2, batchUpdate: 1 })
    // The sheet got the IDs the app made up for those rows, so links to them keep working.
    expect(tabs.Publikace[1][ID]).toBe(before.publikace[0].id)
    expect(tabs.Akce[1][AKCE_HEADERS.indexOf('ID')]).toBe(before.akce[0].id)
    expect(tabs.Publikace[2][ID]).toBe('P-HOTOVO')
    // The link cell shows the column's name, with the address behind it; the copy carries both.
    expect(plan.publikace[1][BASECAMP]).toBe('Basecamp')
    expect(plan.links[0]?.[1]?.[BASECAMP]).toBe(BC)
    expect(plan.gids).toEqual({ Publikace: 11, Akce: 22, Seznamy: 33 })

    // The app reads the copy exactly like the sheet: the address is back, the IDs are the stored ones.
    const data = parsePlan({ publikace: withLinks(plan.publikace, plan.links[0]), akce: withLinks(plan.akce, plan.links[1]), seznamy: plan.seznamy })
    expect(data.publikace.map((p) => p.id)).toEqual(before.publikace.map((p) => p.id))
    expect(data.publikace[0].links.basecamp).toBe(BC)
    expect(data.fills).toEqual([])
    expect(rowCount(plan.publikace)).toBe(2)

    // Nothing is left to tidy on the next run.
    expect(collect(api).tidied).toBe(0)
    expect(calls).toEqual({ update: 2, batchUpdate: 1 })
  })

  it('sends money only in the document for the finance list', () => {
    const { plan } = collect(sheet().api)
    const { open, costs } = splitCosts(plan)
    const parse = (p: typeof plan) => parsePlan({ publikace: withLinks(p.publikace, p.links[0]), akce: withLinks(p.akce, p.links[1]), seznamy: p.seznamy })
    // The team's copy has no money columns at all: costs are unknown, not zero, and nothing of them is in the JSON.
    expect(open.akce[0]).not.toContain('Náklady Brand (Kč)')
    expect(JSON.stringify(open)).not.toMatch(/120000|"TV"/)
    const team = parse(open).akce[0]
    expect(team.costs).toBeUndefined()
    // Columns after the dropped ones keep their links.
    expect(team.links.graphics).toBe('https://example.com/g')
    expect(team.id).toBe(parse(plan).akce[0].id)
    // The finance list gets the whole Akce tab back.
    const finance = parse(withCosts(open, costs)).akce[0]
    expect(finance.costs).toMatchObject({ brand: 120000, note: 'TV' })
    expect(finance.links.graphics).toBe('https://example.com/g')
    expect(withCosts(open, null)).toBe(open)
  })

  it('still sends the plan when the addresses behind texts cannot be read', () => {
    const { api } = sheet()
    const { plan } = collect({ ...api, hyperlinks: () => { throw new Error('nope') } })
    expect(plan.links).toEqual([null, null])
    expect(plan.publikace.length).toBe(3)
  })

  it('explains what to do when Google refuses', () => {
    const body = (message: string) => JSON.stringify({ error: { message } })
    expect(problem(403, body('Missing or insufficient permissions.'), 'firestore')).toMatch(/Cloud Datastore User/)
    expect(problem(403, body('Caller does not have required permission to use project publikacni-plan. Grant the caller the roles/serviceusage.serviceUsageConsumer role'), 'firestore')).toMatch(/Service Usage Consumer/)
    expect(problem(403, body('Cloud Firestore API has not been used in project 1 before or it is disabled.'), 'firestore')).toMatch(/Cloud Firestore API/)
    expect(problem(403, body('The caller does not have permission'), 'sheets')).toMatch(/přístup k tabulce/)
    expect(problem(503, 'x', 'sheets')).toMatch(/zkusí znovu/)
  })

  it('is pasted into Apps Script exactly as this code builds it', async () => {
    expect(readFileSync(OUT, 'utf8'), 'Spusťte npm run build:apps-script').toBe(await buildPlanDoAppky())
  })
})

describe('the plan in Firestore', () => {
  const plan = { format: RELAY_FORMAT, publikace: [['Od', 'Název'], ['1. 2. 2027', 'Newsletter – ěščřžýáíé']], akce: [['Od', 'Název']], seznamy: [], links: [[[], [null]], null], gids: { Publikace: 1 } }
  // What the script writes: UTF-8, gzip, base64 (Utilities.gzip in Apps Script makes a standard gzip file).
  const packed = (value: unknown) => gzipSync(Buffer.from(JSON.stringify(value), 'utf8')).toString('base64')
  const doc = (value: unknown, checkedAt = '2026-12-06T16:40:00Z') => ({ fields: { data: { stringValue: packed(value) }, checkedAt: { timestampValue: checkedAt }, format: { integerValue: '1' } } })

  it('unpacks what the script sends', async () => {
    const got = await relayDocOf(doc(plan))
    expect(got?.checkedAt).toBe(Date.parse('2026-12-06T16:40:00Z'))
    expect(got?.plan.publikace[1][1]).toBe('Newsletter – ěščřžýáíé')
    expect(got?.plan.links).toEqual([[[], [null]], null])
    expect(got?.plan.gids).toEqual({ Publikace: 1 })
  })

  it('ignores a document of another version, a damaged one and one without a plan', async () => {
    expect(await relayDocOf(doc({ ...plan, format: 2 }))).toBeNull()
    expect(await relayDocOf(doc({ ...plan, publikace: [[1]] }))).toBeNull()
    expect(await relayDocOf({ fields: { data: { stringValue: 'bm90IGd6aXA=' }, checkedAt: { timestampValue: '2026-12-06T16:40:00Z' } } })).toBeNull()
    expect(await relayDocOf({ fields: { checkedAt: { timestampValue: '2026-12-06T16:40:00Z' } } })).toBeNull()
    expect(relayPlanOf({ ...plan, links: 'x' })?.links).toEqual([null, null])
  })

  it('reads the documents with the Firebase sign-in and treats a missing or forbidden one as none', async () => {
    const money = { format: RELAY_FORMAT, akce: [['Od', 'Název', 'Náklady Brand'], ['1. 2. 2027', 'Valentýn', '100']], links: [[], [null, null, null]] }
    const answer = (status: number, moneyStatus = status) => async (url: string | URL | Request) =>
      String(url).endsWith('/naklady') ? new Response(JSON.stringify(doc(money)), { status: moneyStatus }) : new Response(JSON.stringify(doc(plan)), { status })
    const signIn = async () => 'abc'
    const headers: string[] = []
    const got = await readRelay(signIn, async (url, init) => {
      headers.push(new Headers(init?.headers).get('Authorization') ?? '')
      return answer(200)(url)
    })
    expect(headers).toEqual(['Bearer abc', 'Bearer abc'])
    expect(got?.plan.publikace.length).toBe(2)
    expect(got?.plan.akce[0]).toContain('Náklady Brand')
    // Someone outside the finance list gets the plan without money.
    const team = await readRelay(signIn, answer(200, 403))
    expect(team?.plan.akce).toEqual(plan.akce)
    expect(await readRelay(signIn, answer(200, 404))).not.toBeNull()
    expect(await readRelay(signIn, answer(404))).toBeNull()
    expect(await readRelay(signIn, answer(403))).toBeNull()
    expect(await readRelay(async () => null, answer(200))).toBeNull()
    await expect(readRelay(signIn, answer(503))).rejects.toThrow()
    await expect(readRelay(signIn, answer(200, 503))).rejects.toThrow()
    expect(relayCostsOf({ ...money, format: 2 })).toBeNull()
  })

  it('counts a copy as fresh only while the script keeps looking at the sheet', () => {
    const now = Date.parse('2026-12-06T17:00:00Z')
    expect(relayFresh(now - 60_000, now)).toBe(true)
    expect(relayFresh(now - RELAY_STALE_MS - 1, now)).toBe(false)
    expect(relayFresh(now + 60 * 60_000, now)).toBe(false)
    expect(relayFresh(null, now)).toBe(false)
  })
})
