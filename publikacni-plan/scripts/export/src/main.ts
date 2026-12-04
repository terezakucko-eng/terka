/**
 * Export of the plan into a Google spreadsheet, so tools that cannot sign in to the app can read it.
 * GitHub Actions runs it twice a day (.github/workflows/export-publikacni-plan.yml); `npm start` runs it once.
 *
 * It signs in as the service account whose key GitHub keeps in the secret FIREBASE_SERVICE_ACCOUNT (the key
 * is never a file in the repository); the spreadsheet is shared with that account as an editor. Which
 * spreadsheet it is says plan_export/state in Firestore (field `sheet`, a link or an id), so its address is
 * not in the repository either. The same document keeps how the last run went, for the card in Settings.
 *
 * The repository is public and so is the log of the job: this prints how the run went and how many items
 * it wrote, nothing from the plan, no addresses and no account names.
 */
import { cert, initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { GoogleAuth } from 'google-auth-library'
import { exportPlan, forLog } from './export.js'
import { type Outcome, type PlanDoc, type Trigger } from './rows.js'
import { type SheetsCall, SheetsError, spreadsheetId } from './sheets.js'

const STATE = 'plan_export/state'

/** Local run against the Firestore emulator: no key, and the Sheets API can be pointed at a stand-in server. */
const EMULATOR = Boolean(process.env.FIRESTORE_EMULATOR_HOST)
const FAKE_SHEETS = EMULATOR ? process.env.SHEETS_API_URL : undefined

interface Key {
  client_email: string
  private_key: string
  project_id: string
}

function readKey(): Key | null {
  if (EMULATOR) return null
  try {
    const key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT ?? '') as Partial<Key>
    if (key.client_email && key.private_key && key.project_id) return key as Key
  } catch {
    // falls through to the message below
  }
  throw new Error('FIREBASE_SERVICE_ACCOUNT does not hold a service account key')
}

function sheetsFor(id: string, auth: GoogleAuth | null): SheetsCall {
  const base = `${FAKE_SHEETS ?? 'https://sheets.googleapis.com'}/v4/spreadsheets/${id}`
  return async (method, path, body) => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (auth) headers.Authorization = `Bearer ${await auth.getAccessToken()}`
    const res = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
    const answer = (await res.json().catch(() => ({}))) as { error?: { message?: string } }
    if (!res.ok) throw new SheetsError(res.status, answer.error?.message ?? `HTTP ${res.status}`)
    return answer
  }
}

async function main(): Promise<Outcome> {
  const key = readKey()
  initializeApp(key ? { credential: cert({ clientEmail: key.client_email, privateKey: key.private_key, projectId: key.project_id }), projectId: key.project_id } : { projectId: process.env.GCLOUD_PROJECT ?? 'demo-publikacni-plan' })
  const db = getFirestore()
  const auth = key ? new GoogleAuth({ credentials: key, scopes: ['https://www.googleapis.com/auth/spreadsheets'] }) : null
  const all = async (collection: string): Promise<PlanDoc[]> => (await db.collection(collection).get()).docs.map((d) => ({ id: d.id, data: d.data() }))

  const trigger: Trigger = process.env.EXPORT_TRIGGER === 'manual' ? 'manual' : 'schedule'
  const ref = db.doc(STATE)
  const state = (await ref.get()).data() ?? {}
  const id = spreadsheetId(state.sheet)
  const outcome = await exportPlan({
    read: async () => {
      const [akce, publikace] = await Promise.all([all('plan_akce'), all('plan_publikace')])
      return { akce, publikace }
    },
    sheets: id ? sheetsFor(id, auth) : null,
    account: key?.client_email ?? 'robot@example.test',
    now: Date.now(),
    trigger,
    by: trigger === 'manual' ? (process.env.EXPORT_BY ?? '').trim() : '',
    dataAt: typeof state.last?.dataAt === 'number' ? state.last.dataAt : null,
  })
  await ref.set({ last: outcome }, { merge: true })
  return outcome
}

main().then((outcome) => {
  if (outcome.ok) {
    console.log(`Plan exported: ${outcome.akce} akce, ${outcome.publikace} publikace.`)
  } else {
    console.error(`::error::Plan export failed: ${forLog(outcome.error)}`)
    process.exitCode = 1
  }
}).catch((e: unknown) => {
  console.error(`::error::Plan export failed before it could start: ${forLog(e instanceof Error ? e.message : String(e))}`)
  process.exitCode = 1
})
