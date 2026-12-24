/**
 * Leistungsprofil aus Intervals' Bestwert-Kurven (nur gemessene Werte):
 * je Dauer bzw. Distanz Allzeit, letzte 12 Monate und letzte 90 Tage.
 * Stärke / Schwäche = Abstand der letzten 90 Tage zu DEINER eigenen Bestleistung
 * (kein Vergleich mit anderen, keine Typ-Schublade).
 */
import type { PaceCurve, PowerCurve } from '../api/intervals'

export const POWER_DURATIONS = [
  [5, '5 s'],
  [60, '1 min'],
  [300, '5 min'],
  [1200, '20 min'],
  [3600, '60 min'],
] as const
export const RUN_DISTANCES = [
  [1000, '1 km'],
  [5000, '5 km'],
  [10000, '10 km'],
  [21097.5, 'Halbmarathon'],
  [42195, 'Marathon'],
] as const

type C = { id: string; label: string }
const DAYS: Record<string, RegExp> = { d90: /^90d$|90 ?(d|tage|days)/i, y: /^1y$|1 ?(y|jahr|year)|365/i, all: /^all$|all|gesamt/i }
export const curveOf = <T extends C>(l: T[] | undefined, k: keyof typeof DAYS): T | undefined => l?.find((c) => DAYS[k].test(c.id) || DAYS[k].test(c.label))

export interface ProfileRow {
  key: number
  label: string
  /** Watt bzw. Sekunden */
  all: number | null
  y: number | null
  d90: number | null
  /** 90 Tage im Verhältnis zur Allzeit-Bestleistung (1 = gleich gut) */
  pct: number | null
}

export interface Profile {
  rows: ProfileRow[]
  strong: ProfileRow | null
  weak: ProfileRow | null
}

function pick(rows: ProfileRow[]): Profile {
  const r = rows.filter((x) => x.pct != null)
  if (r.length < 3) return { rows, strong: null, weak: null }
  const s = [...r].sort((a, b) => b.pct! - a.pct!)
  // nur nennen, wenn sich die Bereiche wirklich unterscheiden (≥ 3 Prozentpunkte)
  if (s[0].pct! - s.at(-1)!.pct! < 0.03) return { rows, strong: null, weak: null }
  return { rows, strong: s[0], weak: s.at(-1)! }
}

const powAt = (c: PowerCurve | undefined, sec: number) => {
  if (!c) return null
  const i = c.secs.indexOf(sec)
  return i >= 0 && c.watts[i] > 0 ? c.watts[i] : null
}
const paceAt = (c: PaceCurve | undefined, m: number) => {
  if (!c) return null
  const i = c.distance.findIndex((d) => Math.abs(d - m) / m < 0.01)
  return i >= 0 && c.secs[i] > 0 ? c.secs[i] : null
}

export function powerProfile(curves: PowerCurve[] | undefined): Profile {
  const all = curveOf(curves, 'all'), y = curveOf(curves, 'y'), d90 = curveOf(curves, 'd90')
  const rows = POWER_DURATIONS.map(([s, label]) => {
    const a = powAt(all, s), n = powAt(d90, s)
    return { key: s, label, all: a, y: powAt(y, s), d90: n, pct: a && n ? Math.min(1, n / a) : null }
  }).filter((r) => r.all != null)
  return pick(rows)
}

/** Lauf: Zeit in s; pct = Bestzeit ÷ Zeit der letzten 90 Tage (schneller = höher) */
export function runProfile(curves: PaceCurve[] | undefined): Profile {
  const all = curveOf(curves, 'all'), y = curveOf(curves, 'y'), d90 = curveOf(curves, 'd90')
  const rows = RUN_DISTANCES.map(([m, label]) => {
    const a = paceAt(all, m), n = paceAt(d90, m)
    return { key: m, label, all: a, y: paceAt(y, m), d90: n, pct: a && n ? Math.min(1, a / n) : null }
  }).filter((r) => r.all != null)
  return pick(rows)
}
