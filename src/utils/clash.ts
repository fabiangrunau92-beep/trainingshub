/**
 * Zwei Werte widersprechen sich: erkennt Morgen, an denen Messwerte klar in verschiedene Richtungen zeigen.
 * z-Werte nach biometricsEngine: positiv = besser als üblich (auch beim Ruhepuls). Die Karte entscheidet nicht, wer recht hat.
 */
import type { DayMetrics } from './biometricsEngine'

export interface Side {
  k: 'hrv' | 'rhr' | 'recovery' | 'sleep'
  good: boolean
}
export interface Clash {
  good: Side
  bad: Side
}
/** außerhalb der üblichen Schwankung */
const OFF = 1
/** auf der anderen Seite mindestens klar im guten Teil */
const FINE = 0.5
/** Grenze der grünen Erholung und deutlich zu kurzer Schlaf (Anteil am Bedarf) */
const GREEN = 67
const SHORT = 70

export function clash(m: DayMetrics | null): Clash | null {
  // ohne stabilen Normalbereich wäre ein Widerspruch nur ein Messbeginn
  if (!m || m.status !== 'ok') return null
  const out = (good: Side['k'], bad: Side['k']): Clash => ({ good: { k: good, good: true }, bad: { k: bad, good: false } })
  const { hrvZ: h, rhrZ: r, recovery: rec, sleepPct: s } = m
  if (h != null && r != null) {
    if (h >= FINE && r <= -OFF) return out('hrv', 'rhr')
    if (r >= FINE && h <= -OFF) return out('rhr', 'hrv')
  }
  if (rec != null && rec >= GREEN) {
    if (r != null && r <= -OFF) return out('recovery', 'rhr')
    if (h != null && h <= -OFF) return out('recovery', 'hrv')
    if (s != null && s < SHORT) return out('recovery', 'sleep')
  }
  return null
}
