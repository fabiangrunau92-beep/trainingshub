/**
 * Dienste und Belastung: Was bedeutet der Dienstplan für das Training heute und in den nächsten Tagen?
 *
 * Der Erholungswert bleibt unverändert: HRV, Ruhepuls und Schlaf enthalten die Folgen vergangener Dienste schon.
 * Die Dienste zählen nur dort, wo die Messwerte noch nichts wissen: beim Dienst, der heute oder bald erst kommt.
 *
 * Belegt: Weniger als 11 h zwischen zwei Diensten kürzen den Schlaf und machen müder (Vedaa et al. 2016, Sleep Med Rev).
 * Hartes Training, das weniger als 4 h vor dem Einschlafen endet, geht mit späterem und kürzerem Schlaf, höherem Ruhepuls
 * und niedrigerer HRV einher (Leota et al. 2025, Nat Commun).
 * Faustregeln (nicht belegt): −30 % vor einem Nachtdienst, −20 % bei kurzem Wechsel und ab dem 6. Dienst in Folge,
 * Trainingsende 2 h vor der Bettzeit.
 */
import { addDaysIso } from './biometricsEngine'
import { HOME_MIN, KIND_LABEL, minOfDay, NAP_MIN, PREP_MIN, shiftOn, type Shift, type ShiftKind } from './shifts'

export const LONG_STREAK = 6
const SHORT_REST_H = 11
const CALM_MIN = 120
const HARD_MIN = 240
const MIN_WINDOW = 45
/** so viele Tage je Gruppe braucht ein Vergleich mindestens */
export const MIN_DAYS = 5

/** Dienste ohne freien Tag bis einschließlich `day` (0 = heute frei) */
export function streakAt(shifts: Shift[], day: string): number {
  let n = 0
  while (shiftOn(shifts, addDaysIso(day, -n))) n++
  return n
}

export interface DutyForm {
  factor: number
  why: string
}
/** Abschlag auf das Tageslimit durch den Dienst heute */
export function dutyForm(shifts: Shift[], day: string): DutyForm | null {
  const s = shiftOn(shifts, day)
  if (!s) return null
  if (s.kind === 'nacht') return { factor: 0.7, why: 'Heute Nacht hast du Dienst, deshalb heute 30 % weniger.' }
  const prev = shifts.filter((x) => x.end <= s.start).at(-1)
  const rest = prev ? (s.start - prev.end) / 3600000 : Infinity
  if (rest < SHORT_REST_H) return { factor: 0.8, why: `Nur ${Math.floor(rest)} Stunden zwischen den letzten beiden Diensten, deshalb heute 20 % weniger.` }
  const n = streakAt(shifts, day)
  return n >= LONG_STREAK ? { factor: 0.8, why: `${n}. Dienst in Folge, deshalb heute 20 % weniger.` } : null
}

export interface TrainWindow {
  from: number
  to: number
  /** harte Einheiten bis dahin beenden; null = im Fenster nicht mehr sinnvoll */
  hardUntil: number | null
}
/** Längstes freies Fenster (Minuten seit 0 Uhr) vor oder nach dem Dienst, mit Abstand zum Schlaf */
export function trainWindow(s: Shift, wakeMin: number, bedMin: number): TrainWindow | null {
  const start = minOfDay(s.start)
  const bed = ((bedMin % 1440) + 1440) % 1440
  const night = s.kind === 'nacht'
  // Bettzeit nach Mitternacht gehört noch zu diesem Abend
  const evening = bed < 720 ? bed + 1440 : bed
  const before = { from: wakeMin + 30, to: start - PREP_MIN - (night ? NAP_MIN : 0), hardUntil: start - PREP_MIN - (night ? NAP_MIN : 0) }
  const from = minOfDay(s.end) + HOME_MIN
  const hard = evening - HARD_MIN
  const after = { from, to: Math.min(evening - CALM_MIN, 1439), hardUntil: hard - from >= MIN_WINDOW ? hard : null }
  const best = !night && after.to - after.from > before.to - before.from ? after : before
  if (best.to - best.from < MIN_WINDOW) return null
  // auf 5 Minuten runden, immer nach innen
  return { from: Math.ceil(best.from / 5) * 5, to: Math.floor(best.to / 5) * 5, hardUntil: best.hardUntil == null ? null : Math.floor(best.hardUntil / 5) * 5 }
}

