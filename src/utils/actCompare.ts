/**
 * Einheit im Vergleich zu den letzten (bis zu 10) Einheiten derselben Sportart.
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

export function compareActivity(a: Activity, all: Activity[], n = 10): { items: CmpItem[]; n: number; headline: string | null } {
  const sp = sportOf(a.type)
  const prev = all
    .filter((x) => x.id !== a.id && sportOf(x.type) === sp && (x.date < a.date || (x.date === a.date && x.start < a.start)))
    .sort((x, y) => (x.start < y.start ? 1 : -1))
    .slice(0, n)
  if (prev.length < 3) return { items: [], n: prev.length, headline: null }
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
    { k: 'load', label: 'Belastung', f: (x) => x.load, better: null },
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
  return { items, n: prev.length, headline }
}
