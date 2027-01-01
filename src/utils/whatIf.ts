/**
 * „Was wäre, wenn“: Folge einer anderen Trainingszeit für die Fitnesspunkte. Eine Rechnung, kein Plan und keine Vorhersage der Leistung.
 *
 * CTL_{t+1} = CTL_t + (L − CTL_t) · (1 − e^(−1/42)), L = Stunden je Woche · eigene Last je Stunde / 7 (dieselbe Formel wie in Intervals.icu).
 * Last je Stunde aus den eigenen Einheiten der letzten 90 Tage, bisherige Stunden aus den letzten 28 Tagen.
 * Krafttraining und Yoga zählen nicht mit, weil sie in Intervals hier nicht in die Fitness eingehen.
 */
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'
import { SPORT_RE } from './sport'

export const WEEKS = 12
export const BACK = 8
const K = 1 - Math.exp(-1 / 42)
const MIN_ACTS = 6
/** ab diesem Vielfachen der bisherigen Last kommt ein Hinweis (gleiche Grenze wie bei den Tageslimits) */
const JUMP = 1.3

export interface WhatIfBase {
  ctl: number
  /** Stunden je Woche, letzte 28 Tage */
  hours: number
  /** Last je Stunde, letzte 90 Tage */
  perHour: number
  /** Stunden je Woche, die den Stand halten */
  hold: number
  /** Fitnesspunkte vor BACK … 0 Wochen */
  past: (number | null)[]
}

const timed = (a: Activity) => !SPORT_RE.strength.test(a.type) && !/^Yoga$/i.test(a.type) && (a.durationSec ?? 0) > 0
const counts = (a: Activity) => timed(a) && (a.load ?? 0) > 0

export function whatIfBase(acts: Activity[], days: WellnessDay[], today: string): WhatIfBase | null {
  const l = acts.filter((a) => a.date <= today && a.date > addDaysIso(today, -90) && counts(a))
  const at = new Map(days.filter((d) => d.ctl != null).map((d) => [d.date, d.ctl as number]))
  const ctl = at.get(today) ?? at.get(addDaysIso(today, -1))
  if (l.length < MIN_ACTS || ctl == null) return null
  const h = (x: Activity[]) => x.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 3600
  const perHour = l.reduce((s, a) => s + (a.load ?? 0), 0) / h(l)
  return {
    ctl,
    perHour,
    // auch Einheiten ohne Last kosten Zeit
    hours: h(acts.filter((a) => a.date <= today && a.date > addDaysIso(today, -28) && timed(a))) / 4,
    hold: (7 * ctl) / perHour,
    past: Array.from({ length: BACK + 1 }, (_, i) => (i === BACK ? ctl : (at.get(addDaysIso(today, -7 * (BACK - i))) ?? null))),
  }
}

/** Fitnesspunkte nach 0 … WEEKS Wochen bei `hours` Stunden je Woche */
export function project(b: WhatIfBase, hours: number): number[] {
  const load = (hours * b.perHour) / 7
  const out = [b.ctl]
  let c = b.ctl
  for (let d = 1; d <= WEEKS * 7; d++) {
    c += (load - c) * K
    if (d % 7 === 0) out.push(c)
  }
  return out
}

/** letzter Tag vor den vergangenen zwei Wochen, an dem die Fitness mindestens `ctl` war */
export const lastAt = (days: WellnessDay[], ctl: number, today: string): string | null => {
  const until = addDaysIso(today, -14)
  return days.filter((d) => d.date <= until && (d.ctl ?? 0) >= ctl).reduce<string | null>((m, d) => (m == null || d.date > m ? d.date : m), null)
}

/** wie viel Prozent mehr als bisher; null = kein auffälliger Sprung */
export const jump = (b: WhatIfBase, hours: number): number | null => (b.hours > 0 && hours > b.hours * JUMP && hours - b.hours >= 1 ? Math.round((hours / b.hours - 1) * 100) : null)
