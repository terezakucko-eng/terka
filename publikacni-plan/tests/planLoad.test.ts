import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AKCE_HEADERS, PUBLIKACE_HEADERS } from '../src/data/planExample'
import type { RelayDoc } from '../src/data/planRelay'

/** Where the app gets the plan from: the script's copy in Firestore first, the spreadsheet only without it. */
const relay = vi.hoisted(() => ({ read: vi.fn<() => Promise<RelayDoc | null>>() }))
const sheets = vi.hoisted(() => ({ connected: false }))
vi.mock('../src/data/planRelay', () => ({ readRelay: relay.read }))
vi.mock('../src/google/sheetsAuth', () => ({ sheetsToken: () => (sheets.connected ? 'x' : null), dropSheetsToken: () => {}, onSheetsToken: () => () => {} }))

const copy = (checkedAt: number): RelayDoc => ({
  checkedAt,
  plan: {
    publikace: [PUBLIKACE_HEADERS, PUBLIKACE_HEADERS.map((h) => ({ Od: '1. 2. 2027', Název: 'Newsletter', Kanál: 'Newsletter', ID: 'P-1' })[h] ?? '')],
    akce: [AKCE_HEADERS],
    seznamy: [['Kanály'], ['Newsletter']],
    links: [null, null],
    gids: { Publikace: 11 },
  },
})

const load = async () => {
  const m = await import('../src/data/planSheet')
  await m.loadPlan()
  return m
}

describe('loading the plan', () => {
  beforeEach(() => {
    vi.resetModules()
    relay.read.mockReset()
    sheets.connected = false
  })

  it('shows the script’s copy without asking for Google Sheets', async () => {
    const at = Date.now() - 60_000
    relay.read.mockResolvedValue(copy(at))
    const s = (await load()).currentPlan()
    expect(s.via).toBe('relay')
    expect(s.at).toBe(at)
    expect(s.data?.publikace.map((p) => p.id)).toEqual(['P-1'])
    expect(s.gids).toEqual({ Publikace: 11 })
    expect(s.relayStaleSince).toBeNull()
  })

  it('asks for Google Sheets when there is no copy, and says when the script stopped', async () => {
    relay.read.mockResolvedValue(null)
    expect((await load()).currentPlan()).toMatchObject({ via: 'sheet', relayStaleSince: null, data: null, loading: false })
    vi.resetModules()
    const old = Date.now() - 2 * 60 * 60_000
    relay.read.mockResolvedValue(copy(old))
    expect((await load()).currentPlan()).toMatchObject({ via: 'sheet', relayStaleSince: old, data: null })
  })

  it('keeps the copy on screen when Firestore cannot be reached for a moment', async () => {
    relay.read.mockResolvedValue(copy(Date.now()))
    const m = await load()
    relay.read.mockRejectedValue(new Error('offline'))
    await m.loadPlan()
    expect(m.currentPlan()).toMatchObject({ via: 'relay', loading: false })
    expect(m.currentPlan().data?.publikace.length).toBe(1)
    expect(m.currentPlan().error).toMatch(/zkusí znovu/)
    // Back online: the error goes away.
    relay.read.mockResolvedValue(copy(Date.now()))
    await m.loadPlan()
    expect(m.currentPlan().error).toBeNull()
  })
})
