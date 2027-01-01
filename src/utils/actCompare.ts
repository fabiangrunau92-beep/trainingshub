/**
 * Einheit im Vergleich zu ÄHNLICHEN Einheiten (gleiche Strecke bzw. gleicher Name, sonst ähnliche
 * Dauer ±20 % und Intensität ±5 IF-Punkte); erst wenn es davon zu wenige gibt, mit den letzten
 * (bis zu 10) Einheiten derselben Sportart.
 * Kennzahlen: Dauer, Distanz, Tempo, Ø Puls, Ø Leistung, Efficiency Factor, Load.
 */
import { SPORT_RE } from './sport'
import type { Activity } from './biometricsEngine'

export interface CmpItem {
  k: string
  label: string
  v: number
  ref: number
  /** relativ: (v − ref) / ref */
  rel: number
  /** true = besser, false = schlechter, null = neutral */
  good: boolean | null
}

const sportOf = (t: string) => (SPORT_RE.run.test(t) ? 'run' : SPORT_RE.ride.test(t) ? 'ride' : t)

/** Namen, die nichts über die Strecke sagen (automatische Titel) */
const GENERIC = /^(morning|afternoon|evening|night|lunch|morgen|mittag|abend|nacht|nachmittag|vormittag)?\s*(ride|run|walk|radfahrt|lauf|fahrt|ausfahrt|gehen|spaziergang|virtual ride|indoor cycling)?$/i
export const normName = (n: string) => n.trim().toLowerCase().replace(/\s+/g, ' ')
const isGeneric = (n: string) => !normName(n) || GENERIC.test(normName(n).replace(/^(zwift|amazfit|zepp)\s*[-–:]?\s*/, ''))

export type SimilarBy = 'route' | 'shape' | 'recent'

/** ähnliche frühere Einheiten: gleiche Strecke, sonst gleiche Dauer und Intensität */
export function similarActivities(a: Activity, all: Activity[], n = 10): { list: Activity[]; by: SimilarBy } {
  const sp = sportOf(a.type)
  const prev = all
    .filter((x) => x.id !== a.id && sportOf(x.type) === sp && (x.date < a.date || (x.date === a.date && x.start < a.start)))
    .sort((x, y) => (x.start < y.start ? 1 : -1))
  const name = normName(a.name)
  if (!isGeneric(a.name)) {
    const route = prev.filter((x) => normName(x.name) === name && (!a.distanceM || !x.distanceM || Math.abs(x.distanceM - a.distanceM) / a.distanceM < 0.1))
    if (route.length >= 3) return { list: route.slice(0, n), by: 'route' }
  }
  const d = a.durationSec ?? 0
  if (d >= 600) {
    const shape = prev.filter((x) => {
      const xd = x.durationSec ?? 0
      if (Math.abs(xd - d) / d > 0.2) return false
      if (a.intensity != null && x.intensity != null) return Math.abs(x.intensity - a.intensity) <= 5
      if (a.avgSpeed && x.avgSpeed) return Math.abs(x.avgSpeed - a.avgSpeed) / a.avgSpeed <= 0.1
      return false
    })
    if (shape.length >= 3) return { list: shape.slice(0, n), by: 'shape' }
  }
  return { list: prev.slice(0, n), by: 'recent' }
}

export function compareActivity(a: Activity, all: Activity[], n = 10): { items: CmpItem[]; n: number; headline: string | null; by: SimilarBy; similar: Activity[] } {
  const { list: prev, by } = similarActivities(a, all, n)
  if (prev.length < 3) return { items: [], n: prev.length, headline: null, by, similar: [] }
  const mean = (f: (x: Activity) => number | null | undefined) => {
    const v = prev.map(f).filter((x): x is number => x != null && x > 0)
    return v.length >= 3 ? v.reduce((s, x) => s + x, 0) / v.length : null
  }
  const defs: { k: string; label: string; f: (x: Activity) => number | null | undefined; better: 'up' | 'down' | null }[] = [
    { k: 'dur', label: 'Dauer', f: (x) => x.durationSec, better: null },
    { k: 'dist', label: 'Distanz', f: (x) => x.distanceM, better: null },
    { k: 'speed', label: 'Tempo', f: (x) => x.avgSpeed, better: 'up' },
    { k: 'hr', label: 'Ø Puls', f: (x) => x.avgHr, better: null },
    { k: 'watts', label: 'Ø Leistung', f: (x) => x.avgWatts, better: 'up' },
    { k: 'ef', label: 'Effizienz', f: (x) => x.ef, better: 'up' },
    { k: 'load', label: 'Last', f: (x) => x.load, better: null },
  ]
  const items: CmpItem[] = []
  for (const d of defs) {
    const v = d.f(a)
    const ref = mean(d.f)
    if (v == null || v <= 0 || ref == null) continue
    const rel = (v - ref) / ref
    items.push({ k: d.k, label: d.label, v, ref, rel, good: d.better == null || Math.abs(rel) < 0.02 ? null : d.better === 'up' ? rel > 0 : rel < 0 })
  }
  // Schlagzeile: auffälligste Abweichung, Effizienz/Tempo bevorzugt
  const pct = (r: number) => `${r > 0 ? '+' : '−'}${Math.round(Math.abs(r) * 100)} %`
  const ef = items.find((i) => i.k === 'ef')
  const sp2 = items.find((i) => i.k === 'speed' || i.k === 'watts')
  const dur = items.find((i) => i.k === 'dur')
  const hr = items.find((i) => i.k === 'hr')
  let headline: string | null = null
  if (ef && Math.abs(ef.rel) >= 0.03) headline = ef.rel > 0 ? `Effizienter als sonst (${pct(ef.rel)})` : `Weniger effizient als sonst (${pct(ef.rel)})`
  else if (sp2 && hr && sp2.rel > 0.03 && hr.rel <= 0.01) headline = `Schneller bei gleichem Puls (${pct(sp2.rel)})`
  else if (sp2 && Math.abs(sp2.rel) >= 0.04) headline = `${sp2.rel > 0 ? 'Schneller' : 'Ruhiger'} als Ø (${pct(sp2.rel)})`
  else if (dur && Math.abs(dur.rel) >= 0.25) headline = `${dur.rel > 0 ? 'Länger' : 'Kürzer'} als üblich (${pct(dur.rel)})`
  else headline = 'Im Rahmen deiner üblichen Einheiten'
  if (by !== 'recent' && sp2 && hr && sp2.rel > 0.02 && hr.rel <= 0.01 && !(ef && Math.abs(ef.rel) >= 0.03)) headline = `Bei ${by === 'route' ? 'gleicher Strecke' : 'ähnlicher Einheit'} ${sp2.k === 'watts' ? 'mehr Leistung' : 'schneller'} bei gleichem Puls (${pct(sp2.rel)})`
  return { items, n: prev.length, headline, by, similar: prev.slice(0, 5) }
}
