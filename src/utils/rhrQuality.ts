/**
 * Falsche Ruhepulswerte aussortieren. Manche Quellen schreiben den Tagesdurchschnitt oder den Puls beim Synchronisieren
 * in das Feld (Sommer 2026: 95 bis 114 zwischen Tagen mit 50 bis 58). Solche Werte verzerren Normalbereich, Erholung und Muster.
 * Verglichen wird mit dem unteren Viertel der Werte ±14 Tage: Das bleibt auch dann richtig, wenn fast die Hälfte der Tage falsch ist.
 * Ab dem 1,5-Fachen gilt ein Wert als Fehler. Fieber hebt den Ruhepuls um rund 10 Schläge je Grad und bleibt damit darunter.
 */
import type { WellnessDay } from './biometricsEngine'

const WIN = 14
export const RHR_MAX_FACTOR = 1.5
const MIN_N = 5
const DAY = 86400000

export function cleanRhr(days: WellnessDay[]): WellnessDay[] {
  const m = days.flatMap((w) => (w.restingHR != null && w.restingHR > 0 ? [{ t: Date.parse(w.date), v: w.restingHR }] : []))
  let a = 0
  let b = 0
  const limit = new Map<number, number>()
  for (const x of m) {
    while (m[a].t < x.t - WIN * DAY) a++
    while (b < m.length && m[b].t <= x.t + WIN * DAY) b++
    const l = m.slice(a, b).map((y) => y.v).sort((p, q) => p - q)
    if (l.length >= MIN_N) limit.set(x.t, l[Math.floor((l.length - 1) * 0.25)] * RHR_MAX_FACTOR)
  }
  let hit = false
  const out = days.map((w) => {
    const lim = w.restingHR != null ? limit.get(Date.parse(w.date)) : undefined
    if (lim == null || w.restingHR! < lim) return w
    hit = true
    return { ...w, restingHR: null }
  })
  return hit ? out : days
}
