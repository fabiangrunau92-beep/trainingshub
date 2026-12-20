/**
 * Zielplaner: Ziel-Fitness (CTL) je Event, benötigte Rampe bis 1 Woche vor dem Termin (Tapering),
 * sichere Rampe ≤ 7 CTL/Woche (Coggan/Allen), Vergleich mit der Rampe der letzten 2 Wochen.
 */
import type { GoalKind } from '../store/extrasStore'

export const GOAL_LABEL: Record<GoalKind, string> = { '5k': '5 km', '10k': '10 km', hm: 'Halbmarathon', m: 'Marathon', ride100: 'Radtour 100 km', ride160: 'Radmarathon 160 km', fitness: 'Fitness +10' }
const TARGET: Record<Exclude<GoalKind, 'fitness'>, number> = { '5k': 30, '10k': 38, hm: 48, m: 60, ride100: 50, ride160: 65 }

export interface GoalPlan {
  target: number
  weeks: number
  need: number
  recent: number
  projected: number
  status: 'done' | 'ok' | 'behind' | 'far' | 'steep'
  text: string
}

const DAY = 86400000

export function planGoal(kind: GoalKind, date: string, today: string, ctl: number, ctl14: number | null): GoalPlan {
  const target = kind === 'fitness' ? Math.round(ctl + 10) : TARGET[kind]
  const weeks = Math.max(0, (Date.parse(date) - Date.parse(today)) / DAY / 7)
  const build = Math.max(0.5, weeks - 1)
  const need = Math.max(0, (target - ctl) / build)
  const recent = ctl14 != null ? (ctl - ctl14) / 2 : 0
  const projected = ctl + recent * build
  const f1 = (v: number) => v.toFixed(1).replace('.', ',')
  let status: GoalPlan['status']
  let text: string
  if (ctl >= target) {
    status = 'done'
    text = 'Ziel-Fitness erreicht – jetzt halten und frisch ankommen.'
  } else if (need > 7) {
    status = 'steep'
    text = `Nötig wären +${f1(need)} pro Woche – mehr als sicher (≤ 7). Ziel anpassen oder Termin verschieben.`
  } else if (recent >= need * 0.9) {
    status = 'ok'
    text = `Im Plan: +${f1(recent)} pro Woche, nötig +${f1(need)}.`
  } else if (recent >= need * 0.5) {
    status = 'behind'
    text = `Leicht hinter dem Plan: +${f1(recent)} statt +${f1(need)} pro Woche.`
  } else {
    status = 'far'
    text = `Deutlich hinter dem Plan: nötig +${f1(need)} pro Woche.`
  }
  return { target, weeks, need, recent, projected, status, text }
}
