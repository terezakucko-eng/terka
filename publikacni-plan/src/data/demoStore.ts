/**
 * Stand-in for ./store in the preview build (vite --mode demo): the same API, without Firebase. Somebody is always
 * signed in and sees the money side; the plan is a made-up one (`planExample.ts`) kept in this page's memory, so
 * reloading the page starts it over.
 */
import type { User } from 'firebase/auth'
import { useMemo, useSyncExternalStore } from 'react'
import {
  type ChannelTracking, type Costs, DEFAULT_LISTS, DEFAULT_TRACKING, type FinanceAccess, hasCosts, type Lists, normalizeAccess, type Person, type Publikace,
  type PublikaceInput,
} from '../lib/model'
import { cleanTracking } from '../lib/tracking'
import { examplePlan } from './planExample'
import type { AuthState, ImportInfo, ImportResult, Live } from './store'

const DEMO_PERSON: Person = { uid: 'ukazka', name: 'Ukázkový uživatel', email: 'ukázka bez přihlášení' }
const DEMO_USER = { uid: DEMO_PERSON.uid, email: null, displayName: DEMO_PERSON.name, photoURL: null } as User

interface DB {
  publikace: Publikace[]
  costs: Map<string, Costs>
  lists: Lists
  tracking: ChannelTracking[]
  access: FinanceAccess
}

function seed(): DB {
  const { publikace, costs } = examplePlan()
  return { publikace, costs, lists: DEFAULT_LISTS, tracking: DEFAULT_TRACKING, access: { admins: [DEMO_PERSON.email], viewers: [] } }
}

let db: DB = seed()
const listeners = new Set<() => void>()
const commit = (patch: Partial<DB>) => {
  db = { ...db, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => { listeners.delete(l) }
}
const useDb = () => useSyncExternalStore(subscribe, () => db)

const newId = () => `ukazka-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

// ---------- přihlášení ----------

export function useAuth(): AuthState {
  return { status: 'in', user: DEMO_USER, person: DEMO_PERSON }
}

export async function signIn() {}
export async function signInTestUser() {}
export async function logOut() {}

// ---------- čtení ----------

export function usePublikace(enabled: boolean): Live<Publikace[]> {
  const { publikace } = useDb()
  return useMemo(() => ({ data: enabled ? publikace : null, error: null }), [publikace, enabled])
}

const NO_COSTS_MAP = new Map<string, Costs>()

export function useCosts(enabled: boolean): Map<string, Costs> {
  const { costs } = useDb()
  return enabled ? costs : NO_COSTS_MAP
}

export function useLists(enabled: boolean): Lists {
  const { lists } = useDb()
  return enabled ? lists : DEFAULT_LISTS
}

export function useTracking(enabled: boolean): ChannelTracking[] {
  const { tracking } = useDb()
  return enabled ? tracking : DEFAULT_TRACKING
}

export function useFinanceAccess(enabled: boolean): FinanceAccess | null {
  const { access } = useDb()
  return enabled ? access : null
}

// ---------- zápis ----------

const stamp = () => ({ updatedAt: Date.now(), updatedBy: DEMO_PERSON })

export async function savePublikace(input: PublikaceInput, id: string | null): Promise<string> {
  const { tracking: raw, ...rest } = input
  const tracking = cleanTracking(raw) ?? undefined
  const data = { ...rest, tracking }
  if (id) {
    commit({ publikace: db.publikace.map((p) => (p.id === id ? { ...p, ...data, ...stamp() } : p)) })
    return id
  }
  const created: Publikace = { id: newId(), ...data, createdAt: Date.now(), createdBy: DEMO_PERSON, ...stamp() }
  commit({ publikace: [...db.publikace, created] })
  return created.id
}

export async function saveCosts(id: string, costs: Costs | null): Promise<void> {
  const next = new Map(db.costs)
  if (!costs || !hasCosts(costs)) next.delete(id)
  else next.set(id, costs)
  commit({ costs: next })
}

export async function deletePublikace(id: string, withCosts: boolean): Promise<void> {
  const costs = new Map(db.costs)
  if (withCosts) costs.delete(id)
  commit({ publikace: db.publikace.filter((p) => p.id !== id), costs })
}

export async function saveLists(lists: Lists): Promise<void> {
  commit({ lists })
}

export async function saveTracking(tracking: ChannelTracking[]): Promise<void> {
  commit({ tracking })
}

export async function saveFinanceAccess(access: FinanceAccess): Promise<void> {
  commit({ access: normalizeAccess(access) })
}

export function useImportInfo(): ImportInfo | null {
  return null
}

/** The preview has no spreadsheet to move from. */
export async function importPlan(): Promise<ImportResult> {
  throw new Error('V ukázce se plán z tabulky nepřenáší.')
}
