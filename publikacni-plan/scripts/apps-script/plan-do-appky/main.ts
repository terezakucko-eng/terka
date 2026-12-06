/**
 * Apps Script "Plán do appky": sends the plan from the Google Sheet "Publikační plán" to the app's Firestore after
 * every change in the sheet (and at least every 5 minutes), so the app shows it without asking Google for the
 * Sheets permission. Runs under the account of the person who set it up; that account needs to edit the sheet and
 * to write to Firestore of the Firebase project. Setup: publikacni-plan/README.md, "Plán do appky bez připojování".
 *
 * This file is built into ../plan-do-appky.gs (npm run build:apps-script); paste that file into Apps Script.
 * Logs give counts only, never names or contents of the plan.
 */
import { FIREBASE_PROJECT, PLAN_SHEET_ID, RELAY_COSTS_PATH, RELAY_FORMAT, RELAY_PATH, type RelayPlan, splitCosts } from '../../../src/lib/relay'
import { grid, HYPERLINK_FIELDS, hyperlinksOf, SHEET_ID_FIELDS, sheetIdsOf } from '../../../src/google/sheetsRest'
import { collect, rowCount, type SheetsCalls } from './core'

const SHEETS = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(PLAN_SHEET_ID)}`
const FIRESTORE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT}/databases/(default)/documents/`
/** The document must stay under Firestore's 1 MiB; the packed plan is a small part of that. */
const MAX_PACKED = 900_000
const HASH = 'plan-hash'
const DIRTY = 'plan-dirty'
const HANDLERS = ['poZmene', 'kontrola']

const version = (): string => (typeof VERZE_SKRIPTU === 'string' ? VERZE_SKRIPTU : 'dev')

/** A sentence about what to do, for an answer of Google that is not a success. */
export function problem(code: number, body: string, where: 'sheets' | 'firestore'): string {
  let text = ''
  try { text = String((JSON.parse(body) as { error?: { message?: string } }).error?.message ?? '') } catch { text = body }
  text = text.slice(0, 200)
  if (code === 401) return 'Google odmítl přihlášení skriptu. Spusťte funkci „odeslat“ ručně a povolte přístup.'
  if (code === 403 && /has not been used|is disabled|SERVICE_DISABLED/i.test(text)) {
    return `V projektu ${FIREBASE_PROJECT} v Google Cloud není zapnuté rozhraní ${where === 'sheets' ? 'Google Sheets API' : 'Cloud Firestore API'}. (${text})`
  }
  if (code === 403 && /serviceusage|USER_PROJECT_DENIED|use project/i.test(text)) {
    return `Váš účet nesmí používat projekt ${FIREBASE_PROJECT}. V Google Cloud Console → IAM přidejte svému účtu roli „Service Usage Consumer“ a „Cloud Datastore User“. (${text})`
  }
  if (code === 403 && where === 'firestore') {
    return `Váš účet nesmí zapisovat do Firestore projektu ${FIREBASE_PROJECT}. V Google Cloud Console → IAM přidejte svému účtu roli „Cloud Datastore User“. (${text})`
  }
  if (code === 403) return `Váš účet nemá přístup k tabulce „Publikační plán“ s právem úprav. (${text})`
  if (code === 404) return where === 'sheets' ? 'Tabulka „Publikační plán“ nebo její list nebyly nalezeny.' : `Firestore v projektu ${FIREBASE_PROJECT} nebyl nalezen. (${text})`
  if (code === 429 || code >= 500) return `Google teď neodpovídá (${code}), skript to zkusí znovu při další změně nebo do 5 minut.`
  return `Google požadavek odmítl (${code}). ${text}`
}

function call(url: string, method = 'get', payload?: unknown): { code: number; body: unknown } {
  const res = UrlFetchApp.fetch(url, {
    method,
    ...(payload === undefined ? {} : { contentType: 'application/json', payload: JSON.stringify(payload) }),
    // Requests count against the app's own Google Cloud project, where Sheets and Firestore are switched on.
    headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}`, 'X-Goog-User-Project': FIREBASE_PROJECT },
    muteHttpExceptions: true,
  })
  const code = res.getResponseCode(), text = res.getContentText()
  if (code >= 200 && code < 300) return { code, body: text ? JSON.parse(text) : {} }
  return { code, body: text }
}

function ok(r: { code: number; body: unknown }, where: 'sheets' | 'firestore'): unknown {
  if (r.code >= 200 && r.code < 300) return r.body
  throw new Error(problem(r.code, String(r.body), where))
}

const query = (ranges: string[]) => ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&')

/** The same Sheets calls the app makes (src/google/sheetsRest.ts), one after another. */
const sheets: SheetsCalls = {
  batchGet(ranges) {
    if (!ranges.length) return []
    const body = ok(call(`${SHEETS}/values:batchGet?${query(ranges)}&majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`), 'sheets') as { valueRanges?: { values?: unknown }[] }
    return ranges.map((_, i) => grid(body.valueRanges?.[i]?.values))
  },
  hyperlinks(ranges) {
    if (!ranges.length) return []
    return hyperlinksOf(ranges, ok(call(`${SHEETS}?${query(ranges)}&fields=${encodeURIComponent(HYPERLINK_FIELDS)}`), 'sheets'))
  },
  sheetIds() {
    return sheetIdsOf(ok(call(`${SHEETS}?fields=${encodeURIComponent(SHEET_ID_FIELDS)}`), 'sheets'))
  },
  update(range, values) {
    ok(call(`${SHEETS}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, 'put', { range, majorDimension: 'ROWS', values }), 'sheets')
  },
  batchUpdate(requests) {
    if (requests.length) ok(call(`${SHEETS}:batchUpdate`, 'post', { requests }), 'sheets')
  },
}

