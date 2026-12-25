/** Rechnen für die Tageskurve (components/DayChart) */
export interface DayPoint {
  date: string
  v: number | null
  /** Wert einer früheren Uhr */
  old?: boolean
}

/** leere Tage am Anfang weglassen, aber mindestens 14 Tage zeigen */
export function dayWindow(points: DayPoint[], min = 14): DayPoint[] {
  const first = points.findIndex((p) => p.v != null)
  return first < 0 ? points.slice(-min) : points.slice(Math.max(0, Math.min(first, points.length - min)))
}

/**
 * Wertebereich und 2–4 runde Achsenwerte. minSpan verhindert, dass kleine Schwankungen
 * (z. B. 1 Schlag Ruhepuls) wie große Sprünge aussehen.
 */
export function dayTicks(values: number[], minSpan: number): { lo: number; hi: number; ticks: number[] } {
  const a = Math.min(...values)
  const b = Math.max(...values)
  const span = Math.max(minSpan, (b - a) * 1.16)
  const lo = (a + b - span) / 2
  const hi = lo + span
  const step = [1, 2, 5, 10, 20, 50, 100].find((s) => Math.floor(hi / s) - Math.ceil(lo / s) + 1 <= 4) ?? 200
  const ticks: number[] = []
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t)
  return { lo, hi, ticks }
}
