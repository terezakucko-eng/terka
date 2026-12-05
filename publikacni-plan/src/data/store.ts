import { getRedirectResult, GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth'
import {
  addDoc, collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, setDoc, updateDoc, where, writeBatch,
  type DocumentData, type QuerySnapshot,
} from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { allowedDomains, authOnOwnAddress, isAllowedEmail, useEmulators } from '../config'
import { finishSheetsRedirect } from '../google/sheetsAuth'
import { googleToken } from '../google/gis'
import { LOST_SIGN_IN, markLeft, rememberWay, SIGN_IN_MARK, signInWay, type SignInWay, takeLeft } from '../google/signInWay'
import { type ExportState, NO_EXPORT, normalizeExportState } from '../lib/exportState'
import { type AutoResults, cleanFinance, type Finance, type FinanceAccess, NO_ACCESS, normalizeAccess, normalizeAutoResults, normalizeFinance } from '../lib/finance'
import { type Invoice, normalizeInvoices } from '../lib/invoices'
import { type Metrics, normalizeMetrics } from '../lib/metrics'
import { type Akce, type AkceInput, DEFAULT_LISTS, DEFAULT_TEMPLATES, type Lists, type Person, type Publikace, type PublikaceInput, type Template, emptyLinks } from '../lib/model'
import { cleanReportNotes, normalizeReportNotes, type ReportNotes } from '../lib/report'
import { normalizeTemplates } from '../lib/templates'
import { type Migrated } from '../lib/migrate'
import { auth, db } from './firebase'

export const COL = { akce: 'plan_akce', publikace: 'plan_publikace', settings: 'plan_settings', finance: 'plan_finance', access: 'plan_access', metrics: 'plan_metrics', invoices: 'plan_invoices', export: 'plan_export', reports: 'plan_reports', oldCampaigns: 'campaigns', oldYearly: 'yearlyPlans' }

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

function withDefaults<T extends { links?: unknown }>(raw: DocumentData, id: string, base: T): T & { id: string } {
  return { ...base, ...raw, links: { ...emptyLinks(), ...(raw.links ?? {}) }, id } as T & { id: string }
}

const PUB_BASE = { name: '', dateFrom: '', dateTo: '', channels: [], domains: [], stores: [], akceId: null, description: '', ready: false, links: emptyLinks() }
const AKCE_BASE = { name: '', type: '', dateFrom: '', dateTo: '', domains: [], stores: [], benefit: '', info: '', links: emptyLinks() }

const toPublikace = (snap: QuerySnapshot) => snap.docs.map((d) => withDefaults(d.data(), d.id, PUB_BASE) as Publikace)
const toAkce = (snap: QuerySnapshot) => snap.docs.map((d) => withDefaults(d.data(), d.id, AKCE_BASE) as Akce)

export interface Live<T> {
  data: T | null
  error: string | null
}

/** Live query; results of a previous subscription (another year) are never returned for the current one. */
function useLive<T>(subscribe: (ok: (v: T) => void, fail: (e: Error) => void) => () => void, deps: unknown[]): Live<T> {
  const key = JSON.stringify(deps)
  const [state, setState] = useState<Live<T> & { key: string }>({ key: '', data: null, error: null })
  useEffect(() => {
    return subscribe((data) => setState({ key, data, error: null }), (e) => setState({ key, data: null, error: e.message }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? state : { data: null, error: null }
}

/**
 * Publications of one year plus a margin before it, so a campaign running across New Year
 * still shows. Loading by year keeps reads low as the history grows.
 */
export function usePublikace(year: number, enabled: boolean): Live<Publikace[]> {
  return useLive<Publikace[]>((ok, fail) => {
    if (!enabled) return () => {}
    const q = query(collection(db, COL.publikace), where('dateFrom', '>=', `${year - 1}-09-01`), where('dateFrom', '<=', `${year}-12-31`), orderBy('dateFrom'))
    return onSnapshot(q, (s) => ok(toPublikace(s)), fail)
  }, [year, enabled])
}

export function useAkce(enabled: boolean): Live<Akce[]> {
  return useLive<Akce[]>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(query(collection(db, COL.akce), orderBy('dateFrom')), (s) => ok(toAkce(s)), fail)
  }, [enabled])
}

export function useLists(enabled: boolean): Lists {
  const live = useLive<Lists>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(doc(db, COL.settings, 'lists'), (s) => ok({ ...DEFAULT_LISTS, ...(s.data() as Partial<Lists> | undefined) }), fail)
  }, [enabled])
  return live.data ?? DEFAULT_LISTS
}

/** Presets of the publication form; until the team saves its own, the defaults apply. */
export function useTemplates(enabled: boolean): Template[] {
  const live = useLive<Template[]>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(doc(db, COL.settings, 'templates'), (s) => ok(s.exists() ? normalizeTemplates(s.data().items) : DEFAULT_TEMPLATES), fail)
  }, [enabled])
  return live.data ?? DEFAULT_TEMPLATES
}

