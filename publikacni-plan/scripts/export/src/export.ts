import { akceRows, type Outcome, type PlanDoc, publikaceRows, statusRows, TAB, type Trigger } from './rows.js'
import { overwriteTabs, type SheetsCall, SheetsError } from './sheets.js'

export interface ExportJob {
  /** Reads the whole plan; money is not part of it. */
  read: () => Promise<{ akce: PlanDoc[]; publikace: PlanDoc[] }>
  /** Calls the Sheets API under the target spreadsheet; null = no spreadsheet is set. */
  sheets: SheetsCall | null
  /** The account the export writes with, for the hint when the spreadsheet refuses it. */
  account: string
  now: number
  trigger: Trigger
  by: string
  /** When the data sheets were last written in full. */
  dataAt: number | null
}

const reason = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/** For the public log of the job: no account names, no links and nothing that looks like an id of a document. */
export const forLog = (message: string): string => message.replace(/[\w.+-]+@[\w.-]+/g, '<account>').replace(/https?:\/\/\S+/g, '<link>').replace(/\b[\w-]{30,}\b/g, '<id>')

function sheetsProblem(e: unknown, account: string): string {
  if (e instanceof SheetsError && e.status === 403 && !/has not been used|is disabled/i.test(e.message)) {
    return `Tabulka zápis odmítla. Je sdílená jako editor s účtem ${account || 'robota'}?`
  }
  if (e instanceof SheetsError && e.status === 404) return 'Tabulka nebyla nalezena. Zkontroluj odkaz na ni v nastavení exportu.'
  return `Zápis do tabulky se nepovedl: ${reason(e)}`
}

/**
 * One export: the plan is read first and written only when it was read whole, so a failed read never
 * empties the spreadsheet. The status sheet is written last and also after a failure, when it can be.
 */
export async function exportPlan(job: ExportJob): Promise<Outcome> {
  const outcome: Outcome = { at: job.now, ok: false, akce: 0, publikace: 0, error: '', trigger: job.trigger, by: job.by, dataAt: job.dataAt }
  if (!job.sheets) return { ...outcome, error: 'Export nemá nastavenou tabulku.' }

  let plan: { akce: PlanDoc[]; publikace: PlanDoc[] }
  try {
    plan = await job.read()
  } catch (e) {
    outcome.error = `Čtení plánu se nepovedlo: ${reason(e)}`
    await overwriteTabs(job.sheets, [{ title: TAB.status, rows: statusRows(outcome) }]).catch(() => {})
    return outcome
  }

  outcome.akce = plan.akce.length
  outcome.publikace = plan.publikace.length
  const done: Outcome = { ...outcome, ok: true, dataAt: job.now }
  try {
    await overwriteTabs(job.sheets, [
      { title: TAB.akce, rows: akceRows(plan.akce) },
      { title: TAB.publikace, rows: publikaceRows(plan.publikace, plan.akce) },
      { title: TAB.status, rows: statusRows(done) },
    ])
    return done
  } catch (e) {
    outcome.error = sheetsProblem(e, job.account)
    await overwriteTabs(job.sheets, [{ title: TAB.status, rows: statusRows(outcome) }]).catch(() => {})
    return outcome
  }
}
