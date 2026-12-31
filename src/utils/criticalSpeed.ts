/**
 * Dauertempo (Critical Speed): das Tempo, bis zu dem die Belastung im Gleichgewicht bleibt.
 * Modell: Strecke = Vorrat D′ + CS · Zeit, aus den Bestzeiten über 400, 800 und 5.000 m im Training
 *   (Smyth & Muniz-Pumares 2020, Med Sci Sports Exerc 52:2637; dort D′ = 136 ± 39 m).
 * Kurze Bestzeiten sind im Training selten ausgereizt. Liegt der eigene Vorrat außerhalb von 136 ± 39 m,
 * gilt der Mittelwert der Studie. Ob ein Lauf hart genug war, prüft der Puls (eigene Faustregel: Ø ab 88 % der Schwelle).
 */
import type { Activity } from './biometricsEngine'

export const DPRIME = 136
export const DPRIME_SD = 39
export const HARD_HR = 0.88
/** lange Strecken in m, die erste mit hartem Lauf zählt */
const LONG = [5000, 3000]

interface Curve {
  id: string
  distance: number[]
  secs: number[]
  activityId: string[]
}

export interface CriticalSpeed {
  /** m/s */
  cs: number
  /** Vorrat über dem Dauertempo in m */
  dPrime: number
  /** Vorrat aus eigenen Bestzeiten statt aus der Studie */
  own: boolean
  /** Spanne in m/s aus D′ ± 39 m */
  lo: number
  hi: number
  distM: number
  sec: number
  date: string
}

/** beste Zeit einer Kurve über genau diese Strecke (± 1 %) */
function at(c: Curve, d: number): { sec: number; id: string } | null {
  const i = c.distance.findIndex((x) => Math.abs(x - d) <= d * 0.01)
  return i >= 0 && c.secs[i] > 0 ? { sec: c.secs[i], id: c.activityId[i] ?? '' } : null
}

/** Ausgleichsgerade Strecke über Zeit: [Achsenabschnitt, Steigung] */
export function line(p: [number, number][]): [number, number] {
  const mx = p.reduce((s, x) => s + x[0], 0) / p.length
  const my = p.reduce((s, x) => s + x[1], 0) / p.length
  const b = p.reduce((s, x) => s + (x[0] - mx) * (x[1] - my), 0) / p.reduce((s, x) => s + (x[0] - mx) ** 2, 0)
  return [my - b * mx, b]
}

export function fromCurve(c: Curve, acts: Activity[], lthr: number | null): CriticalSpeed | null {
  if (!lthr) return null
  for (const d of LONG) {
    const long = at(c, d)
    const act = long && acts.find((a) => a.id === long.id)
    if (!long || !act || !act.avgHr || act.hrIssue || act.avgHr < HARD_HR * lthr) continue
    const [s4, s8] = [at(c, 400), at(c, 800)]
    let dPrime = DPRIME
    let own = false
    if (s4 && s8) {
      const [a] = line([[s4.sec, 400], [s8.sec, 800], [long.sec, d]])
      if (Math.abs(a - DPRIME) <= DPRIME_SD) {
        dPrime = a
        own = true
      }
    }
    const v = (x: number) => (d - x) / long.sec
    return { cs: v(dPrime), dPrime, own, lo: v(DPRIME + DPRIME_SD), hi: v(DPRIME - DPRIME_SD), distM: d, sec: long.sec, date: act.date }
  }
  return null
}

/** jetzt = letzte 90 Tage, sonst der beste ältere Wert (1 Jahr, dann alles) */
export function criticalSpeed(curves: Curve[], acts: Activity[], lthr: number | null): { now: CriticalSpeed | null; best: CriticalSpeed | null; year: boolean } {
  const of = (id: string) => {
    const c = curves.find((x) => x.id === id)
    return c ? fromCurve(c, acts, lthr) : null
  }
  const y = of('1y')
  // year = `best` stammt aus den letzten 12 Monaten
  return { now: of('90d'), best: y ?? of('all'), year: y != null }
}
