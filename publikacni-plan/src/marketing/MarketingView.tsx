import { useMemo } from 'react'
import { SheetsGate } from '../google/SheetsGate'
import { dropSheetsToken, sheetsToken } from '../google/sheetsAuth'
import { restSheets, SheetsError } from '../google/sheetsRest'
import { isDemo } from '../config'
import { download } from '../lib/csv'
import { type Person } from '../lib/model'
import { HISTORY_SHEETS, type HistoryReader } from './data/competitorHistory'
import { demoHistoryReader } from './data/competitorHistoryDemo'
import { exampleSeed, MemorySheets } from './data/mockApi'
import { SheetError, type SheetsApi } from './data/sheets'
import { App } from './ui/App'
import './marketing.css'

/** The spreadsheet that holds the plan. It is not a secret; who may open it is decided by Google. */
export const SPREADSHEET_ID = '1wnEzJbKOFz5nLWcSOXj__g9cP_xTTpVdiOCpMQAK_UU'

/** The app's own Sheets client speaks `SheetsError`; the marketing plan code expects its `SheetError`. */
export function marketingApi(spreadsheetId: string, getToken: () => string | null, rest = restSheets(spreadsheetId, getToken)): SheetsApi {
  const wrap = async <T,>(run: () => Promise<T>): Promise<T> => {
    try {
      return await run()
    } catch (e) {
      if (!(e instanceof SheetsError)) throw e
      if (e.code === 'needs_reauth') dropSheetsToken()
      throw new SheetError(e.code, e.message, e.retryable)
    }
  }
  return {
    getValues: (range) => wrap(() => rest.get(range)),
    updateValues: (range, values) => wrap(() => rest.update(range, values)),
  }
}

/** The older competitor spreadsheets, read under the signed-in person. Only `getValues` is ever handed on. */
const liveHistory: HistoryReader = (sheet, range) => marketingApi(HISTORY_SHEETS[sheet].id, sheetsToken).getValues(range)

const saveFile = async (filename: string, content: string) => { download(filename, content) }

export function MarketingView({ person, only, onCompetitors }: { person: Person; only?: 'konkurence'; onCompetitors?: () => void }) {
  const api = useMemo(() => (isDemo ? new MemorySheets(exampleSeed()) : marketingApi(SPREADSHEET_ID, sheetsToken)), [])
  const history = useMemo(() => (isDemo ? demoHistoryReader() : liveHistory), [])
  const app = <div className="mp"><App api={api} who={person.name} demo={isDemo} saveFile={saveFile} history={history} only={only} onCompetitors={onCompetitors} /></div>
  if (isDemo) return app
  return <SheetsGate email={person.email} what="Marketingový plán čte a zapisuje do Google Tabulky „Marketingový plán – data“.">{app}</SheetsGate>
}
