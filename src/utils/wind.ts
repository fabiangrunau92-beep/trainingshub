/**
 * Wind aus einer Radfahrt herausrechnen: Wie schnell wäre dieselbe Leistung ohne Wind gewesen?
 * Je Abschnitt (≈ 100 m) wird die nötige Leistung mit Wind bestimmt und nach dem Tempo ohne Wind aufgelöst
 *   (Leistungsmodell Martin 1998, rideWatts). Wind und Richtung kommen aus dem Wetter von Intervals.
 * Der gemeldete Wind gilt in 10 m Höhe. Auf Kopfhöhe des Fahrers kommt weniger an: Windprofil über bebautem Gebiet
 *   ergibt rund 0,35, 19 eigene Fahrten auf gleicher Strecke ergaben rund 0,2 (0,07–0,3). Mitte 0,25, Spanne 0,1–0,4.
 */
import { solve, rideWatts } from './indoor'

export const WIND_K = 0.25
const K_LO = 0.1
const K_HI = 0.4
const SEG_M = 100

export interface WindTrack {
  time: (number | null)[]
  dist: (number | null)[]
  alt: (number | null)[]
  pos: ([number, number] | null)[]
}

export interface WindEffect {
  /** Sekunden, die der Wind gekostet (+) oder geschenkt (−) hat */
  sec: number
  /** Spanne in Sekunden, kleiner Wert zuerst */
  lo: number
  hi: number
  /** Tempo ohne Wind im Verhältnis zum gefahrenen Tempo */
  ratio: number
  /** Anteil der Strecke mit Gegenwind in % */
  head: number
}

const rad = Math.PI / 180

/** Kurs von a nach b in Grad, 0 = Norden */
export function bearing(a: [number, number], b: [number, number]): number {
  const y = b[0] - a[0]
  const x = (b[1] - a[1]) * Math.cos(((a[0] + b[0]) / 2) * rad)
  return (Math.atan2(x, y) / rad + 360) % 360
}

interface Seg { ds: number; dt: number; dir: number; grade: number }

export function segments(t: WindTrack): Seg[] {
  const out: Seg[] = []
  let a = -1
  let prev = -1
  let stop = 0
  for (let i = 0; i < t.time.length; i++) {
    if (t.time[i] == null || t.dist[i] == null || !t.pos[i]) continue
    if (a < 0) { a = prev = i; continue }
    // Stehen zwischen zwei Punkten gehört nicht zum Tempo des Abschnitts
    const step = t.time[i]! - t.time[prev]!
    if (step > 0 && (t.dist[i]! - t.dist[prev]!) / step < 0.5) stop += step
    prev = i
    const ds = t.dist[i]! - t.dist[a]!
    if (ds < SEG_M) continue
    const dt = t.time[i]! - t.time[a]! - stop
    const dh = t.alt[i] != null && t.alt[a] != null ? t.alt[i]! - t.alt[a]! : 0
    if (dt > 0) out.push({ ds, dt, dir: bearing(t.pos[a]!, t.pos[i]!), grade: Math.max(-15, Math.min(15, (dh / ds) * 100)) })
    a = i
    stop = 0
  }
  return out
}

/** Tempo ohne Wind (m/s) bei gleicher Leistung; head = Gegenwind in m/s */
export function calmSpeed(v: number, head: number, kg: number, grade: number): number {
  const c = { kg, cda: 0.32, gradePct: grade }
  const p = rideWatts(v, { ...c, windKmh: head * 3.6 })
  // stehend, sehr langsam oder rollend: dort bestimmt nicht die Leistung das Tempo
  if (v < 3 || p < 20) return v
  return Math.max(v * 0.6, Math.min(v * 1.6, solve((x) => rideWatts(x, c), p, 0.5, 30)))
}

/** windMps in 10 m Höhe, windDeg = Richtung, aus der der Wind kommt */
export function windEffect(t: WindTrack, windMps: number, windDeg: number, kg: number): WindEffect | null {
  const segs = segments(t)
  const dist = segs.reduce((s, x) => s + x.ds, 0)
  if (dist < 3000) return null
  // nur Fahrzeit, ohne Ampeln und Pausen
  const moving = segs.filter((x) => x.ds / x.dt >= 1.5)
  const T = moving.reduce((s, x) => s + x.dt, 0)
  if (T <= 0) return null
  const calm = (k: number) => moving.reduce((s, x) => s + x.ds / calmSpeed(x.ds / x.dt, k * windMps * Math.cos((windDeg - x.dir) * rad), kg, x.grade), 0)
  const cost = (k: number) => T - calm(k)
  const sec = cost(WIND_K)
  const all = [sec, cost(K_LO), cost(K_HI)]
  const [lo, hi] = [Math.min(...all), Math.max(...all)]
  return { sec, lo, hi, ratio: T / (T - sec), head: (segs.filter((x) => Math.cos((windDeg - x.dir) * rad) > 0).reduce((s, x) => s + x.ds, 0) / dist) * 100 }
}
