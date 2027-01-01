/**
 * Zielplaner: Ziel-Fitness (CTL) je Event, benötigte Rampe bis 1 Woche vor dem Termin (Tapering),
 * sichere Rampe ≤ 7 CTL/Woche (Coggan/Allen), Vergleich mit der Rampe der letzten 2 Wochen.
 */
import type { EventKind, GoalKind } from '../store/extrasStore'

export const GOAL_LABEL: Record<GoalKind, string> = {
  '5k': '5 km',
  '10k': '10 km',
  hm: 'Halbmarathon',
  m: 'Marathon',
  ultra: 'Ultralauf',
  ride100: 'Radtour 100 km',
  ride160: 'Radmarathon 160 km',
  rideUltra: 'Rad-Ultra (> 200 km)',
  fitness: 'Fitness +10',
  kmRun: 'Lauf-Kilometer bis …',
  kmRide: 'Rad-Kilometer bis …',
  weight: 'Zielgewicht',
}
export const GOAL_GROUPS: [string, GoalKind[]][] = [
  ['Lauf-Event', ['5k', '10k', 'hm', 'm', 'ultra']],
  ['Rad-Event', ['ride100', 'ride160', 'rideUltra']],
  ['Umfang & Körper', ['kmRun', 'kmRide', 'weight', 'fitness']],
]
export const isEvent = (k: GoalKind): k is EventKind => k !== 'kmRun' && k !== 'kmRide' && k !== 'weight'
const TARGET: Record<Exclude<EventKind, 'fitness' | 'ultra' | 'rideUltra'>, number> = { '5k': 30, '10k': 38, hm: 48, m: 60, ride100: 50, ride160: 65 }

/** Ziel-Fitness (CTL) je Event; Ultra skaliert mit der Distanz (Erfahrungswerte, gedeckelt) */
export function targetCtl(kind: EventKind, ctl: number, km?: number): number {
  if (kind === 'fitness') return Math.round(ctl + 10)
  if (kind === 'ultra') return Math.round(Math.min(90, 60 + Math.max(0, (km ?? 50) - 42) * 0.25))
  if (kind === 'rideUltra') return Math.round(Math.min(90, 65 + Math.max(0, (km ?? 200) - 160) * 0.08))
  return TARGET[kind]
}

export interface VolumePlan {
  done: number
  target: number
  weeks: number
  needWeek: number
  recentWeek: number
  status: 'done' | 'ok' | 'behind' | 'far' | 'over'
  text: string
}

/** Umfangsziel: Kilometer seit Start bis Datum */
export function planVolume(target: number, date: string, today: string, done: number, last28: number): VolumePlan {
  const weeks = Math.max(0.14, (Date.parse(date) - Date.parse(today)) / DAY / 7)
  const needWeek = Math.max(0, (target - done) / weeks)
  const recentWeek = last28 / 4
  const f0 = (v: number) => Math.round(v).toLocaleString('de-DE')
  if (done >= target) return { done, target, weeks, needWeek: 0, recentWeek, status: 'done', text: 'Geschafft!' }
  if (date < today) return { done, target, weeks, needWeek: 0, recentWeek, status: 'over', text: `Termin vorbei, ${f0(done)} von ${f0(target)} km geschafft.` }
  const status = recentWeek >= needWeek * 0.95 ? 'ok' : recentWeek >= needWeek * 0.7 ? 'behind' : 'far'
  const text = status === 'ok' ? `Im Plan: ${f0(recentWeek)} km/Woche, nötig ${f0(needWeek)}.` : `Nötig ${f0(needWeek)} km/Woche, zuletzt ${f0(recentWeek)}.`
  return { done, target, weeks, needWeek, recentWeek, status, text }
}

/**
 * Zielgewicht: nötige Rate je Woche; sicher ≤ 0,7 % Körpergewicht/Woche (ACSM ~0,5–1 %).
 * `start` = Gewicht beim Anlegen des Ziels: Wer abnehmen wollte und darunter liegt, ist fertig und muss nicht wieder zunehmen.
 */
export function planWeight(now: number, target: number, date: string, today: string, start?: number | null): { weeks: number; rate: number; safe: boolean; text: string } {
  const weeks = Math.max(0.14, (Date.parse(date) - Date.parse(today)) / DAY / 7)
  const rate = (target - now) / weeks
  const safe = Math.abs(rate) <= now * 0.007
  const f1 = (v: number) => Math.abs(v).toFixed(2).replace('.', ',')
  const passed = start != null && Math.abs(start - target) >= 0.3 && Math.sign(start - target) !== Math.sign(now - target)
  if (passed || Math.abs(target - now) < 0.3) return { weeks, rate: 0, safe: true, text: 'Zielgewicht erreicht.' }
  if (date < today) return { weeks, rate, safe: false, text: `Termin vorbei, es fehlen noch ${Math.abs(target - now).toFixed(1).replace('.', ',')} kg.` }
  const text = `${rate < 0 ? '−' : '+'}${f1(rate)} kg pro Woche nötig${safe ? ' – gut machbar.' : ' – zu schnell, Termin strecken.'}`
  return { weeks, rate, safe, text }
}

export interface GoalPlan {
  target: number
  weeks: number
  need: number
  recent: number
  projected: number
  status: 'done' | 'ok' | 'behind' | 'far' | 'steep' | 'taper' | 'over'
  text: string
}

const DAY = 86400000

/** Fitness zu Beginn eines Ziels: letzter Wert bis zum Starttag, sonst der erste danach. Fest, damit das Ziel nicht mitwandert */
export function ctlAtStart(days: { date: string; ctl?: number | null }[], start: string): number | null {
  const l = days.filter((d) => d.ctl != null).sort((a, b) => a.date.localeCompare(b.date))
  return (l.findLast((d) => d.date <= start) ?? l[0])?.ctl ?? null
}

export function planGoal(kind: EventKind, date: string, today: string, ctl: number, ctl14: number | null, km?: number, startCtl?: number | null): GoalPlan {
  // „Fitness +10“ zählt ab dem Start des Ziels, sonst wandert das Ziel mit jedem Fortschritt mit
  const target = targetCtl(kind, startCtl ?? ctl, km)
  const weeks = Math.max(0, (Date.parse(date) - Date.parse(today)) / DAY / 7)
  // die letzte ruhige Woche gibt es nur vor einem Wettkampf
  const build = Math.max(0.5, kind === 'fitness' ? weeks : weeks - 1)
  const need = Math.max(0, (target - ctl) / build)
  const recent = ctl14 != null ? (ctl - ctl14) / 2 : 0
  const projected = weeks < 1 && kind !== 'fitness' ? ctl : ctl + recent * build
  const f1 = (v: number) => v.toFixed(1).replace('.', ',')
  let status: GoalPlan['status']
  let text: string
  if (date < today) {
    status = 'over'
    text = 'Der Termin ist vorbei.'
  } else if (weeks < 1 && kind !== 'fitness') {
    // in der letzten Woche bringt mehr Training nichts mehr für den Tag
    status = 'taper'
    text = date === today ? 'Heute ist es so weit.' : 'Letzte Woche vor dem Termin: jetzt zählt Erholung, nicht mehr Umfang.'
  } else if (ctl >= target) {
    status = 'done'
    text = 'Ziel-Fitness erreicht – jetzt halten und frisch ankommen.'
  } else if (need > 7) {
    status = 'steep'
    text = `Nötig wären +${f1(need)} pro Woche – mehr als die übliche Faustregel (≤ 7). Ziel anpassen oder Termin verschieben.`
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
