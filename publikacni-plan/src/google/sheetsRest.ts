/**
 * The few Google Sheets calls the app needs, made straight from the browser with the signed-in person's token.
 * Values come back as the sheet displays them, which is also what the spreadsheets' own formulas show.
 */
export type Cell = string | number | boolean | null

export class SheetsError extends Error {
  constructor(readonly code: string, message: string, readonly retryable = false) {
    super(message)
  }
}

const BASE = 'https://sheets.googleapis.com/v4/spreadsheets'

export type TokenSource = () => string | null
export type Fetcher = typeof fetch

const REAUTH = 'Přístup ke Google Tabulkám vypršel. Připoj Tabulky znovu.'

async function detail(res: Response): Promise<string> {
  try {
    const body = await res.json() as { error?: { message?: string; status?: string } }
    return body.error?.message ?? ''
  } catch {
    return ''
  }
}

/** Turns an HTTP answer of the Sheets API into an error with a sentence a person can act on. */
export async function failure(res: Response, writing: boolean): Promise<SheetsError> {
  const text = (await detail(res)).slice(0, 300)
  if (res.status === 401) return new SheetsError('needs_reauth', REAUTH)
  if (res.status === 403 && /has not been used|is disabled|accessNotConfigured/i.test(text)) {
    return new SheetsError('api_disabled', 'V Google Cloud projektu appky není zapnuté rozhraní Google Sheets API. Zapni ho v Google Cloud Console (APIs & Services → Library → Google Sheets API) a zkus to znovu.')
  }
  if (res.status === 403 && /insufficient|scope/i.test(text)) return new SheetsError('needs_reauth', 'Appka nemá od Googlu povolení pracovat s Tabulkami. Připoj Tabulky znovu a ve výzvě povol přístup.')
  if (res.status === 403) return new SheetsError('forbidden', 'K téhle tabulce nemáš přístup. Požádej vlastníka o sdílení' + (writing ? ' s právem úprav.' : '.'))
  if (res.status === 404) return new SheetsError('not_found', 'Tabulka nebo její list nebyly nalezeny. Byla tabulka přesunuta, přejmenována nebo list přejmenován?')
  if (res.status === 429) return new SheetsError('rate_limited', 'Google Tabulky dostávají moc požadavků. Počkej pár vteřin a zkus to znovu.', !writing)
  if (res.status === 400 && /exceeds grid limits|out of range|beyond/i.test(text)) {
    return new SheetsError('sheet_full', 'List v tabulce je zaplněný až do posledního řádku. V tabulce přidej další řádky (Vložit → Řádky níže) a akci zopakuj.')
  }
  if (res.status === 400 && /Unable to parse range/i.test(text)) return new SheetsError('range_not_found', `V tabulce chybí list nebo oblast, kterou appka čte (${text.replace(/^Unable to parse range:\s*/i, '')}). Byl list přejmenován nebo ještě nevznikl?`)
  if (res.status === 400) return new SheetsError('bad_request', `Google Tabulky požadavek odmítly${text ? `: ${text}` : '.'}`)
  if (res.status >= 500) return new SheetsError('server_unavailable', 'Google Tabulky teď neodpovídají. Zkus to za chvíli znovu.', !writing)
  return new SheetsError('upstream_error', writing
    ? 'Zápis se nepodařilo potvrdit. Načti data znovu a zkontroluj, jestli se změna uložila, než ji zopakuješ.'
    : 'Nepodařilo se spojit s Google Tabulkami. Zkus to znovu.')
}

const grid = (values: unknown): string[][] =>
  Array.isArray(values) ? values.map((r) => (Array.isArray(r) ? r.map((c) => (c == null ? '' : String(c))) : [])) : []

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export interface RestSheets {
  /** One range; an empty range gives an empty list. */
  get(range: string): Promise<string[][]>
  /** Several ranges in one call, in the order asked. */
  batchGet(ranges: string[]): Promise<string[][][]>
  /** Writes into the range. `null` cells are left as they are; formats, drop-downs and formulas stay. */
  update(range: string, values: Cell[][]): Promise<void>
  /** Tab titles and their numbers (the gid in a link that opens a tab). */
  sheetIds(): Promise<Record<string, number>>
}

export function restSheets(spreadsheetId: string, getToken: TokenSource, fetcher: Fetcher = (...a) => fetch(...a)): RestSheets {
  const id = encodeURIComponent(spreadsheetId)

  async function call(url: string, init: RequestInit, writing: boolean, attempt = 0): Promise<Response> {
    const token = getToken()
    if (!token) throw new SheetsError('needs_reauth', REAUTH)
    let res: Response
    try {
      res = await fetcher(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } })
    } catch {
      throw new SheetsError('network', 'Nepodařilo se spojit s Google Tabulkami. Zkontroluj připojení k internetu a zkus to znovu.', !writing)
    }
    if (res.ok) return res
    const err = await failure(res, writing)
    if (err.retryable && attempt === 0) {
      await wait(1200 + Math.random() * 600)
      return call(url, init, writing, 1)
    }
    throw err
  }

  return {
    async get(range) {
      const res = await call(`${BASE}/${id}/values/${encodeURIComponent(range)}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`, {}, false)
      const body = await res.json() as { values?: unknown }
      return grid(body.values)
    },
    async batchGet(ranges) {
      if (!ranges.length) return []
      const query = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&')
      const res = await call(`${BASE}/${id}/values:batchGet?${query}&majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`, {}, false)
      const body = await res.json() as { valueRanges?: { values?: unknown }[] }
      const got = body.valueRanges ?? []
      return ranges.map((_, i) => grid(got[i]?.values))
    },
    async update(range, values) {
      await call(`${BASE}/${id}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ range, majorDimension: 'ROWS', values }),
      }, true)
    },
    async sheetIds() {
      const res = await call(`${BASE}/${id}?fields=sheets.properties.sheetId,sheets.properties.title`, {}, false)
      const body = await res.json() as { sheets?: { properties?: { sheetId?: number; title?: string } }[] }
      return Object.fromEntries((body.sheets ?? []).flatMap(({ properties: p }) => (p?.title != null && p.sheetId != null ? [[p.title, p.sheetId]] : [])))
    },
  }
}
