/**
 * Energie im Tagesverlauf: dieselbe Rechnung wie der Energie-Akku (utils/fitness), nur für jede Viertelstunde.
 * Jede Einheit zieht ihren Anteil an der Trainingslast genau in ihrer Zeit ab.
 * Müde Stunden: Drei-Prozess-Modell aus Schlafdruck S und innerer Uhr C (Åkerstedt & Folkard; Parameter nach
 *   Ingre 2014, PLoS One 9:e108679). Unter 7 gilt als schläfrig (Åkerstedt, Folkard & Portin 2004).
 *   An Gruppen geprüft, nicht an einzelnen Menschen. Die 12-Stunden-Schwingung U bleibt weg.
 */
import { energy } from './fitness'

export const STEP = 15

export interface EnergyInput {
  recovery: number
  strain: number
  /** Einheiten des Tages, Minuten seit 0 Uhr */
  acts: { start: number; end: number; load: number }[]
  wake: number
  end: number
  sleepH: number | null
  /** weitere Schlafblöcke [Beginn, Ende] */
  naps?: [number, number][]
}

export interface EnergyPoint {
  /** Minuten seit 0 Uhr, über 1440 = nächster Tag */
  t: number
  v: number
  tired: boolean
}

const S_LOW = 2.4
const S_HIGH = 14.3
const S_BED = 7.96
export const SLEEPY = 7
const pressure = (s0: number, h: number) => S_LOW + (s0 - S_LOW) * Math.exp(-0.0353 * h)
const recover = (s0: number, h: number) => S_HIGH - (S_HIGH - s0) * Math.exp(-0.381 * h)
const clockC = (min: number) => 2.5 * Math.cos((2 * Math.PI * (min / 60 - 16.8)) / 24)

/** Wachheit (etwa 1–16) zur Minute t */
export function alertness(t: number, wake: number, sleepH: number, naps: [number, number][] = []): number {
  let s = recover(S_BED, sleepH)
  let from = wake
  for (const [a, b] of [...naps].sort((x, y) => x[0] - y[0])) {
    if (a < from || b <= a || b > t) continue
    s = recover(pressure(s, (a - from) / 60), (b - a) / 60)
    from = b
  }
  return pressure(s, Math.max(0, t - from) / 60) + clockC(t)
}

/** Energie zur Minute t */
export function energyAt(i: EnergyInput, t: number): number {
  const total = i.acts.reduce((s, a) => s + a.load, 0)
  const done = total > 0 ? i.acts.reduce((s, a) => s + a.load * Math.min(1, Math.max(0, (t - a.start) / Math.max(1, a.end - a.start))), 0) / total : 1
  return energy(i.recovery, i.strain * done, (t - i.wake) / 60)!
}

export function energyCourse(i: EnergyInput): EnergyPoint[] {
  const ts: number[] = []
  for (let t = i.wake; t < i.end; t += STEP) ts.push(t)
  ts.push(i.end)
  return ts.map((t) => ({ t, v: energyAt(i, t), tired: i.sleepH != null && alertness(t, i.wake, i.sleepH, i.naps) < SLEEPY }))
}

/** längste zusammenhängende müde Zeit, mindestens eine Stunde; ein kurzes Tief nach frühem Aufstehen verdeckt sie nicht */
export function tiredSpan(p: EnergyPoint[]): [number, number] | null {
  let best: [number, number] | null = null
  for (let a = 0; a < p.length; a++) {
    if (!p[a].tired) continue
    let b = a
    while (b < p.length - 1 && p[b].tired) b++
    if (p[b].t - p[a].t >= 60 && (!best || p[b].t - p[a].t > best[1] - best[0])) best = [p[a].t, p[b].t]
    a = b
  }
  return best
}
