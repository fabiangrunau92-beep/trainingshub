/** Herausforderungen auf Zeit: Fortschritt aus echten Daten ab Startdatum */
import type { DailyRow } from '../api/queries'
import { addDaysIso, type Activity } from './biometricsEngine'
import { SPORT_RE } from './sport'

export interface ChallengeDef {
  id: string
  title: string
  desc: string
  days: number
  goal: number
  unit: string
  icon: 'moon' | 'run' | 'ride' | 'flame' | 'steps' | 'heart'
  measure: (rows: DailyRow[], acts: Activity[], o: { sleepGoal: number }) => number
}

const km = (l: Activity[], re: RegExp) => l.filter((a) => re.test(a.type)).reduce((s, a) => s + (a.distanceM ?? 0), 0) / 1000

export const CHALLENGES: ChallengeDef[] = [
  { id: 'sleep30', title: '30 Nächte Schlafziel', desc: 'An 25 von 30 Nächten höchstens 30 min unter deinem Schlafziel.', days: 30, goal: 25, unit: 'Nächte', icon: 'moon', measure: (r, _a, o) => r.filter((x) => x.sleepH != null && x.sleepH >= o.sleepGoal - 0.5).length },
  { id: 'run100', title: '100 km Laufen', desc: '100 Laufkilometer in 30 Tagen.', days: 30, goal: 100, unit: 'km', icon: 'run', measure: (_r, a) => km(a, SPORT_RE.run) },
  { id: 'ride500', title: '500 km Rad', desc: '500 Radkilometer in 30 Tagen.', days: 30, goal: 500, unit: 'km', icon: 'ride', measure: (_r, a) => km(a, SPORT_RE.ride) },
  { id: 'sessions12', title: '12 Einheiten', desc: '12 Trainingseinheiten in 4 Wochen – Regelmäßigkeit schlägt Umfang.', days: 28, goal: 12, unit: 'Einheiten', icon: 'flame', measure: (_r, a) => a.length },
  { id: 'steps14', title: '14 Tage 8.000 Schritte', desc: 'An 14 Tagen mindestens 8.000 Schritte.', days: 21, goal: 14, unit: 'Tage', icon: 'steps', measure: (r) => r.filter((x) => (x.steps ?? 0) >= 8000).length },
  { id: 'z2_10', title: '10 Stunden Grundlage', desc: '10 h in Herzfrequenz-Zone 1–2 in 4 Wochen.', days: 28, goal: 10, unit: 'h', icon: 'heart', measure: (_r, a) => a.reduce((s, x) => s + ((x.hrZoneSecs?.[0] ?? 0) + (x.hrZoneSecs?.[1] ?? 0)) / 3600, 0) },
]

export interface ChallengeState {
  def: ChallengeDef
  value: number
  pct: number
  dayIdx: number
  daysLeft: number
  done: boolean
  over: boolean
  /** erwarteter Anteil nach Zeit (für „im Soll“) */
  expected: number
}

export function evalChallenge(def: ChallengeDef, start: string, today: string, rows: DailyRow[], acts: Activity[], sleepGoal: number): ChallengeState {
  const end = addDaysIso(start, def.days - 1)
  const upto = today < end ? today : end
  const r = rows.filter((x) => x.date >= start && x.date <= upto)
  const a = acts.filter((x) => x.date >= start && x.date <= upto)
  const value = def.measure(r, a, { sleepGoal })
  // beim Zurückblättern vor den Start: noch kein Tag vergangen
  const dayIdx = today < start ? 0 : Math.max(1, Math.round((Date.parse(upto) - Date.parse(start)) / 86400000) + 1)
  return { def, value, pct: Math.min(1, value / def.goal), dayIdx, daysLeft: Math.max(0, def.days - dayIdx), done: value >= def.goal, over: today > end, expected: Math.min(1, dayIdx / def.days) }
}
