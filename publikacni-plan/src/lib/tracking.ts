import { formatRange, type ISODate } from './dates'
import { type ChannelTracking, type Metric, type Publikace, statusOf, type Tracking, uniq } from './model'

/**
 * Co sledujeme: what a publication on a tracked channel (TV, rádio, billboardy, kino) measures, and the documents
 * to ask the supplier for once it ends, so the actual results get into the plan.
 */

/** Publications that ended before this day are not asked for documents: tracking started with December 2026. */
export const TRACKING_SINCE: ISODate = '2026-12-01'

export interface ChannelsTracking {
  /** Some channel of the publication is tracked. */
  tracked: boolean
  /** Metrics of all its tracked channels, each once, in the order of the settings. */
  metrics: string[]
  /** What to ask for, by channel. */
  documents: { channel: string; text: string }[]
}

export function trackingOf(channels: string[], tracking: ChannelTracking[]): ChannelsTracking {
  const mine = tracking.filter((t) => channels.includes(t.channel) && (t.metrics.length > 0 || t.documents.trim()))
  return {
    tracked: mine.length > 0,
    metrics: uniq(mine.flatMap((t) => t.metrics)),
    documents: mine.filter((t) => t.documents.trim()).map((t) => ({ channel: t.channel, text: t.documents.trim() })),
  }
}

const filled = (m: Metric) => m.plan.trim() !== '' || m.actual.trim() !== ''

/**
 * Rows of the form and the detail: the metrics of the chosen channels, then the ones saved with a value that the
 * channels no longer have (a channel was changed or a metric removed in the settings), so nothing typed disappears.
 */
export function metricRows(channels: string[], tracking: ChannelTracking[], saved: Metric[]): Metric[] {
  const names = uniq([...trackingOf(channels, tracking).metrics, ...saved.filter(filled).map((m) => m.name)])
  return names.map((name) => saved.find((m) => m.name === name) ?? { name, plan: '', actual: '' })
}

/** Sets one value of a metric; a metric with no value left is dropped. */
export function setMetric(metrics: Metric[], name: string, field: 'plan' | 'actual', value: string): Metric[] {
  const i = metrics.findIndex((m) => m.name === name)
  const next = { ...(i >= 0 ? metrics[i] : { name, plan: '', actual: '' }), [field]: value }
  if (i < 0) return filled(next) ? [...metrics, next] : metrics
  return filled(next) ? metrics.map((m, j) => (j === i ? next : m)) : metrics.filter((_, j) => j !== i)
}

/** What is saved: values trimmed, empty metrics left out; nothing at all is no tracking. */
export function cleanTracking(t: Tracking | undefined | null): Tracking | null {
  if (!t) return null
  const metrics = t.metrics.map((m) => ({ name: m.name, plan: m.plan.trim(), actual: m.actual.trim() })).filter(filled)
  const clean = { supplier: t.supplier.trim(), metrics, documentsIn: t.documentsIn }
  return clean.supplier || metrics.length || clean.documentsIn ? clean : null
}

/** A copy for a new publication: the plan and the supplier stay, the results go. */
export function trackingForCopy(t: Tracking): Tracking {
  return { supplier: t.supplier, metrics: t.metrics.filter((m) => m.plan.trim()).map((m) => ({ ...m, actual: '' })), documentsIn: false }
}

/** Metrics of the channels with no actual value yet. */
export function missingActuals(p: Publikace, tracking: ChannelTracking[]): string[] {
  const saved = p.tracking?.metrics ?? []
  return trackingOf(p.channels, tracking).metrics.filter((name) => !saved.find((m) => m.name === name)?.actual.trim())
}

/**
 * The publication has ended (from December 2026 on), is on a tracked channel and its documents have not come:
 * some metric has no actual value and nobody marked the documents as in.
 */
export function awaitingDocuments(p: Publikace, tracking: ChannelTracking[], today: ISODate): boolean {
  const t = trackingOf(p.channels, tracking)
  if (!t.tracked || p.tracking?.documentsIn || p.dateTo < TRACKING_SINCE || statusOf(p, today) !== 'ukoncena') return false
  return t.metrics.length === 0 || missingActuals(p, tracking).length > 0
}

/** A message to the supplier asking for the documents, to paste into an e-mail. */
export function requestText(p: Publikace, tracking: ChannelTracking[]): string {
  const t = trackingOf(p.channels, tracking)
  const docs = t.documents.map((d) => (t.documents.length > 1 ? `- ${d.channel}: ${d.text}` : `- ${d.text}`))
  return [
    'Dobrý den,',
    '',
    `prosím o podklady k vyhodnocení: ${p.name} (${formatRange(p.dateFrom, p.dateTo)}).`,
    ...(docs.length ? ['', ...docs] : []),
    ...(t.metrics.length ? ['', `Potřebujeme hlavně: ${t.metrics.join(', ')}.`] : []),
    '',
    'Děkuji',
  ].join('\n')
}