/** UTF-8, gzip, base64: the app unpacks it with the browser's DecompressionStream (src/data/planRelay.ts). */
function pack(json: string): string {
  return Utilities.base64Encode(Utilities.gzip(Utilities.newBlob('').setDataFromString(json, 'UTF-8')).getBytes())
}

const digest = (json: string): string => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, json, Utilities.Charset.UTF_8))

/**
 * Writes fields of a document. With `mustExist` only into an existing document: false if there is none (someone
 * deleted it), so the caller writes the whole plan instead of a document with a time and nothing else.
 */
function save(path: string, fields: Record<string, unknown>, mustExist: boolean): boolean {
  const mask = Object.keys(fields).map((k) => `updateMask.fieldPaths=${k}`).join('&')
  const r = call(`${FIRESTORE}${path}?${mask}${mustExist ? '&currentDocument.exists=true' : ''}`, 'patch', { fields })
  if (mustExist && (r.code === 404 || (r.code === 400 && /FAILED_PRECONDITION|not found/i.test(String(r.body))))) return false
  ok(r, 'firestore')
  return true
}

/**
 * Reads the plan, tidies the sheet and sends the plan to the app: the plan without money for the team, the Akce tab
 * with money for the finance list (written first, so the plan never points to costs that are not there yet).
 * An unchanged plan only marks the time of the check.
 */
function publish(force: boolean): { changed: boolean; tidied: number; plan: RelayPlan } {
  const { plan, tidied } = collect(sheets)
  const { open, costs } = splitCosts(plan)
  const json = JSON.stringify({ format: RELAY_FORMAT, ...open }), moneyJson = JSON.stringify({ format: RELAY_FORMAT, ...costs })
  const hash = digest(json + moneyJson)
  const props = PropertiesService.getScriptProperties()
  const now = { timestampValue: new Date().toISOString() }
  if (!force && props.getProperty(HASH) === hash && save(RELAY_PATH, { checkedAt: now }, true)) return { changed: false, tidied, plan }
  const data = pack(json), money = pack(moneyJson)
  if (Math.max(data.length, money.length) > MAX_PACKED) throw new Error('Plán je pro jeden dokument ve Firestore moc velký. Je potřeba upravit skript (rozdělit plán do víc dokumentů).')
  const doc = (packed: string) => ({
    format: { integerValue: String(RELAY_FORMAT) },
    data: { stringValue: packed },
    hash: { stringValue: hash },
    version: { stringValue: version() },
    changedAt: now,
    checkedAt: now,
  })
  save(RELAY_COSTS_PATH, doc(money), false)
  save(RELAY_PATH, doc(data), false)
  props.setProperty(HASH, hash)
  return { changed: true, tidied, plan }
}

/**
 * One run at a time. A change that comes while another run works only leaves a mark; the running one then reads the
 * sheet once more, so the last change always gets to the app.
 */
function run(): void {
  const cache = CacheService.getScriptCache()
  cache.put(DIRTY, '1', 600)
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(5000)) return
  try {
    for (let i = 0; i < 5 && cache.get(DIRTY); i++) {
      cache.remove(DIRTY)
      publish(false)
    }
  } finally {
    lock.releaseLock()
  }
}

function removeTriggers(): number {
  const mine = ScriptApp.getProjectTriggers().filter((t) => HANDLERS.includes(t.getHandlerFunction()))
  mine.forEach((t) => ScriptApp.deleteTrigger(t))
  return mine.length
}

/** Pošle plán do appky hned a vypíše, co poslal (jen počty). Spusťte ručně, poprvé i kvůli povolení přístupu. */
export function odeslat(): void {
  const r = publish(true)
  const tidied = r.tidied ? ` Úpravy v tabulce (doplněná ID a zkrácené odkazy): ${r.tidied}.` : ''
  console.log(`Hotovo, plán je v appce. Počet řádků: Publikace ${rowCount(r.plan.publikace)}, Akce ${rowCount(r.plan.akce)}.${tidied} Verze skriptu ${version()}.`)
}

/** Nastaví časovače: po každé změně v tabulce a každých 5 minut. Spouští se jednou (znovu nevadí). */
export function nastavit(): void {
  removeTriggers()
  ScriptApp.newTrigger('poZmene').forSpreadsheet(PLAN_SHEET_ID).onChange().create()
  ScriptApp.newTrigger('kontrola').timeBased().everyMinutes(5).create()
  odeslat()
  console.log('Časovače jsou nastavené: plán se pošle po každé změně v tabulce a nejpozději každých 5 minut.')
}

/** Smaže časovače. Appka pak po 20 minutách zase čte tabulku sama (s připojením Tabulek). */
export function zastavit(): void {
  const n = removeTriggers()
  console.log(`Smazané časovače: ${n}. Appka za 20 minut přepne na čtení tabulky s připojením Tabulek.`)
}

/** Časovač „po změně v tabulce“. */
export function poZmene(): void {
  run()
}

/** Časovač „každých 5 minut“: pošle změny, které by jinak nedošly, a dá appce vědět, že skript běží. */
export function kontrola(): void {
  run()
}