/**
 * Who may see money in the plan; null while loading. Until somebody is listed in plan_access/finance,
 * nobody is: the rules refuse the money collections to everyone else.
 */
export function useFinanceAccess(enabled: boolean): FinanceAccess | null {
  const live = useLive<FinanceAccess>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(doc(db, COL.access, 'finance'), (s) => ok(normalizeAccess(s.data())), fail)
  }, [enabled])
  return live.data ?? (live.error ? NO_ACCESS : null)
}

/** Where the plan is exported and how the last export went; null while loading. Only admins may read it. */
export function useExportState(enabled: boolean): ExportState | null {
  const live = useLive<ExportState>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(doc(db, COL.export, 'state'), (s) => ok(normalizeExportState(s.data())), fail)
  }, [enabled])
  return live.data ?? (live.error ? NO_EXPORT : null)
}

/** Dashboard numbers: each document of plan_metrics keeps one part of the dataset as JSON text; `status` is how the last automatic refresh went. null = still loading. */
export function useMetrics(enabled: boolean): Live<Metrics> {
  return useLive<Metrics>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(collection(db, COL.metrics), (s) => {
      const parts: Record<string, unknown> = {}
      let updatedAt: number | null = null
      for (const d of s.docs) {
        const data = d.data()
        try {
          const value: unknown = JSON.parse(typeof data.json === 'string' ? data.json : 'null')
          if (d.id === 'meta') Object.assign(parts, value)
          else parts[d.id] = value
        } catch {
          // a damaged part is left out; the rest of the dashboard still works
        }
        // the status is rewritten by every check; only the data say when the numbers last changed
        if (d.id !== 'status' && typeof data.updatedAt === 'number') updatedAt = Math.max(updatedAt ?? 0, data.updatedAt)
      }
      ok(normalizeMetrics({ ...parts, updatedAt }))
    }, fail)
  }, [enabled])
}

const NO_AUTO = new Map<string, AutoResults>()

/**
 * What the daily numbers say about campaigns, by campaign id. The automatic refresh keeps it in
 * plan_metrics/campaigns; until it has run, or when the document cannot be read, there are none.
 */
export function useAutoResults(enabled: boolean): Map<string, AutoResults> {
  const live = useLive<Map<string, AutoResults>>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(doc(db, COL.metrics, 'campaigns'), (s) => {
      const json: unknown = s.data()?.json
      try {
        ok(normalizeAutoResults(JSON.parse(typeof json === 'string' ? json : 'null')))
      } catch {
        ok(NO_AUTO)
      }
    }, fail)
  }, [enabled])
  return live.data ?? NO_AUTO
}

const NO_INVOICES: Invoice[] = []

/**
 * Approved invoices of the finance plan, offered when costs are assigned to a campaign. The automatic refresh
 * keeps them in plan_invoices, one document per year; only finance admins may read them. null = still loading.
 */
export function useInvoices(enabled: boolean): Invoice[] | null {
  const live = useLive<Invoice[]>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(collection(db, COL.invoices), (s) => ok(s.docs.flatMap((d) => {
      const json: unknown = d.data().json
      try {
        return normalizeInvoices(JSON.parse(typeof json === 'string' ? json : 'null'))
      } catch {
        return []   // a damaged year is left out; the others still work
      }
    })), fail)
  }, [enabled])
  return enabled ? live.data ?? (live.error ? NO_INVOICES : null) : NO_INVOICES
}

/** Costs and results of plan items by the item's id; only for people with finance access. */
export function useFinance(enabled: boolean): Live<Map<string, Finance>> {
  return useLive<Map<string, Finance>>((ok, fail) => {
    if (!enabled) return () => {}
    return onSnapshot(collection(db, COL.finance), (s) => ok(new Map(s.docs.map((d) => [d.id, normalizeFinance(d.data())]))), fail)
  }, [enabled])
}

// ---------- zápis ----------

const stamp = (by: Person) => ({ updatedAt: Date.now(), updatedBy: by })

export async function savePublikace(data: PublikaceInput, id: string | null, by: Person): Promise<string> {
  if (id) {
    await updateDoc(doc(db, COL.publikace, id), { ...data, ...stamp(by) })
    return id
  }
  const ref = await addDoc(collection(db, COL.publikace), { ...data, createdAt: Date.now(), createdBy: by, ...stamp(by) })
  return ref.id
}