export interface NextRun {
  n: number
  from: string
  to: string
}
/** Lange Dienstserie, die läuft oder in den nächsten 7 Tagen beginnt; `until` = letzter Tag, den der Kalender kennt */
export function longRun(shifts: Shift[], day: string, until: string): NextRun | null {
  for (let i = 0; i <= 7; i++) {
    const d = addDaysIso(day, i)
    if (d > until) return null
    if (!shiftOn(shifts, d)) continue
    const from = addDaysIso(d, 1 - streakAt(shifts, d))
    let to = d
    while (shiftOn(shifts, addDaysIso(to, 1))) to = addDaysIso(to, 1)
    const n = streakAt(shifts, to)
    if (n >= LONG_STREAK) return { n, from, to }
  }
  return null
}

export interface DutyWeek {
  n: number
  hours: number
}
/** Dienste der letzten 7 Tage inkl. `day` */
export function dutyWeek(shifts: Shift[], day: string): DutyWeek {
  const l = shifts.filter((s) => s.day <= day && s.day > addDaysIso(day, -7))
  return { n: l.length, hours: l.reduce((h, s) => h + (s.end - s.start) / 3600000, 0) }
}

export type DutyGroup = ShiftKind | 'frei'
export const GROUP: Record<DutyGroup, string> = { ...KIND_LABEL, frei: 'Freier Tag' }
interface Stat {
  n: number
  mean: number
  se: number
}
export interface DutyEffect {
  group: DutyGroup
  recovery: Stat | null
  sleepH: Stat | null
}
const stat = (v: number[]): Stat | null => {
  if (v.length < MIN_DAYS) return null
  const mean = v.reduce((a, b) => a + b, 0) / v.length
  const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / (v.length - 1))
  return { n: v.length, mean, se: sd / Math.sqrt(v.length) }
}

/**
 * Erholung und Schlaf am Morgen NACH jeder Dienstart, nur eigene Tage. Freie Tage zählen erst ab dem ersten
 * bekannten Dienst, weil davor nicht klar ist, ob der Kalender leer oder der Tag frei war.
 */
export function dutyEffects(shifts: Shift[], rows: { date: string; recovery: number | null; sleepH: number | null }[]): DutyEffect[] {
  const first = shifts[0]?.day
  if (!first) return []
  const rec = new Map<DutyGroup, number[]>()
  const slp = new Map<DutyGroup, number[]>()
  const add = (m: Map<DutyGroup, number[]>, g: DutyGroup, v: number | null) => v != null && m.set(g, [...(m.get(g) ?? []), v])
  for (const r of rows) {
    const eve = addDaysIso(r.date, -1)
    if (eve < first) continue
    const g = shiftOn(shifts, eve)?.kind ?? 'frei'
    add(rec, g, r.recovery)
    add(slp, g, r.sleepH)
  }
  return (['frueh', 'tag', 'spaet', 'nacht', 'frei'] as const)
    .map((group) => ({ group, recovery: stat(rec.get(group) ?? []), sleepH: stat(slp.get(group) ?? []) }))
    .filter((x) => x.recovery || x.sleepH)
}

/** Deutlichster Unterschied zu freien Tagen, erst ab 2 Standardfehlern; null = zu wenig Tage */
export function dutyVerdict(list: DutyEffect[]): string | null {
  const free = list.find((x) => x.group === 'frei')
  const hits: { z: number; t: string }[] = []
  let compared = false
  for (const x of list) {
    if (x === free) continue
    for (const k of ['recovery', 'sleepH'] as const) {
      const a = x[k]
      const b = free?.[k]
      if (!a || !b) continue
      compared = true
      const d = a.mean - b.mean
      const z = Math.abs(d) / (Math.hypot(a.se, b.se) || Infinity)
      if (z < 2) continue
      const size = k === 'recovery' ? `die Erholung im Schnitt ${Math.round(Math.abs(d))} Punkte ${d < 0 ? 'niedriger' : 'höher'}` : `der Schlaf im Schnitt ${Math.round(Math.abs(d) * 60)} Minuten ${d < 0 ? 'kürzer' : 'länger'}`
      hits.push({ z, t: `Nach ${x.group === 'tag' ? 'einem Tagdienst' : `einem ${GROUP[x.group]}`} ist ${size} als nach freien Tagen.` })
    }
  }
  if (!compared) return null
  return hits.sort((a, b) => b.z - a.z)[0]?.t ?? 'Bisher kein klarer Unterschied zwischen Diensttagen und freien Tagen.'
}
