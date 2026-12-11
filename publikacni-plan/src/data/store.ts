import { getRedirectResult, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth'
import {
  addDoc, collection, deleteDoc, deleteField, doc, getDocs, onSnapshot, setDoc, updateDoc, writeBatch,
  type DocumentData, type QuerySnapshot, type WriteBatch,
} from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { allowedDomains, authOnOwnAddress, isAllowedEmail, useEmulators } from '../config'
import { finishSheetsRedirect } from '../google/sheetsAuth'
import { googleToken } from '../google/gis'
import { LOST_SIGN_IN, markLeft, rememberWay, SIGN_IN_MARK, signInWay, type SignInWay, takeLeft } from '../google/signInWay'
import { type SheetImport } from '../lib/importSheet'
import {
  type ChannelTracking, type Costs, DEFAULT_LISTS, DEFAULT_TRACKING, emptyLinks, type FinanceAccess, groupChannels, groupOf, hasCosts, type Lists,
  NO_ACCESS, normalizeAccess, type Person, type Publikace, type PublikaceInput, type Tracking,
} from '../lib/model'
import { cleanTracking } from '../lib/tracking'
import { auth, db } from './firebase'

/**
 * Sign-in and the plan in Firestore: publications (plan_publikace), their costs (plan_costs, only for the people on
 * the money list in plan_access/finance), the lists of the form and filters (plan_settings/lists) and what the
 * channels track (plan_settings/tracking).
 */

export const COL = { publikace: 'plan_publikace', costs: 'plan_costs', settings: 'plan_settings', access: 'plan_access' } as const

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

// ---------- čtení ----------

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** A stored publication with every field present; fields of older versions (akceId, team…) are left out. */
export function toPublikace(id: string, raw: DocumentData): Publikace {
  const tracking = toTracking(raw.tracking)
  return {
    id,
    name: text(raw.name),
    dateFrom: text(raw.dateFrom),
    dateTo: text(raw.dateTo) || text(raw.dateFrom),
    channels: strings(raw.channels),
    domains: strings(raw.domains),
    stores: strings(raw.stores),
    description: text(raw.description),
    links: { ...emptyLinks(), ...(raw.links ?? {}) },
    ready: raw.ready === true,
    ...(tracking ? { tracking } : {}),
    createdAt: raw.createdAt,
    createdBy: raw.createdBy,
    updatedAt: raw.updatedAt,
    updatedBy: raw.updatedBy,
  }
}

/** Saved results of a tracked channel, or nothing when the publication has none. */
export function toTracking(raw: unknown): Tracking | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const metrics = Array.isArray(r.metrics)
    ? r.metrics.map((m: Record<string, unknown> | null) => ({ name: text(m?.name), plan: text(m?.plan), actual: text(m?.actual) })).filter((m) => m.name)
    : []
  return cleanTracking({ supplier: text(r.supplier), metrics, documentsIn: r.documentsIn === true })
}

/** What the channels track; the defaults until somebody saves the settings (an empty saved list stays empty). */
export function toChannelTracking(raw: DocumentData | undefined): ChannelTracking[] {
  if (!raw || !Array.isArray(raw.channels)) return DEFAULT_TRACKING
  return raw.channels
    .map((t: Record<string, unknown> | null) => ({ channel: text(t?.channel).trim(), metrics: strings(t?.metrics), documents: text(t?.documents) }))
    .filter((t) => t.channel)
}

const amount = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0)

export const toCosts = (raw: DocumentData): Costs =>
  ({ brand: amount(raw.brand), performance: amount(raw.performance), indirect: amount(raw.indirect), note: text(raw.note) })

/** Saved lists with every channel in exactly one group, also when a channel was added without one. */
export function toLists(raw: DocumentData | undefined): Lists {
  if (!raw) return DEFAULT_LISTS
  const list = (v: unknown, fallback: string[]) => (strings(v).length ? strings(v) : fallback)
  const channels = list(raw.channels, DEFAULT_LISTS.channels)
  const groups = Array.isArray(raw.channelGroups)
    ? raw.channelGroups.map((g: { name?: unknown; channels?: unknown }) => ({ name: text(g?.name), channels: strings(g?.channels) })).filter((g) => g.name)
    : []
  return {
    channels,
    channelGroups: groupChannels(channels, groupOf(groups)),
    stores: list(raw.stores, DEFAULT_LISTS.stores),
    domains: list(raw.domains, DEFAULT_LISTS.domains),
  }
}

