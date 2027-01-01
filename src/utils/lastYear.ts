/** Derselbe Zeitraum im Vorjahr, passend zu den Marken eines Verlaufs (utils/buckets) */
import type { Bucket, Unit } from './buckets'

/** gleicher Kalendertag ein Jahr früher; 29. Februar wird zum 28. */
export function yearBack(iso: string): string {
  const d = `${+iso.slice(0, 4) - 1}${iso.slice(4)}`
  return d.endsWith('-02-29') ? `${d.slice(0, 8)}28` : d
}

/** Tage und Wochen rücken um 52 Wochen, damit Montag auf Montag trifft; Monate und Quartale nach Kalender */
const back = (iso: string, unit: Unit) => (unit === 'day' || unit === 'week' ? new Date(Date.parse(iso + 'T12:00:00Z') - 364 * 864e5).toISOString().slice(0, 10) : yearBack(iso))

/**
 * Vorjahreswert je Marke. Ein laufender Monat wird nur bis zum selben Tag verglichen. `days` aufsteigend.
 * null, wenn es gar keinen echten Wert gibt (Tage vor dem ersten Training zählen sonst als 0).
 */
export function lastYear(list: Pick<Bucket, 'from' | 'to'>[], days: { date: string; v: number | null }[], unit: Unit, agg: 'avg' | 'sum'): (number | null)[] | null {
  if (!days.some((d) => d.v)) return null
  const out = list.map((b) => {
    const [from, to] = [back(b.from, unit), back(b.to, unit)]
    const v = days.flatMap((d) => (d.date >= from && d.date <= to && d.v != null && Number.isFinite(d.v) ? [d.v] : []))
    if (!v.length) return null
    const sum = v.reduce((a, x) => a + x, 0)
    return agg === 'sum' ? sum : sum / v.length
  })
  return out.some((v) => v != null) ? out : null
}
