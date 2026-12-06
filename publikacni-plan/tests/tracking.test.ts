import { describe, expect, it } from 'vitest'
import { DEFAULT_TRACKING, emptyLinks, type Publikace } from '../src/lib/model'
import {
  awaitingDocuments, cleanTracking, metricRows, missingActuals, requestText, setMetric, TRACKING_SINCE, trackingForCopy, trackingOf,
} from '../src/lib/tracking'

const tv = (over: Partial<Publikace> = {}): Publikace => ({
  id: 'p', name: 'TV sponzoring Vánoce', dateFrom: '2026-12-01', dateTo: '2026-12-31', channels: ['TV'],
  domains: ['Růžový Slon CZ'], stores: [], description: '', links: emptyLinks(), ready: true, ...over,
})

const results = (actual: string) => ({
  supplier: 'TV stanice',
  documentsIn: false,
  metrics: [
    { name: 'Zásah 1+ (%)', plan: '45 %', actual },
    { name: 'TRP', plan: '320', actual },
    { name: 'Průměrná frekvence', plan: '4,2', actual },
    { name: 'Afinita (%)', plan: '110', actual },
    { name: 'Počet spotů', plan: '60', actual },
  ],
})

describe('co sledujeme', () => {
  it('takes the metrics and documents of the tracked channels, each metric once', () => {
    const t = trackingOf(['TV', 'Rádio', 'Newsletter'], DEFAULT_TRACKING)
    expect(t.tracked).toBe(true)
    expect(t.metrics).toEqual(['Zásah 1+ (%)', 'TRP', 'Průměrná frekvence', 'Afinita (%)', 'Počet spotů', 'GRP'])
    expect(t.documents.map((d) => d.channel)).toEqual(['TV', 'Rádio'])
    expect(trackingOf(['Newsletter'], DEFAULT_TRACKING)).toEqual({ tracked: false, metrics: [], documents: [] })
  })

  it('keeps typed values in the rows even when the channel no longer tracks the metric', () => {
    const rows = metricRows(['Kino'], DEFAULT_TRACKING, [{ name: 'GRP', plan: '120', actual: '' }, { name: 'Návštěvnost', plan: '', actual: '5 400' }])
    expect(rows).toEqual([
      { name: 'Počet projekcí', plan: '', actual: '' },
      { name: 'Návštěvnost', plan: '', actual: '5 400' },
      { name: 'GRP', plan: '120', actual: '' },
    ])
  })

  it('sets one value and drops a metric left empty', () => {
    const one = setMetric([], 'TRP', 'plan', '320')
    expect(one).toEqual([{ name: 'TRP', plan: '320', actual: '' }])
    const two = setMetric(one, 'TRP', 'actual', '298')
    expect(two).toEqual([{ name: 'TRP', plan: '320', actual: '298' }])
    expect(setMetric(setMetric(two, 'TRP', 'plan', ''), 'TRP', 'actual', ' ')).toEqual([])
    expect(setMetric([], 'GRP', 'plan', '')).toEqual([])
  })

  it('saves nothing for an untouched section and trims what was typed', () => {
    expect(cleanTracking({ supplier: ' ', metrics: [{ name: 'TRP', plan: ' ', actual: '' }], documentsIn: false })).toBeNull()
    expect(cleanTracking(null)).toBeNull()
    expect(cleanTracking({ supplier: ' Rádio ', metrics: [{ name: 'GRP', plan: ' 180 ', actual: '' }], documentsIn: false }))
      .toEqual({ supplier: 'Rádio', metrics: [{ name: 'GRP', plan: '180', actual: '' }], documentsIn: false })
  })

  it('copies the plan and the supplier, not the results', () => {
    const copy = trackingForCopy({ ...results('300'), documentsIn: true })
    expect(copy.documentsIn).toBe(false)
    expect(copy.supplier).toBe('TV stanice')
    expect(copy.metrics.every((m) => m.actual === '' && m.plan)).toBe(true)
  })

  it('waits for documents once a tracked publication ended, until the actuals are in or it is marked', () => {
    const p = tv({ tracking: results('') })
    expect(awaitingDocuments(p, DEFAULT_TRACKING, '2026-12-31')).toBe(false)
    expect(awaitingDocuments(p, DEFAULT_TRACKING, '2027-01-01')).toBe(true)
    expect(missingActuals(p, DEFAULT_TRACKING)).toHaveLength(5)
    expect(awaitingDocuments(tv(), DEFAULT_TRACKING, '2027-01-01')).toBe(true)
    expect(awaitingDocuments(tv({ tracking: results('1') }), DEFAULT_TRACKING, '2027-01-01')).toBe(false)
    expect(awaitingDocuments(tv({ tracking: { ...results(''), documentsIn: true } }), DEFAULT_TRACKING, '2027-01-01')).toBe(false)
    expect(awaitingDocuments(tv({ channels: ['Newsletter'] }), DEFAULT_TRACKING, '2027-01-01')).toBe(false)
    expect(awaitingDocuments(tv(), [], '2027-01-01')).toBe(false)
  })

  it('does not ask for documents of what ended before tracking started', () => {
    expect(awaitingDocuments(tv({ dateFrom: '2026-11-01', dateTo: '2026-11-30' }), DEFAULT_TRACKING, '2027-01-01')).toBe(false)
    expect(TRACKING_SINCE).toBe('2026-12-01')
  })

  it('waits on a channel that only asks for documents until they are marked', () => {
    const onlyDocs = [{ channel: 'Eventy', metrics: [], documents: 'Fotky z akce' }]
    const p = tv({ channels: ['Eventy'] })
    expect(awaitingDocuments(p, onlyDocs, '2027-01-01')).toBe(true)
    expect(awaitingDocuments({ ...p, tracking: { supplier: '', metrics: [], documentsIn: true } }, onlyDocs, '2027-01-01')).toBe(false)
  })

  it('writes the request for the supplier', () => {
    const text = requestText(tv(), DEFAULT_TRACKING)
    expect(text).toContain('Dobrý den,')
    expect(text).toContain('TV sponzoring Vánoce (1. 12. – 31. 12. 2026)')
    expect(text).toContain('- Post-buy vyhodnocení')
    expect(text).toContain('Potřebujeme hlavně: Zásah 1+ (%), TRP, Průměrná frekvence, Afinita (%), Počet spotů.')
    expect(requestText(tv({ channels: ['TV', 'Rádio'] }), DEFAULT_TRACKING)).toContain('- Rádio: Potvrzení o odvysílání')
  })
})