export interface Live<T> {
  data: T | null
  error: string | null
}

/** Live query; results of a previous subscription are never returned for the current one. */
function useLive<T>(subscribe: (ok: (v: T) => void, fail: (e: Error) => void) => () => void, deps: unknown[]): Live<T> {
  const key = JSON.stringify(deps)
  const [state, setState] = useState<Live<T> & { key: string }>({ key: '', data: null, error: null })
  useEffect(() => {
    return subscribe((data) => setState({ key, data, error: null }), (e) => setState({ key, data: null, error: e.message }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? state : { data: null, error: null }
}

const toList = (snap: QuerySnapshot) => snap.docs.map((d) => toPublikace(d.id, d.data()))

/** The whole plan, kept up to date while the page is open: what a colleague saves shows up by itself. */
export function usePublikace(enabled: boolean): Live<Publikace[]> {
  return useLive<Publikace[]>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(collection(db, COL.publikace), (s) => ok(toList(s)), fail)
  }, [enabled])
}

/** Costs by publication id; only people on the money list may read them (`enabled` = they are on it). */
export function useCosts(enabled: boolean): Map<string, Costs> {
  const live = useLive<Map<string, Costs>>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(collection(db, COL.costs), (s) => ok(new Map(s.docs.map((d) => [d.id, toCosts(d.data())]))), fail)
  }, [enabled])
  return live.data ?? NO_COSTS_MAP
}

const NO_COSTS_MAP = new Map<string, Costs>()

export function useLists(enabled: boolean): Lists {
  const live = useLive<Lists>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(doc(db, COL.settings, 'lists'), (s) => ok(toLists(s.data())), fail)
  }, [enabled])
  return live.data ?? DEFAULT_LISTS
}

export function useTracking(enabled: boolean): ChannelTracking[] {
  const live = useLive<ChannelTracking[]>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(doc(db, COL.settings, 'tracking'), (s) => ok(toChannelTracking(s.data())), fail)
  }, [enabled])
  return live.data ?? DEFAULT_TRACKING
}

/**
 * Who may see money in the plan; null while loading. Until somebody is listed in plan_access/finance,
 * nobody is: the rules refuse the costs to everyone else.
 */
export function useFinanceAccess(enabled: boolean): FinanceAccess | null {
  const live = useLive<FinanceAccess>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(doc(db, COL.access, 'finance'), (s) => ok(normalizeAccess(s.data())), fail)
  }, [enabled])
  return live.data ?? (live.error ? NO_ACCESS : null)
}

// ---------- zápis ----------

const stamp = (by: Person) => ({ updatedAt: Date.now(), updatedBy: by })

const cleanCosts = (c: Costs): Costs => ({ brand: amount(c.brand), performance: amount(c.performance), indirect: amount(c.indirect), note: c.note.trim() })

/** Saves a publication from the form; a new one gets its id from Firestore. No tracking removes the saved one. */
export async function savePublikace(data: PublikaceInput, id: string | null, by: Person): Promise<string> {
  const { tracking, ...rest } = data
  const clean = cleanTracking(tracking)
  if (id) {
    await updateDoc(doc(db, COL.publikace, id), { ...rest, tracking: clean ?? deleteField(), ...stamp(by) })
    return id
  }
  const ref = await addDoc(collection(db, COL.publikace), { ...rest, ...(clean ? { tracking: clean } : {}), createdAt: Date.now(), createdBy: by, ...stamp(by) })
  return ref.id
}

/** Costs of a publication; empty costs remove the record. Only for people on the money list. */
export async function saveCosts(id: string, costs: Costs | null, by: Person): Promise<void> {
  if (!costs || !hasCosts(costs)) await deleteDoc(doc(db, COL.costs, id))
  else await setDoc(doc(db, COL.costs, id), { ...cleanCosts(costs), ...stamp(by) })
}

