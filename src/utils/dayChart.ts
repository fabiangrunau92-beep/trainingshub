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
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].find((s) => Math.floor(hi / s) - Math.ceil(lo / s) + 1 <= 4) ?? 100000
  const ticks: number[] = []
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t)
  return { lo, hi, ticks }
}

/** Kleinste gezeigte Spanne für HRV (ms) und Ruhepuls (Schläge): normales Auf und Ab soll nicht wie ein Sprung aussehen (Fabian 01.01.) */
export const CALM = { hrv: 30, rhr: 16 }
/** Wochenschnitte schwanken weniger als einzelne Tage */
export const CALM_WEEK = { hrv: 20, rhr: 10 }

/** Achse mit Luft: glatte Werte oben und unten, höchstens 5 gleiche Schritte, die Kurve füllt höchstens gut die Hälfte der Höhe */
export function calmAxis(values: number[], minSpan: number, top = Infinity): { lo: number; hi: number; ticks: number[] } {
  const a = Math.min(...values)
  const b = Math.max(...values)
  const span = Math.max(minSpan, (b - a) * 1.8)
  const from = Math.max(0, Math.min((a + b - span) / 2, top - span))
  for (const step of [1, 2, 5, 10, 20, 25, 50, 100, 200]) {
    const lo = Math.floor(from / step) * step
    const n = Math.ceil((Math.min(top, from + span) - lo) / step)
    if (n <= 5) return { lo, hi: lo + n * step, ticks: Array.from({ length: n + 1 }, (_, i) => lo + i * step) }
  }
  return { lo: a, hi: b, ticks: [a, b] }
}