export async function movePublikace(id: string, dateFrom: string, dateTo: string, by: Person) {
  await updateDoc(doc(db, COL.publikace, id), { dateFrom, dateTo, ...stamp(by) })
}

export const deletePublikace = (id: string) => deleteDoc(doc(db, COL.publikace, id))

export async function saveAkce(data: AkceInput, id: string | null, by: Person): Promise<string> {
  if (id) {
    await updateDoc(doc(db, COL.akce, id), { ...data, ...stamp(by) })
    return id
  }
  const ref = await addDoc(collection(db, COL.akce), { ...data, createdAt: Date.now(), createdBy: by, ...stamp(by) })
  return ref.id
}

export async function moveAkce(id: string, dateFrom: string, dateTo: string, by: Person) {
  await updateDoc(doc(db, COL.akce, id), { dateFrom, dateTo, ...stamp(by) })
}

/** Publications of a deleted plan item stay, they only lose the link. Its costs go with it when the person may touch them. */
export async function deleteAkce(id: string, by: Person, withFinance = false) {
  const linked = await getDocs(query(collection(db, COL.publikace), where('akceId', '==', id)))
  const batch = writeBatch(db)
  linked.docs.forEach((d) => batch.update(d.ref, { akceId: null, ...stamp(by) }))
  batch.delete(doc(db, COL.akce, id))
  if (withFinance) batch.delete(doc(db, COL.finance, id))
  await batch.commit()
}

export const saveFinance = (akceId: string, finance: Finance, by: Person) => setDoc(doc(db, COL.finance, akceId), { ...cleanFinance(finance), ...stamp(by) })

export const saveFinanceAccess = (access: FinanceAccess) => setDoc(doc(db, COL.access, 'finance'), normalizeAccess(access))

export const saveLists = (lists: Lists) => setDoc(doc(db, COL.settings, 'lists'), lists)

export const saveTemplates = (items: Template[]) => setDoc(doc(db, COL.settings, 'templates'), { items })

/** Creates only documents that do not exist yet, in batches within Firestore's 500-write limit. */
export async function createMissing<T extends object>(col: 'akce' | 'publikace', items: Migrated<T>[], by: Person): Promise<number> {
  const existing = new Set((await getDocs(collection(db, COL[col]))).docs.map((d) => d.id))
  const todo = items.filter((m) => !existing.has(m.id))
  for (let i = 0; i < todo.length; i += 400) {
    const batch = writeBatch(db)
    for (const m of todo.slice(i, i + 400)) {
      batch.set(doc(db, COL[col], m.id), { ...m.data, createdAt: Date.now(), createdBy: by, ...stamp(by) })
    }
    await batch.commit()
  }
  return todo.length
}

export async function readOldApp() {
  const [campaigns, yearly] = await Promise.all([getDocs(collection(db, COL.oldCampaigns)), getDocs(collection(db, COL.oldYearly))])
  return {
    campaigns: campaigns.docs.map((d) => ({ id: d.id, ...d.data() })),
    yearly: Object.fromEntries(yearly.docs.map((d) => [d.id, d.data()])),
  }
}

/** Only the preview build (demoStore) has demo data to reset. */
export function resetDemo() {}

/** Backup of the plan; costs and results are included only for people who may see them. */
export async function readEverything(withFinance = false) {
  const [akce, publikace, settings, finance] = await Promise.all([
    getDocs(collection(db, COL.akce)), getDocs(collection(db, COL.publikace)), getDocs(collection(db, COL.settings)),
    withFinance ? getDocs(collection(db, COL.finance)) : null,
  ])
  const all = (s: QuerySnapshot) => s.docs.map((d) => ({ id: d.id, ...d.data() }))
  return { exportedAt: new Date().toISOString(), akce: all(akce), publikace: all(publikace), settings: all(settings), ...(finance ? { finance: all(finance) } : {}) }
}

// ---------- report ----------

/** Commentary people write under the monthly report (document plan_reports/<month>__<markets>); only for people with finance access. */
export function useReportNotes(id: string, enabled: boolean): Live<ReportNotes> {
  return useLive<ReportNotes>((ok, fail) => {
    if (!enabled || !id) return () => {}
    return onSnapshot(doc(db, COL.reports, id), (s) => ok(normalizeReportNotes(s.data())), fail)
  }, [id, enabled])
}

export const saveReportNotes = (id: string, notes: ReportNotes, by: Person) => setDoc(doc(db, COL.reports, id), { ...cleanReportNotes(notes), ...stamp(by) })