/** Deletes a publication; its costs go with it when the person may touch them. */
export async function deletePublikace(id: string, withCosts: boolean): Promise<void> {
  const batch = writeBatch(db)
  batch.delete(doc(db, COL.publikace, id))
  if (withCosts) batch.delete(doc(db, COL.costs, id))
  await batch.commit()
}

export const saveLists = (lists: Lists) => setDoc(doc(db, COL.settings, 'lists'), {
  channels: lists.channels, channelGroups: lists.channelGroups.map((g) => ({ name: g.name, channels: g.channels })), stores: lists.stores, domains: lists.domains,
})

export const saveTracking = (tracking: ChannelTracking[]) => setDoc(doc(db, COL.settings, 'tracking'), {
  channels: tracking.map((t) => ({ channel: t.channel.trim(), metrics: t.metrics, documents: t.documents.trim() })),
})

export const saveFinanceAccess = (access: FinanceAccess) => setDoc(doc(db, COL.access, 'finance'), normalizeAccess(access))

/** Firestore takes at most 500 writes in one batch. */
async function inBatches(writes: ((b: WriteBatch) => void)[]): Promise<void> {
  for (let i = 0; i < writes.length; i += 400) {
    const batch = writeBatch(db)
    writes.slice(i, i + 400).forEach((w) => w(batch))
    await batch.commit()
  }
}

export interface ImportResult {
  saved: number
  removed: number
  costs: number
}

/** When the plan was last moved from the spreadsheet, and by whom; kept in plan_settings/import. */
export interface ImportInfo extends ImportResult {
  at: number
  by: string
}

const toImportInfo = (raw: DocumentData | undefined): ImportInfo | null =>
  raw && typeof raw.at === 'number'
    ? { at: raw.at, by: text(raw.by), saved: amount(raw.saved), removed: amount(raw.removed), costs: amount(raw.costs) }
    : null

/** The last move from the spreadsheet; null before any (or while loading). */
export function useImportInfo(enabled: boolean): ImportInfo | null {
  const live = useLive<ImportInfo | null>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(doc(db, COL.settings, 'import'), (s) => ok(toImportInfo(s.data())), fail)
  }, [enabled])
  return live.data ?? null
}

/**
 * Replaces the plan in the app with the one from the spreadsheet: every row is written under its ID, publications
 * that the sheet does not have are deleted, and the lists are replaced. Costs are written only by people on the money
 * list (`withCosts`); for the others they stay as they were.
 */
export async function importPlan(plan: SheetImport, by: Person, withCosts: boolean): Promise<ImportResult> {
  const ids = new Set(plan.items.map((i) => i.id))
  const now = Date.now()
  const existing = (await getDocs(collection(db, COL.publikace))).docs.map((d) => d.id)
  const removed = existing.filter((id) => !ids.has(id))
  const writes: ((b: WriteBatch) => void)[] = [
    ...plan.items.map((i) => (b: WriteBatch) => b.set(doc(db, COL.publikace, i.id), { ...i.data, createdAt: now, createdBy: by, updatedAt: now, updatedBy: by })),
    ...removed.map((id) => (b: WriteBatch) => b.delete(doc(db, COL.publikace, id))),
  ]
  let costs = 0
  if (withCosts) {
    const withMoney = plan.items.filter((i) => i.costs)
    const keep = new Set(withMoney.map((i) => i.id))
    const oldCosts = (await getDocs(collection(db, COL.costs))).docs.map((d) => d.id).filter((id) => !keep.has(id))
    writes.push(
      ...withMoney.map((i) => (b: WriteBatch) => b.set(doc(db, COL.costs, i.id), { ...cleanCosts(i.costs!), updatedAt: now, updatedBy: by })),
      ...oldCosts.map((id) => (b: WriteBatch) => b.delete(doc(db, COL.costs, id))),
    )
    costs = withMoney.length
  }
  await inBatches(writes)
  await saveLists(plan.lists)
  const result = { saved: plan.items.length, removed: removed.length, costs }
  await setDoc(doc(db, COL.settings, 'import'), { ...result, at: now, by: by.name })
  return result
}
