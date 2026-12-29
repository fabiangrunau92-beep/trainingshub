/**
 * Drinnen → draußen.
 * Laufband: Energiekosten je Meter nach Steigung (Minetti 2002, gültig bis ±45 %), draußen kommt der Luftwiderstand dazu:
 *   je 1 % des Körpergewichts als bremsende Kraft 6,13 % mehr Stoffwechselleistung (da Silva 2022). Gesucht ist das Tempo mit gleichem Aufwand.
 *   Ergebnis passt zu Jones & Doust 1996 (1 % Steigung ersetzt die Luft bei 10,5–18 km/h).
 * Rolle: Leistung = (Rollwiderstand + Steigung + Luft) · Tempo / Wirkungsgrad (Martin 1998), aufgelöst nach dem Tempo.
 */
import { addDaysIso, type Activity } from './biometricsEngine'
import { SPORT_RE } from './sport'

const G = 9.81
const RHO = 1.2

/** Tempo x im Bereich lo…hi, bei dem die steigende Funktion f den Zielwert erreicht */
export function solve(f: (x: number) => number, goal: number, lo: number, hi: number): number {
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2
    if (f(mid) < goal) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/* ------------------------------ Laufband ------------------------------ */

/** Energiekosten Laufen in J/kg/m, i = Steigung als Anteil (0,05 = 5 %) */
export const runCost = (i: number) => 155.4 * i ** 5 - 30.4 * i ** 4 - 43.3 * i ** 3 + 46.3 * i ** 2 + 19.5 * i + 3.6

/** Luftwiderstandsfläche eines Läufers in m² */
const RUN_CDA = 0.4
/** Mehraufwand durch Luft als Anteil der Kosten in der Ebene, v in m/s */
export const airShare = (v: number, kg: number) => (6.13 * 100 * 0.5 * RHO * RUN_CDA * v * v) / (kg * G) / 100

export interface TreadmillResult {
  /** gleicher Aufwand draußen auf flacher Strecke, km/h */
  flat: number
  /** gleicher Aufwand draußen am selben Anstieg, km/h */
  hill: number
  /** Steigung in %, mit der das Band bei diesem Tempo der flachen Straße entspricht */
  matchGrade: number
}

export function treadmill(kmh: number, gradePct: number, kg: number): TreadmillResult {
  const v = kmh / 3.6
  const i = gradePct / 100
  const c0 = runCost(0)
  const power = v * runCost(i)
  const outside = (grade: number) => (u: number) => u * (runCost(grade) + c0 * airShare(u, kg))
  return {
    flat: solve(outside(0), power, 0.1, 20) * 3.6,
    hill: solve(outside(i), power, 0.1, 20) * 3.6,
    matchGrade: solve(runCost, c0 * (1 + airShare(v, kg)), 0, 0.2) * 100,
  }
}

/* ------------------------------ Rolle ------------------------------ */

export const POSITIONS = [
  { v: 'up', t: 'Aufrecht', cda: 0.38 },
  { v: 'road', t: 'Rennrad', cda: 0.32 },
  { v: 'aero', t: 'Aero', cda: 0.27 },
] as const
export type Position = (typeof POSITIONS)[number]['v']

export interface RideCond {
  /** Fahrer + Rad in kg */
  kg: number
  cda: number
  gradePct?: number
  /** Gegenwind in km/h */
  windKmh?: number
}

/** nötige Leistung am Pedal in W, v in m/s */
export function rideWatts(v: number, c: RideCond): number {
  const a = Math.atan((c.gradePct ?? 0) / 100)
  const air = v + (c.windKmh ?? 0) / 3.6
  const force = c.kg * G * (0.005 * Math.cos(a) + Math.sin(a)) + 0.5 * RHO * c.cda * air * Math.abs(air)
  return (force * v) / 0.975
}

/** gleichmäßiges Tempo in km/h bei gegebener Leistung */
export const rideKmh = (watts: number, c: RideCond) => solve((v) => rideWatts(v, c), watts, 0, 40) * 3.6

/* ------------------------------ eigene Daten ------------------------------ */

const isIndoor = (a: Activity) => a.indoor === true || /^Virtual/i.test(a.type)

/** letzte Einheit drinnen mit Watt (Rad) bzw. Tempo (Laufen) */
export function lastIndoor(acts: Activity[], sport: 'run' | 'ride', end: string): Activity | null {
  return (
    acts
      .filter((a) => SPORT_RE[sport].test(a.type) && a.date <= end && isIndoor(a) && (sport === 'ride' ? (a.avgWatts ?? 0) > 0 : (a.avgSpeed ?? 0) > 0))
      .sort((a, b) => b.start.localeCompare(a.start))[0] ?? null
  )
}

/** eigene Fahrten draußen mit ähnlicher Leistung (±10 %, ab 10 km, letzte 365 Tage): mittleres Tempo, ab 3 Fahrten */
export function ownRides(acts: Activity[], watts: number, end: string): { n: number; kmh: number } | null {
  const from = addDaysIso(end, -365)
  const v = acts
    .filter((a) => SPORT_RE.ride.test(a.type) && a.indoor === false && !isIndoor(a) && a.date > from && a.date <= end)
    .filter((a) => (a.distanceM ?? 0) >= 10000 && a.avgSpeed && a.avgWatts && Math.abs(a.avgWatts - watts) <= watts * 0.1)
    .map((a) => a.avgSpeed! * 3.6)
    .sort((a, b) => a - b)
  if (v.length < 3) return null
  const m = v.length >> 1
  return { n: v.length, kmh: v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2 }
}
