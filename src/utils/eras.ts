/**
 * Uhrenwechsel erkennen, ohne dass jemand etwas einträgt. Alle Werte bleiben sichtbar; Vergleiche sagen dazu,
 * wenn sie zwei Uhren mischen, denn jede Uhr misst HRV, Ruhepuls und Schlaf etwas anders.
 * Neue Messreihe, wenn
 * - mindestens 14 Tage kein Körperwert kam, oder
 * - sich an 3 Messtagen in Folge ändert, welche Werte die Quelle liefert (z. B. Schlafscore oder Bereitschaft)
 */
import type { WellnessDay } from './biometricsEngine'

export const ERA_GAP_DAYS = 14
const ERA_RUN = 3

/** Werte, die von der Uhr abhängen (Last, Fitness, Gewicht nicht) */
export const DEVICE_KEYS = ['recovery', 'hrv', 'rhr', 'sleepH', 'sleepPct', 'sleepScore', 'avgSleepingHR', 'respiration', 'spO2', 'steps', 'vo2max']
export const isDevice = (id: string) => DEVICE_KEYS.includes(id)

const has = (v: number | null | undefined) => v != null && v > 0
const sig = (w: WellnessDay) => (has(w.readiness) ? 'r' : has(w.sleepScore) ? 's' : has(w.sleepSecs) ? 'n' : null)

/** Beginn jeder Messreihe (älteste zuerst). days: aufsteigend nach Datum */
export function eraStarts(days: WellnessDay[]): string[] {
  const m = days.flatMap((w) => { const s = sig(w); return s ? [{ d: w.date, s }] : [] })
  if (!m.length) return []
  const out = [m[0].d]
  let cur = m[0].s
  for (let i = 1; i < m.length; i++) {
    const gap = (Date.parse(m[i].d) - Date.parse(m[i - 1].d)) / 86400000 > ERA_GAP_DAYS
    const next = m.slice(i, i + ERA_RUN)
    const swap = m[i].s !== cur && next.length === ERA_RUN && next.every((x) => x.s === m[i].s)
    if (!gap && !swap) continue
    cur = m[i].s
    out.push(m[i].d)
  }
  return out
}

/** Nummer der Messreihe an einem Tag */
export const eraOf = (starts: string[], date: string): number => starts.reduce((n, s, i) => (s <= date ? i : n), 0)

type Row = { era?: number }

/** Stammen die Werte aus mehr als einer Uhr? */
export function mixed<T extends Row>(rows: T[], get: (r: T) => number | null | undefined): boolean {
  return new Set(rows.filter((r) => get(r) != null).map((r) => r.era ?? 0)).size > 1
}

/**
 * Für Zusammenhänge: Werte früherer Uhren auf das Niveau der jetzigen schieben (Differenz der Mittelwerte).
 * So zählen auch alte Tage mit, ohne dass der Unterschied der Geräte wie ein Zusammenhang aussieht.
 * Messreihen mit weniger als 7 Werten fallen heraus. Nur zum Rechnen, nie zum Anzeigen einzelner Werte.
 */
export function alignEras<T extends Row>(rows: T[], keys: (keyof T)[]): T[] {
  if (new Set(rows.map((r) => r.era ?? 0)).size < 2) return rows
  const out = rows.map((r) => ({ ...r }))
  for (const k of keys) {
    const by = new Map<number, number[]>()
    for (const r of rows) if (typeof r[k] === 'number') by.set(r.era ?? 0, [...(by.get(r.era ?? 0) ?? []), r[k] as number])
    const m = new Map([...by].filter(([, l]) => l.length >= 7).map(([e, l]) => [e, l.reduce((a, b) => a + b, 0) / l.length]))
    if (!m.size) continue
    const ref = m.get(Math.max(...m.keys()))!
    for (const r of out) {
      if (typeof r[k] !== 'number') continue
      const q = m.get(r.era ?? 0)
      r[k] = (q == null ? null : (r[k] as number) - q + ref) as T[keyof T]
    }
  }
  return out
}
