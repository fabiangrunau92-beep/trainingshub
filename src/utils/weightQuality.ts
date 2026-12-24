/**
 * Unplausible Gewichtssprünge ignorieren (Fabian 24.12.: ≈ 84 kg stimmt, einzelne 77,4-kg-Einträge in
 * Intervals – vermutlich aus einem verbundenen Profil – sind falsch). Ein Wert zählt nicht, wenn er mehr als
 * 3 % vom Median der umliegenden ±45 Tage abweicht (mind. 4 Vergleichswerte). Körpergewicht schwankt
 * täglich um etwa 1–2 % (Wasser, Essen); 3 % an einem Tag sind keine echte Veränderung.
 */
import type { WellnessDay } from './biometricsEngine'

const SPAN = 45 * 86400000
const MAX_DEV = 0.03

export function cleanWeights(w: WellnessDay[]): WellnessDay[] {
  const pts = w.map((d, i) => ({ i, t: Date.parse(d.date + 'T12:00:00Z'), v: d.weight })).filter((p): p is { i: number; t: number; v: number } => typeof p.v === 'number' && p.v > 0)
  if (pts.length < 5) return w
  const bad = new Set<number>()
  for (const p of pts) {
    const near = pts.filter((q) => q.i !== p.i && Math.abs(q.t - p.t) <= SPAN).map((q) => q.v).sort((a, b) => a - b)
    if (near.length < 4) continue
    const m = near.length % 2 ? near[near.length >> 1] : (near[near.length / 2 - 1] + near[near.length / 2]) / 2
    if (Math.abs(p.v / m - 1) > MAX_DEV) bad.add(p.i)
  }
  return bad.size ? w.map((d, i) => (bad.has(i) ? { ...d, weight: null } : d)) : w
}
