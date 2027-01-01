/**
 * Tiefenanalyse: Zeitraumvergleich und Einflussfaktoren.
 * Einfluss = Ø Zielwert nach Tagen mit hohem Faktor (oberes Drittel) minus nach niedrigem (unteres Drittel),
 * plus Pearson-r. Faktor wird um `lag` Tage vorversetzt (Training gestern → Erholung heute).
 */
import type { DailyRow } from '../api/queries'

export interface Driver {
  key: string
  label: string
  /** Differenz hoch − niedrig in Einheiten des Zielwerts */
  diff: number
  /** relativ zum Ø des Zielwerts */
  rel: number
  r: number
  n: number
  hiLabel: string
}

type Get = (r: DailyRow) => number | null

export const FACTORS: { key: string; label: string; hiLabel: string; get: Get; lag: number }[] = [
  { key: 'load', label: 'Training am Vortag', hiLabel: 'nach harten Tagen', get: (r) => r.load, lag: 1 },
  { key: 'load2', label: 'Training vor 2 Tagen', hiLabel: '2 Tage nach harten Tagen', get: (r) => r.load, lag: 2 },
  { key: 'sleep', label: 'Schlafdauer', hiLabel: 'nach langen Nächten', get: (r) => r.sleepH, lag: 0 },
  { key: 'tsb', label: 'Form (TSB)', hiLabel: 'bei frischer Form', get: (r) => r.tsb, lag: 0 },
  { key: 'steps', label: 'Schritte am Vortag', hiLabel: 'nach aktiven Tagen', get: (r) => r.steps, lag: 1 },
]

export function pearson(x: number[], y: number[]): number {
  const n = x.length
  if (n < 3) return 0
  const mx = x.reduce((a, b) => a + b, 0) / n
  const my = y.reduce((a, b) => a + b, 0) / n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my)
    sxx += (x[i] - mx) ** 2
    syy += (y[i] - my) ** 2
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0
}

/** Erst ab 30 Tagen und nur, was über Zufall klar hinausgeht: aufeinanderfolgende Tage ähneln sich, deshalb strenger als üblich (eigene Grenze) */
export const solid = (d: Pick<Driver, 'r' | 'n'>) => d.n >= 30 && Math.abs(d.r) > 3 / Math.sqrt(d.n)

/** rows: bei mehreren Uhren vorher angleichen (utils/eras alignEras) */
export function drivers(rows: DailyRow[], target: Get, skip: string[] = []): Driver[] {
  const out: Driver[] = []
  for (const f of FACTORS) {
    if (skip.includes(f.key)) continue
    const pairs: [number, number][] = []
    for (let i = f.lag; i < rows.length; i++) {
      const x = f.get(rows[i - f.lag])
      const y = target(rows[i])
      if (x != null && y != null && Number.isFinite(x) && Number.isFinite(y)) pairs.push([x, y])
    }
    if (pairs.length < 12) continue
    const xs = pairs.map((p) => p[0])
    if (new Set(xs).size < 3) continue
    const sorted = [...pairs].sort((a, b) => a[0] - b[0])
    const k = Math.floor(sorted.length / 3)
    const lo = sorted.slice(0, k)
    const hi = sorted.slice(-k)
    const avg = (l: [number, number][]) => l.reduce((a, p) => a + p[1], 0) / l.length
    const diff = avg(hi) - avg(lo)
    const mean = pairs.reduce((a, p) => a + p[1], 0) / pairs.length
    out.push({ key: f.key, label: f.label, hiLabel: f.hiLabel, diff, rel: mean ? diff / Math.abs(mean) : 0, r: pearson(xs, pairs.map((p) => p[1])), n: pairs.length })
  }
  return out.sort((a, b) => Math.abs(b.r) - Math.abs(a.r))
}

/** Ø der letzten `len` Tage vs. der `len` davor */
export function periodCompare(rows: DailyRow[], get: Get, len: number): { now: number | null; prev: number | null } {
  const val = (l: DailyRow[]) => {
    const v = l.map(get).filter((x): x is number => x != null)
    return v.length >= Math.min(3, len) ? v.reduce((a, b) => a + b, 0) / v.length : null
  }
  return { now: val(rows.slice(-len)), prev: val(rows.slice(-2 * len, -len)) }
}

/** Perzentil des letzten Werts im Zeitraum (0–100) */
export function percentileOfLast(rows: DailyRow[], get: Get): number | null {
  const v = rows.map(get).filter((x): x is number => x != null)
  if (v.length < 5) return null
  const last = v[v.length - 1]
  return Math.round((v.filter((x) => x < last).length / (v.length - 1)) * 100)
}
