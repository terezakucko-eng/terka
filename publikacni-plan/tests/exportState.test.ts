import { describe, expect, it } from 'vitest'
import { exportCounts, NO_EXPORT, normalizeExportState, sheetLink } from '../src/lib/exportState'

describe('state of the spreadsheet export', () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-abcd'

  it('reads what the server keeps', () => {
    const state = normalizeExportState({ sheet: id, last: { at: 1765000000000, ok: true, akce: 211, publikace: 1430, error: '', trigger: 'manual', by: 'Tereza', dataAt: 1765000000000 } })
    expect(state.sheet).toBe(`https://docs.google.com/spreadsheets/d/${id}/edit`)
    expect(state.last).toEqual({ at: 1765000000000, ok: true, akce: 211, publikace: 1430, error: '', trigger: 'manual', by: 'Tereza' })
  })

  it('survives a missing or damaged document', () => {
    expect(normalizeExportState(undefined)).toEqual(NO_EXPORT)
    expect(normalizeExportState({ sheet: 5, last: { ok: true } })).toEqual(NO_EXPORT)
    expect(normalizeExportState({ last: { at: 1, ok: 'ano', akce: -3, publikace: 'x', trigger: 'jiny' } }).last).toEqual({ at: 1, ok: false, akce: 0, publikace: 0, error: '', trigger: 'schedule', by: '' })
  })

  it('offers only a Google Sheets address as a link', () => {
    const link = `https://docs.google.com/spreadsheets/d/${id}/edit?gid=0#gid=0`
    expect(sheetLink(link)).toBe(link)
    expect(sheetLink(`https://docs.google.com/spreadsheets/d/${id}`)).toBe(`https://docs.google.com/spreadsheets/d/${id}`)
    expect(sheetLink('javascript:alert(1)')).toBe('')
    expect(sheetLink(`https://example.test/spreadsheets/d/${id}/edit`)).toBe('')
    expect(sheetLink('')).toBe('')
  })

  it('counts in Czech', () => {
    expect(exportCounts({ akce: 1, publikace: 2 })).toBe('1 akce a 2 publikace')
    expect(exportCounts({ akce: 5, publikace: 1 })).toBe('5 akcí a 1 publikace')
    expect(exportCounts({ akce: 211, publikace: 1430 }).replace(/\s/g, ' ')).toBe('211 akcí a 1 430 publikací')
  })
})
