import { firebaseConfig, useEmulators } from '../config'
import { RELAY_COSTS_PATH, RELAY_PATH, type RelayCosts, relayCostsOf, type RelayPlan, relayPlanOf, withCosts } from '../lib/relay'
import { auth } from './firebase'

/**
 * Reads the plan that the Apps Script "Plán do appky" sent to Firestore (see src/lib/relay.ts), with the Firestore
 * REST API and the person's Firebase sign-in, so the app needs no Google Sheets permission and no Firestore library.
 * Firestore rules let the team read the plan and only the finance list the Akce tab with money.
 */
export interface RelayDoc {
  plan: RelayPlan
  /** When the script last looked at the spreadsheet. */
  checkedAt: number
}

const base = (): string => (useEmulators ? 'http://127.0.0.1:8080' : 'https://firestore.googleapis.com')
export const relayUrl = (path = RELAY_PATH): string => `${base()}/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/${path}`

const bytes = (base64: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))

/** The packed plan (base64 of gzip of JSON) as the script writes it. */
export async function unpack(data: string): Promise<unknown> {
  const stream = new Blob([bytes(data)]).stream().pipeThrough(new DecompressionStream('gzip'))
  return JSON.parse(await new Response(stream).text())
}

const time = (field: unknown): number | null => {
  const v = (field as { timestampValue?: string } | undefined)?.timestampValue
  const t = v ? Date.parse(v) : NaN
  return Number.isFinite(t) ? t : null
}

const fieldsOf = (body: unknown): Record<string, unknown> | undefined => (body as { fields?: Record<string, unknown> } | null)?.fields

/** The unpacked `data` field of a document; null when there is none or it cannot be unpacked. */
async function dataOf(fields: Record<string, unknown> | undefined): Promise<unknown> {
  const data = (fields?.data as { stringValue?: string } | undefined)?.stringValue
  if (!data) return null
  try {
    return await unpack(data)
  } catch {
    return null
  }
}

/** The plan and the time of the check from the document as the REST API gives it; null if it holds no plan. */
export async function relayDocOf(body: unknown): Promise<RelayDoc | null> {
  const fields = fieldsOf(body)
  const checkedAt = time(fields?.checkedAt)
  if (checkedAt === null) return null
  const plan = relayPlanOf(await dataOf(fields))
  return plan ? { plan, checkedAt } : null
}

/** The Akce tab with money from its document; null if it holds none. */
export const relayCostsDocOf = async (body: unknown): Promise<RelayCosts | null> => relayCostsOf(await dataOf(fieldsOf(body)))

/** Not there, or this person may not read it: the same for the app, nothing to use. */
const none = (status: number) => status === 404 || status === 403 || status === 401

/** The ID token of the signed-in person, or null when nobody is signed in. */
const idToken = async (): Promise<string | null> => (auth.currentUser ? auth.currentUser.getIdToken() : null)

/**
 * The plan from Firestore, or null when there is none to use: no document yet (the script is not set up), this
 * person may not read it, or the browser cannot unpack it. People on the finance list get the Akce tab with money.
 * Other failures (network) throw.
 */
export async function readRelay(signIn: () => Promise<string | null> = idToken, fetcher: typeof fetch = (...a) => fetch(...a)): Promise<RelayDoc | null> {
  if (typeof DecompressionStream === 'undefined') return null
  const t = await signIn()
  if (!t) return null
  const get = (path: string) => fetcher(relayUrl(path), { headers: { Authorization: `Bearer ${t}` } })
  const [res, money] = await Promise.all([get(RELAY_PATH), get(RELAY_COSTS_PATH)])
  if (none(res.status)) return null
  if (!res.ok) throw new Error(`Firestore ${res.status}`)
  if (!money.ok && !none(money.status)) throw new Error(`Firestore ${money.status}`)
  const doc = await relayDocOf(await res.json())
  if (!doc) return null
  const costs = money.ok ? await relayCostsDocOf(await money.json()) : null
  return { ...doc, plan: withCosts(doc.plan, costs) }
}
