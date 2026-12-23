/**
 * Lernende Erholung: Passt die Erholung zu deinen echten Leistungen?
 *
 * Leistung eines Tages = Effizienz (EF, Leistung bzw. Tempo je Herzschlag) im Vergleich zu deinem
 * eigenen Median derselben Sportart in den 42 Tagen davor (nur Einheiten ≥ 20 min, ohne Puls-Ausreißer).
 * EF steigt mit Fitness und fällt bei Ermüdung (Allen & Coggan 2010, Training and Racing with a Power Meter), HRV-gesteuertes
 * Training wirkt individuell verschieden (Plews et al. 2013, Sports Med 43:773; Kiviniemi et al. 2007, Eur J Appl Physiol 101:743).
 *
 * Gelernt wird nur, wie stark HRV, Ruhepuls und Schlaf bei DIR mit der Tagesleistung zusammenhängen.
 * Die Standardgewichte 50/35/15 werden schrittweise angepasst (Schrumpfung zum Standard: erst ab
 * 20 Trainingstagen, voll erst nach vielen Wochen) und nur übernommen, wenn die neue Gewichtung deine
 * Leistung besser trifft als die alte.
 */
import type { Activity, DayMetrics } from './biometricsEngine'
import { SPORT_RE } from './sport'

export type FactorKey = 'hrv' | 'rhr' | 'sleep'
export type Weights = Record<FactorKey, number>
export const BASE_WEIGHTS: Weights = { hrv: 0.5, rhr: 0.35, sleep: 0.15 }
export const MIN_PAIRS = 20
/** Schrumpfung: so viele „Standard-Tage“ zählen mit */
const PRIOR_N = 40
const MIN_W = 0.1
const MAX_W = 0.7
const WINDOW = 42
const MIN_DUR = 20 * 60

export interface Pair {
  date: string
  z: Partial<Record<FactorKey, number>>
  /** Leistung relativ zum eigenen Median (0,03 = 3 % effizienter) */
  perf: number
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
const sportOf = (t: string) => (SPORT_RE.run.test(t) ? 'run' : SPORT_RE.ride.test(t) ? 'ride' : null)

/** Tagesleistung aus EF relativ zum eigenen Median derselben Sportart */
export function dailyPerf(acts: Activity[]): Map<string, number> {
  const ok = acts
    .filter((a) => a.ef != null && a.ef > 0 && !a.hrIssue && (a.durationSec ?? 0) >= MIN_DUR && sportOf(a.type))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const byDay = new Map<string, number[]>()
  for (let i = 0; i < ok.length; i++) {
    const a = ok[i]
    const sp = sportOf(a.type)
    const from = new Date(Date.parse(a.date + 'T12:00:00Z') - WINDOW * 86400000).toISOString().slice(0, 10)
    const prev: number[] = []
    for (let j = i - 1; j >= 0 && ok[j].date >= from; j--) if (ok[j].date < a.date && sportOf(ok[j].type) === sp) prev.push(ok[j].ef!)
    if (prev.length < 4) continue
    const r = a.ef! / median(prev) - 1
    if (Math.abs(r) > 0.3) continue // Messfehler, andere Strecke o. Ä.
    byDay.set(a.date, [...(byDay.get(a.date) ?? []), r])
  }
  return new Map([...byDay].map(([d, v]) => [d, v.reduce((s, x) => s + x, 0) / v.length]))
}

export function pairs(days: DayMetrics[], acts: Activity[]): Pair[] {
  const perf = dailyPerf(acts)
  const out: Pair[] = []
  for (const m of days) {
    const p = perf.get(m.date)
    if (p == null || !m.factors.length) continue
    const z: Pair['z'] = {}
    for (const f of m.factors) z[f.key as FactorKey] = f.z
    out.push({ date: m.date, z, perf: p })
  }
  return out
}

function pearson(x: number[], y: number[]): number | null {
  const n = x.length
  if (n < 5) return null
  const mx = x.reduce((s, v) => s + v, 0) / n
  const my = y.reduce((s, v) => s + v, 0) / n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my)
    sxx += (x[i] - mx) ** 2
    syy += (y[i] - my) ** 2
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null
}

/** gewichteter z-Wert eines Tages (fehlende Faktoren → renormieren, wie im Tagesrechner) */
export function scoreZ(z: Pair['z'], w: Weights): number | null {
  let s = 0
  let ws = 0
  for (const k of ['hrv', 'rhr', 'sleep'] as FactorKey[]) {
    if (z[k] == null) continue
    s += w[k] * z[k]!
    ws += w[k]
  }
  return ws > 0 ? s / ws : null
}

/** Unterschied der Leistung zwischen deinen erholtesten und müdesten Dritteln der Tage */
export function spread(ps: Pair[], w: Weights): number | null {
  const v = ps.map((p) => [scoreZ(p.z, w), p.perf] as const).filter((x): x is readonly [number, number] => x[0] != null)
  if (v.length < 9) return null
  v.sort((a, b) => a[0] - b[0])
  const k = Math.floor(v.length / 3)
  const avg = (a: (readonly [number, number])[]) => a.reduce((s, x) => s + x[1], 0) / a.length
  return avg(v.slice(-k)) - avg(v.slice(0, k))
}

export interface Calibration {
  n: number
  weights: Weights
  /** gelernte Gewichte übernommen? */
  applied: boolean
  /** Leistungsunterschied grün vs. müde (Anteil) mit Standard- und mit deiner Gewichtung */
  spreadBase: number | null
  spreadMine: number | null
  r: Partial<Record<FactorKey, number>>
}

export function calibrate(ps: Pair[]): Calibration {
  const n = ps.length
  const r: Calibration['r'] = {}
  for (const k of ['hrv', 'rhr', 'sleep'] as FactorKey[]) {
    const sel = ps.filter((p) => p.z[k] != null)
    const c = pearson(
      sel.map((p) => p.z[k]!),
      sel.map((p) => p.perf),
    )
    if (c != null) r[k] = c
  }
  const spreadBase = spread(ps, BASE_WEIGHTS)
  const none: Calibration = { n, weights: BASE_WEIGHTS, applied: false, spreadBase, spreadMine: null, r }
  if (n < MIN_PAIRS) return none
  const pos = (k: FactorKey) => Math.max(0, r[k] ?? 0)
  const tot = pos('hrv') + pos('rhr') + pos('sleep')
  if (tot <= 0) return none
  const blend = (k: FactorKey) => (BASE_WEIGHTS[k] * PRIOR_N + (pos(k) / tot) * n) / (PRIOR_N + n)
  const raw: Weights = { hrv: blend('hrv'), rhr: blend('rhr'), sleep: blend('sleep') }
  const cl = (x: number) => Math.min(MAX_W, Math.max(MIN_W, x))
  const s = cl(raw.hrv) + cl(raw.rhr) + cl(raw.sleep)
  const weights: Weights = { hrv: cl(raw.hrv) / s, rhr: cl(raw.rhr) / s, sleep: cl(raw.sleep) / s }
  const spreadMine = spread(ps, weights)
  const better = spreadMine != null && spreadBase != null && spreadMine > spreadBase
  return better ? { n, weights, applied: true, spreadBase, spreadMine, r } : { ...none, spreadMine }
}
