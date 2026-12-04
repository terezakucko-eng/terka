/**
 * Export of the plan into a Google spreadsheet, so tools that cannot sign in to the app can read it.
 * Runs every day at 6:00 and 13:00 (Prague time) and on the "Exportovat teď" button in Settings.
 *
 * The function writes as its own service account: the spreadsheet is shared with that account as an
 * editor and no key exists anywhere. Which spreadsheet it is says plan_export/state (field `sheet`,
 * a link or an id); the same document keeps how the last run went.
 */
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/https'
import * as logger from 'firebase-functions/logger'
import { setGlobalOptions } from 'firebase-functions/options'
import { onSchedule } from 'firebase-functions/scheduler'
import { GoogleAuth } from 'google-auth-library'
import { exportPlan } from './export.js'
import { type Outcome, type PlanDoc, TIME_ZONE, type Trigger } from './rows.js'
import { type SheetsCall, SheetsError, spreadsheetId } from './sheets.js'

setGlobalOptions({ region: 'europe-west1', maxInstances: 2 })
initializeApp()
const db = getFirestore()

const STATE = 'plan_export/state'

/** Who is in the team; keep the same as isTeam() in firestore.rules. */
const TEAM = /@ruzovyslon\.cz$/

const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/spreadsheets'] })

/** Local emulator only: the Sheets API can be pointed at a stand-in server. */
const FAKE_SHEETS = process.env.FUNCTIONS_EMULATOR === 'true' ? process.env.SHEETS_API_URL : undefined

function sheetsFor(id: string): SheetsCall {
  const base = `${FAKE_SHEETS ?? 'https://sheets.googleapis.com'}/v4/spreadsheets/${id}`
  return async (method, path, body) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (!FAKE_SHEETS) headers.Authorization = `Bearer ${await auth.getAccessToken()}`
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    const answer = (await res.json().catch(() => ({}))) as { error?: { message?: string } }
    if (!res.ok) throw new SheetsError(res.status, answer.error?.message ?? `HTTP ${res.status}`)
    return answer
  }
}

async function account(): Promise<string> {
  if (FAKE_SHEETS) return 'robot@example.test'
  return (await auth.getCredentials().catch(() => ({ client_email: '' }))).client_email ?? ''
}

async function all(collection: string): Promise<PlanDoc[]> {
  return (await db.collection(collection).get()).docs.map((d) => ({ id: d.id, data: d.data() }))
}

async function run(trigger: Trigger, by: string): Promise<Outcome> {
  const ref = db.doc(STATE)
  const state = (await ref.get()).data() ?? {}
  const id = spreadsheetId(state.sheet)
  const outcome = await exportPlan({
    read: async () => {
      const [akce, publikace] = await Promise.all([all('plan_akce'), all('plan_publikace')])
      return { akce, publikace }
    },
    sheets: id ? sheetsFor(id) : null,
    account: await account(),
    now: Date.now(),
    trigger,
    by,
    dataAt: typeof state.last?.dataAt === 'number' ? state.last.dataAt : null,
  })
  await ref.set({ last: outcome }, { merge: true })
  if (outcome.ok) logger.info('Plan exported', { akce: outcome.akce, publikace: outcome.publikace, trigger })
  else logger.error('Plan export failed', { error: outcome.error, trigger })
  return outcome
}

export const exportPlanDaily = onSchedule({ schedule: '0 6,13 * * *', timeZone: TIME_ZONE, timeoutSeconds: 300, memory: '512MiB' }, async () => {
  const outcome = await run('schedule', '')
  // a failed run shows as failed in the function's log, too
  if (!outcome.ok) throw new Error(outcome.error)
})

/** The button in Settings; only the people who manage access to the plan's money may press it. */
export const exportPlanNow = onCall({ timeoutSeconds: 300, memory: '512MiB' }, async (request): Promise<Outcome> => {
  const token = request.auth?.token
  const email = typeof token?.email === 'string' ? token.email.toLowerCase() : ''
  if (!token || token.email_verified !== true || !TEAM.test(email)) throw new HttpsError('unauthenticated', 'Přihlas se firemním účtem.')
  const admins: unknown = (await db.doc('plan_access/finance').get()).data()?.admins
  if (!Array.isArray(admins) || !admins.includes(email)) throw new HttpsError('permission-denied', 'Export smí spustit jen správci.')
  const outcome = await run('manual', typeof token.name === 'string' && token.name ? token.name : email)
  if (!outcome.ok) throw new HttpsError('aborted', outcome.error)
  return outcome
})
