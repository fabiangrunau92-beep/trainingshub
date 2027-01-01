/**
 * Wochenplaner: die nächsten sieben Tage, jeden Tag neu gerechnet aus dem, was wirklich war.
 *
 * Er ersetzt die Tageslimits nicht, sondern plant darunter: Jeder Tag läuft durch utils/limits, und zwar mit den schon
 * geplanten Einheiten davor. Dienste kommen aus utils/duty (freies Fenster, Abstand zum Schlaf), Ziele aus utils/goal.
 * Ausgefallene Einheiten werden nie einfach verschoben: Geplant wird immer neu. Passt ein harter Reiz noch mit Abstand
 * in die Woche, steht er an einem anderen Tag, sonst fällt er weg. Lockere Einheiten werden nicht nachgeholt.
 *
 * Belegt: überwiegend lockeres Training mit wenigen harten Einheiten (Seiler 2010), in der Wettkampfwoche weniger Umfang
 * bei gleicher Intensität (Bosquet et al. 2007, Med Sci Sports Exerc), mindestens ein Ruhetag pro Woche (Meeusen et al. 2013).
 * Faustregeln (nicht belegt): 48 h zwischen harten Einheiten, Umfang je Phase, höchstens drei Trainingstage am Stück,
 * leichtere Woche nach mindestens vier vollen, nach drei Dienstnächten in fünf Tagen und nach einer Krankheit erst locker.
 */
import type { Goal, PhaseKind } from '../store/extrasStore'
import { activityLoad, addDaysIso, type Activity } from '../utils/biometricsEngine'
import { CALM_MIN, dutyForm, trainWindow, type TrainWindow } from '../utils/duty'
import { isEvent, planGoal, type GoalPlan } from '../utils/goal'
import { dayLimits, type Limit } from '../utils/limits'
import type { ReadinessLevel } from '../utils/readiness'
import { isOwn } from '../utils/ownSessions'
import { ACWR_MIN_WEEK, isTrainDay } from '../utils/science'
import { KIND_LABEL, nightEndingOn, shiftOn, wakeOn, type Shift } from '../utils/shifts'
import { SPORT_RE } from '../utils/sport'
import { isCardio, isHard, topEffort, unknownHard, isSession } from './performance'
import { formId, isHardKind, minFor, strength, WEEK_FORMS, workout, type PlanKind, type PlanSport } from './sessions'

export const PLAN_DAYS = 7
export const HARD_GAP = 2
export const MAX_RUN = 3
/** so viele Dienstnächte in den letzten fünf Tagen gelten als Serie; der erste freie Tag danach bleibt locker */
export const NIGHT_ROW = 3
/** höchster Anteil Läufe an den Ausdauereinheiten, solange kein Laufziel ansteht */
export const RUN_MAX = 0.6

export type PeriodId = 'pause' | 'restart' | 'regen' | 'taper' | 'specific' | 'build' | 'base'
export const PERIOD_LABEL: Record<PeriodId, string> = { pause: 'Pause', restart: 'Wiedereinstieg', regen: 'Regenerationswoche', taper: 'Wettkampfvorbereitung', specific: 'Spezifische Phase', build: 'Aufbau', base: 'Grundlage' }
/** Umfang gegen das Übliche und Zahl harter Einheiten je Phase */
const PERIOD: Record<PeriodId, { vol: number; hard: number }> = {
  pause: { vol: 0, hard: 0 },
  restart: { vol: 0.8, hard: 0 },
  regen: { vol: 0.6, hard: 0 },
  taper: { vol: 0.55, hard: 1 },
  specific: { vol: 1.05, hard: 2 },
  build: { vol: 1.07, hard: 2 },
  base: { vol: 1.05, hard: 1 },
}

export type EditKind = 'accept' | 'skip' | 'short' | 'easy' | 'sport' | 'alt' | 'move' | 'form'
/** Härte einer Einheit: Kommendes legt der Plan fest, Gemachtes wird gemessen */
export type Level = 'easy' | 'mid' | 'hard'
export const levelOf = (k: PlanKind): Level => (k === 'intervals' ? 'hard' : k === 'tempo' ? 'mid' : 'easy')
/** Wunsch zu einem Tag; der letzte gilt */
export interface PlanEdit { day: string; a: EditKind; to?: string; at: number; /** was verschoben wurde */ kind?: PlanKind; sport?: PlanSport; /** gewählter Ablauf bei gleicher Härte (sessions.formId) */ form?: string }

/** Was der Plan an einem Tag vorhatte, für den Vergleich am nächsten Tag */
export interface Planned { kind: PlanKind; sport: PlanSport | null; minutes: number; title: string; load: number }

export type Why =
  | 'done' | 'night' | 'afternight' | 'noroom' | 'rest' | 'restrule' | 'sick' | 'vacation' | 'limit' | 'stop' | 'wish' | 'event' | 'pre' | 'free' | 'filler'
  | 'ill' | 'hardfree' | 'hardfit' | 'hardwish' | 'long' | 'easyafter' | 'easybefore' | 'easy' | 'easyform' | 'restart' | 'regen' | 'strength' | 'alt'

export interface PlanDay {
  date: string
  kind: PlanKind
  sport: PlanSport | null
  title: string
  minutes: number
  intensity: string
  steps: string
  parts: string[]
  load: number
  why: Why
  /** Satzteil aus der Rechnung (Limit, Ruhetag-Grund) */
  note: string | null
  shift: Shift | null
  /** freies Zeitfenster an Diensttagen */
  win: TrainWindow | null
  /** der Kalender kennt diesen Tag */
  known: boolean
  done: boolean
  edit: EditKind | null
  /** geplante Art vor dem Wunsch „lieber locker“ */
  base: PlanKind
  /** Obergrenze fürs Laufen an diesem Tag in km, aus den echten Läufen */
  maxKm: number | null
  /** die andere Ausdauersportart wäre an dem Tag auch möglich */
  swap: boolean
  /** Grund für diese Obergrenze */
  capWhy: string | null
}

export type MissKind = 'missed' | 'swapped' | 'more' | 'harder' | 'less' | 'done' | 'extra'
export interface Review { date: string; plan: Planned; state: MissKind; min: number; load: number }

export interface WeekPlan {
  from: string
  period: PeriodId
  /** Grund für die Phase */
  reason: 'phase' | 'sick' | 'gap' | 'weeks' | 'event' | 'steady' | 'unsteady'
  days: PlanDay[]
  /** geplante Minuten und das, was zuletzt üblich war */
  minutes: number
  usual: number
  hard: number
  goal: { g: Goal; plan: GoalPlan } | null
  /** letzte drei Tage und die Einheit von heute gegen den Plan */
  review: Review[]
  /** harte Einheit entfiel, weil die Form zu tief fiele */
  eased: boolean
  /** erwartete Fitness am Ende der Woche */
  ctlEnd: number | null
}

export interface PlanInput {
  day: string
  acts: Activity[]
  /** Tageszeilen, aufsteigend bis `day`, mindestens 42 */
  rows: { date: string; load: number; ctl: number | null; atl: number | null; recovery: number | null }[]
  readiness: ReadinessLevel | null
  /** Ruhetag laut utils/science.autoRest */
  rest: { rest: boolean; why: string } | null
  /** Limits von heute (mit Tagesform) */
  limits: Limit[]
  stop: string | null
  /** abends: heute nichts mehr vorschlagen */
  late: boolean
  shifts: Shift[]
  covered: (d: string) => boolean
  /** übliche Aufsteh- und Bettzeit in Minuten */
  wakeMin: number
  bedMin: number
  sleepH: number
  goals: Goal[]
  phase: { kind: PhaseKind; since: string } | null
  /** Sportart, bei der es gerade wehtut */
  pain: 'run' | 'ride' | 'all' | null
  /** heute Krankheitsanzeichen angegeben; nach Fieber ist bis einschließlich `feverTill` frei */
  ill?: boolean
  feverTill?: string | null
  /** letzte beendete Krankheitsphase */
  sick?: { end: string; days: number } | null
  /** mehrere kurze Nächte hintereinander, zuverlässig gemessen */
  tired?: boolean
  edits: PlanEdit[]
  planned: Record<string, Planned>
  /** aus eigenen Daten gelernt (coach/learn), sonst die Faustregel */
  gap?: number
  maxRun?: number
}

const between = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0)
const med = (l: number[]) => { const s = [...l].sort((a, b) => a - b); return s[s.length >> 1] }
const down5 = (m: number) => Math.floor(m / 5) * 5
const mins = (l: Activity[]) => l.reduce((s, a) => s + (a.durationSec ?? 0) / 60, 0)

/** Nach vier vollen Wochen ohne leichtere und mit sinkender Erholung oder tiefer Form: Zeit für weniger */
export function needRegen(rows: PlanInput['rows']): boolean {
  if (rows.length < 36) return false
  const w = [0, 1, 2, 3, 4].map((k) => rows.slice(rows.length - 1 - (k + 1) * 7, rows.length - 1 - k * 7).reduce((s, r) => s + r.load, 0))
  const avg = mean(w)
  if (avg < ACWR_MIN_WEEK || w.slice(0, 4).some((x) => x < avg * 0.75)) return false
  const rec = (l: PlanInput['rows']) => l.map((r) => r.recovery).filter((x): x is number => x != null)
  const a = rec(rows.slice(-7)), b = rec(rows.slice(-35, -7))
  const last = rows.findLast((r) => r.ctl != null && r.atl != null)
  const tired = !!last && last.ctl! - last.atl! < -10
  return tired || (a.length >= 4 && b.length >= 10 && mean(a) < mean(b) - 8)
}

export function periodOf(i: PlanInput, goal: WeekPlan['goal']): Pick<WeekPlan, 'period' | 'reason'> {
  const k = i.phase?.kind
  if (k === 'sick' || k === 'rest') return { period: 'pause', reason: 'phase' }
  if (k === 'taper') return { period: 'taper', reason: 'phase' }
  // so viele Tage locker, wie die Krankheit dauerte, mindestens zwei und höchstens sieben (eigene Regel)
  if (i.sick && i.sick.end <= i.day && between(i.sick.end, i.day) < Math.min(7, Math.max(2, i.sick.days))) return { period: 'restart', reason: 'sick' }
  const days = new Set(i.acts.filter((a) => a.date < i.day && a.date >= addDaysIso(i.day, -28) && isSession(a)).map((a) => a.date))
  const last = [...days].sort().at(-1)
  const two = [...days].filter((d) => d >= addDaysIso(i.day, -14)).length
  if (!last || between(last, i.day) >= 10 || two < 2) return { period: 'restart', reason: 'gap' }
  const left = goal ? between(i.day, goal.g.date) : null
  if (left != null && left <= 10) return { period: 'taper', reason: 'event' }
  if (needRegen(i.rows)) return { period: 'regen', reason: 'weeks' }
  if (left != null && left <= 42) return { period: 'specific', reason: 'event' }
  if (k === 'build') return { period: 'build', reason: 'phase' }
  const weeks = Array.from({ length: 6 }, (_, n) => i.acts.filter((a) => isSession(a) && a.date < addDaysIso(i.day, -n * 7) && a.date >= addDaysIso(i.day, -(n + 1) * 7)).length)
  return weeks.filter((n) => n >= 3).length >= 5 ? { period: 'build', reason: 'steady' } : { period: 'base', reason: 'unsteady' }
}

/** Letzte drei Tage (oder die Tage `ks` zurück): Was war geplant, was ist daraus geworden? */
export function review(planned: Record<string, Planned>, acts: Activity[], day: string, edits: PlanEdit[], ks = [3, 2, 1]): Review[] {
  return ks.flatMap((k): Review[] => {
    const date = addDaysIso(day, -k), plan = planned[date]
    const e = edits.filter((x) => x.day === date).at(-1)
    if (!plan || e?.a === 'skip' || e?.a === 'move') return []
    const did = acts.filter((a) => a.date === date && isSession(a))
    const min = Math.round(mins(did)), load = did.reduce((s, a) => s + (activityLoad(a) ?? 0), 0)
    const r = (state: MissKind) => [{ date, plan, state, min, load }]
    if (plan.kind === 'rest') return did.length && (did.some(isHard) || load >= 40) ? r('extra') : []
    if (!did.length) return r('missed')
    if (plan.load > 0 && load > plan.load * 1.5 && load - plan.load >= 20) return r('more')
    // locker geplant, nach den Zonenzeiten aber zügig oder hart; eine selbst gewählte Intensität steht schon im Plan
    if (!isHardKind(plan.kind) && plan.sport !== 'strength' && did.some(isHard)) return r('harder')
    // ohne Zonenzeiten lässt sich nicht sagen, dass es locker war
    if (isHardKind(plan.kind) && !did.some(isHard) && !did.some(unknownHard)) return r('swapped')
    // Kraft geplant, aber Ausdauer gemacht, oder umgekehrt
    if ((plan.sport === 'strength') !== did.some((a) => SPORT_RE.strength.test(a.type)) && (plan.sport === 'strength' || !did.some(isCardio))) return r('swapped')
    return r(min < plan.minutes * 0.6 ? 'less' : 'done')
  })
}

export function weekPlan(i: PlanInput): WeekPlan {
  const dates = Array.from({ length: PLAN_DAYS }, (_, k) => addDaysIso(i.day, k))
  const past = i.acts.filter((a) => a.date < i.day && isSession(a))
  const l42 = past.filter((a) => a.date >= addDaysIso(i.day, -42))
  const l90 = past.filter((a) => a.date >= addDaysIso(i.day, -90))
  const cardio42 = l42.filter(isCardio)
  const ctl0 = i.rows.findLast((r) => r.ctl != null)?.ctl ?? null
  const atl0 = i.rows.findLast((r) => r.atl != null)?.atl ?? null
  const ev = i.goals.filter((g) => isEvent(g.kind) && g.date >= i.day).sort((a, b) => a.date.localeCompare(b.date))[0]
  const ctl14 = i.rows.at(-15)?.ctl ?? null
  const goal = ev && isEvent(ev.kind) && ctl0 != null ? { g: ev, plan: planGoal(ev.kind, ev.date, i.day, ctl0, ctl14, ev.km) } : null
  const { period, reason } = periodOf(i, goal)
  const gapDays = Math.max(HARD_GAP, i.gap ?? 0), maxRun = i.maxRun ?? MAX_RUN

  // Umfang und Häufigkeit aus dem, was wirklich üblich war
  const usual = Math.round(mins(past.filter((a) => a.date >= addDaysIso(i.day, -28) && isCardio(a))) / 4)
  const freq = new Set(cardio42.map((a) => a.date)).size / 6
  const n = period === 'pause' ? 0 : Math.round(Math.min(5, Math.max(2, period === 'restart' ? Math.min(3, freq) : freq)))
  const goalMin = period === 'restart' ? Math.max(60, Math.min(150, usual * PERIOD.restart.vol)) : Math.max(period === 'regen' || period === 'taper' ? 45 : 75, usual * PERIOD[period].vol)
  const hardWant = i.phase?.kind === 'injured' || i.phase?.kind === 'stress' || i.phase?.kind === 'travel' || i.rows.length < 14 ? 0 : Math.min(PERIOD[period].hard, n >= 4 ? 2 : n >= 2 ? 1 : 0)
  const strWant = period === 'pause' || period === 'taper' ? 0 : Math.min(2, Math.round(new Set(l42.filter((a) => SPORT_RE.strength.test(a.type)).map((a) => a.date)).size / 6))

  // Sportart: wie zuletzt, ein Termin zieht in seine Richtung, Schmerzen oder Verletzung schließen aus
  const runs = cardio42.filter((a) => SPORT_RE.run.test(a.type)).length
  const known = (s: 'run' | 'ride') => i.limits.some((l) => l.sport === s)
  const noRun = i.phase?.kind === 'injured' || i.pain === 'run' || i.pain === 'all'
  const noRide = i.pain === 'ride' || i.pain === 'all'
  let share = cardio42.length ? runs / cardio42.length : known('run') ? 1 : 0
  if (ev) share = /^ride/.test(ev.kind) ? Math.min(share, 0.3) : ev.kind === 'fitness' ? share : Math.max(share, 0.6)
  // Ziel „am Rad besser werden“: genug Fahrten, und harte wie lange Einheiten zuerst aufs Rad, weil dort der Aufprall fehlt.
  // Ein Laufziel geht vor. Anteil und Reihenfolge sind eigene Regeln.
  const rideFirst = known('ride') && !noRide && !(ev && ev.kind !== 'fitness' && !/^ride/.test(ev.kind))
  if (rideFirst) share = Math.min(share, RUN_MAX)
  if (noRun || !known('run')) share = 0
  else if (noRide || !known('ride')) share = 1
  const noSport = (noRun || !known('run')) && (noRide || !known('ride'))

  const perMin = (s: PlanSport) => { const l = l90.filter((a) => SPORT_RE[s].test(a.type) && !isHard(a)).map((a) => (activityLoad(a) ?? 0) / ((a.durationSec ?? 0) / 60)).filter((x) => x > 0); return l.length >= 3 ? med(l) : s === 'strength' ? 0.5 : 0.75 }
  const rate = { run: perMin('run'), ride: perMin('ride'), strength: perMin('strength') }
  const loadOf = (k: PlanKind, s: PlanSport | null, m: number) => (!s ? 0 : Math.round(m * rate[s] * (k === 'intervals' ? 1.4 : k === 'tempo' ? 1.25 : k === 'easy' ? 0.85 : 1)))
  const speed = (s: 'run' | 'ride') => { const l = l90.filter((a) => SPORT_RE[s].test(a.type) && a.avgSpeed).map((a) => a.avgSpeed!); return l.length ? med(l) : s === 'run' ? 2.1 : 6.5 }

  // „lieber locker“ und übrige Wünsche gelten nebeneinander: „Locker“ und „Kürzer“ heben sich nicht auf
  const edit = (d: string) => i.edits.filter((e) => e.day === d && e.a !== 'easy' && e.a !== 'form').at(-1) ?? null
  const level = (d: string) => i.edits.filter((e) => e.day === d && e.a === 'easy').at(-1) ?? null
  const moved = (d: string) => i.edits.filter((e) => e.a === 'move' && e.to === d && edit(e.day) === e).at(-1) ?? null

  /* ---- 1. Was geht an welchem Tag? ---- */
  interface Slot { d: string; shift: Shift | null; win: TrainWindow | null; free: boolean; known: boolean; max: number; hardOk: boolean; off: { why: Why; note: string | null } | null }
  const slots: Slot[] = dates.map((d, k) => {
    const shift = shiftOn(i.shifts, d), kn = i.covered(d) || !!shift
    const win = shift ? trainWindow(shift, wakeOn(i.shifts, d, i.wakeMin, i.sleepH), i.bedMin) : null
    const s: Slot = { d, shift, win, free: kn && !shift, known: kn, max: shift ? (win ? win.to - win.from : 0) : 24 * 60, hardOk: !shift || (shift.kind !== 'nacht' && win?.hardUntil != null && win.hardUntil - win.from >= 60), off: null }
    const off = (why: Why, note: string | null = null) => { s.off ??= { why, note } }
    if (edit(d)?.a === 'skip' || (edit(d)?.a === 'move' && !moved(d))) off('wish')
    if (period === 'pause') off(i.phase?.kind === 'sick' ? 'sick' : 'rest')
    if (i.phase?.kind === 'vacation') off('vacation')
    if (ev?.date === d) off('event')
    if (nightEndingOn(i.shifts, d)) off('afternight')
    if (i.feverTill && d <= i.feverTill) off('ill')
    // nach einer Serie von Dienstnächten ist auch der erste freie Tag noch nichts für Hartes
    if (nightEndingOn(i.shifts, addDaysIso(d, -1)) && [1, 2, 3, 4, 5].filter((n) => shiftOn(i.shifts, addDaysIso(d, -n))?.kind === 'nacht').length >= NIGHT_ROW) s.hardOk = false
    if (k === 0) {
      if (i.rest?.rest) off('restrule', i.rest.why)
      else if (i.stop) off('stop', i.stop)
      else if (i.late) off('rest')
      if (i.readiness === 'reduced' || i.readiness === 'rest' || i.ill || i.tired) s.hardOk = false
    }
    if (s.max < 30) off('noroom')
    if (ev && between(d, ev.date) >= 0 && between(d, ev.date) <= 2) s.hardOk = false
    if (ev && between(d, ev.date) === 1) off('pre')
    return s
  })
  const today = i.acts.filter((a) => a.date === i.day && isSession(a))
  const todayLoad = i.acts.filter((a) => a.date === i.day).reduce((s, a) => s + (activityLoad(a) ?? 0), 0)
  const doneToday = today.length > 0 && (isTrainDay(todayLoad) || today.some(isOwn))

  /* ---- 2. Harte Tage, lange Einheit, lockere Tage ---- */
  const pick = new Map<string, { kind: PlanKind; why: Why }>()
  const hardDays = new Set(i.acts.filter((a) => a.date >= addDaysIso(i.day, -7) && isSession(a) && (isHard(a) || unknownHard(a))).map((a) => a.date))
  // unerwartet viel am Vortag zählt wie eine harte Einheit
  const rev = review(i.planned, i.acts, i.day, i.edits)
  // die Einheit von heute richtet die nächsten Tage sofort neu aus, nicht erst morgen
  const now = doneToday ? review(i.planned, i.acts, i.day, i.edits, [0]).filter((r) => ['harder', 'more', 'extra', 'swapped'].includes(r.state)) : []
  for (const r of [...rev, ...now]) if (r.state === 'more' || r.state === 'harder' || r.state === 'extra') hardDays.add(r.date)
  const far = (d: string) => [...hardDays].every((h) => Math.abs(between(h, d)) >= gapDays)
  const busy = (d: string) => pick.has(d) || (d === i.day && doneToday)
  const open = (s: Slot) => !s.off && !busy(s.d) && !(s.d === i.day && doneToday)
  for (const s of slots) {
    const own = edit(s.d), lv = level(s.d)
    // übernommene Einheiten bleiben stehen, solange der Tag sie hergibt
    const m = moved(s.d) ?? (own?.a === 'accept' ? own : null) ?? (lv?.kind ? lv : null)
    if (!m?.kind || m.kind === 'rest' || s.off || !open(s)) continue
    const ok = !isHardKind(m.kind) || (s.hardOk && far(s.d))
    pick.set(s.d, { kind: ok ? m.kind : 'easy', why: ok ? 'hardwish' : 'easyafter' })
    if (!lv && ok && isHardKind(m.kind)) hardDays.add(s.d)
  }
  let eased = false
  const hardIn = () => [...hardDays].filter((d) => d >= i.day).length + (rev.some((r) => (r.state === 'more' || r.state === 'harder') && between(r.date, i.day) <= 2) ? 1 : 0)
  // die letzten drei Tage zählen mit, damit nach zwei harten Tagen nicht gleich zwei weitere folgen
  const recent = [...hardDays].filter((d) => d < i.day && d >= addDaysIso(i.day, -3)).length
  while (hardIn() + Math.max(0, recent - 1) < hardWant) {
    const c = slots.filter((s) => open(s) && s.hardOk && far(s.d) && !['alt', 'skip'].includes(edit(s.d)?.a ?? '') && !level(s.d)).map((s) => {
      const k = between(i.day, s.d)
      const next = slots[k + 1]
      return { s, v: (s.free ? 2 : 0) - k * 0.25 + (k === 0 ? (i.readiness === 'high' ? 1.5 : 0) : 0) - (next?.shift?.kind === 'nacht' ? 0.5 : 0) + (s.max >= 90 ? 0.5 : 0) }
    }).sort((a, b) => b.v - a.v)[0]
    if (!c) break
    // abwechselnd: in der Grundlage erst Tempo, im Aufbau erst Intervalle
    const first = period === 'build' || period === 'specific' ? 'intervals' : 'tempo'
    const have = [...pick.values()].some((x) => x.kind === first)
    pick.set(c.s.d, { kind: have ? (first === 'tempo' ? 'intervals' : 'tempo') : first, why: c.s.free ? 'hardfree' : 'hardfit' })
    hardDays.add(c.s.d)
  }
  const loads = new Map(i.rows.map((r) => [r.date, r.load]))
  const isOn = (d: string) => (d < i.day ? isTrainDay(loads.get(d) ?? 0) : busy(d))
  /** Trainingstage am Stück, wenn `d` dazukommt */
  const runWith = (d: string) => { let n1 = 1; for (let k = 1; isOn(addDaysIso(d, -k)); k++) n1++; for (let k = 1; isOn(addDaysIso(d, k)); k++) n1++; return n1 }
  const count = () => [...pick.values()].filter((x) => x.kind !== 'strength').length + (doneToday && today.some(isCardio) ? 1 : 0)
  const near = (d: string) => (isOn(addDaysIso(d, -1)) ? 1 : 0) + (isOn(addDaysIso(d, 1)) ? 1 : 0)
  const place = (kind: PlanKind, why: Why, score: (s: Slot) => number, ok: (s: Slot) => boolean = () => true) => {
    // der Tag vor einer Dienstnacht bleibt frei, solange es einen anderen gibt
    const c = slots.filter((s) => open(s) && ok(s) && runWith(s.d) <= maxRun).map((s) => ({ s, v: score(s) - (s.shift?.kind === 'nacht' ? 3 : 0) })).sort((a, b) => b.v - a.v || a.s.d.localeCompare(b.s.d))[0]
    if (!c) return false
    pick.set(c.s.d, { kind, why })
    return true
  }
  if (!noSport && n > 0) {
    if (n >= 3 && !['regen', 'taper', 'restart'].includes(period) && count() < n)
      place('long', 'long', (s) => (s.free ? 2 : 0) + ([0, 6].includes(new Date(s.d + 'T12:00:00Z').getUTCDay()) ? 0.5 : 0) - near(s.d) * 0.4, (s) => s.max >= 75)
    while (count() < n && place('easy', period === 'restart' ? 'restart' : period === 'regen' ? 'regen' : 'easy', (s) => -near(s.d) + (s.free ? 0.3 : 0) - between(i.day, s.d) * 0.05)) { /* bis die übliche Zahl erreicht ist */ }
  }
  const strPast = i.acts.filter((a) => a.date > addDaysIso(i.day, -3) && SPORT_RE.strength.test(a.type)).length
  for (let k = strPast ? 1 : 0; k < strWant; k++) if (!place('strength', 'strength', (s) => -near(s.d) * 0.3 - between(i.day, s.d) * 0.05 - (isHardKind(pick.get(addDaysIso(s.d, 1))?.kind ?? 'rest') ? 2 : 0), (s) => s.d !== i.day || (i.readiness !== 'reduced' && i.readiness !== 'rest'))) break

  /* ---- 3. Minuten, Sportart, Limits, Form der Reihe nach ---- */
  const runBreak = !i.acts.some((a) => SPORT_RE.run.test(a.type) && a.date < i.day && a.date >= addDaysIso(i.day, -30))
  const mix = { run: 0, all: 0 }
  const sim: Activity[] = [...i.acts]
  let ctl = ctl0 ?? 0, atl = atl0 ?? 0
  const nCardio = [...pick.values()].filter((x) => x.kind !== 'strength').length
  const hardN = [...pick.values()].filter((x) => isHardKind(x.kind)).length
  const hasLong = [...pick.values()].some((x) => x.kind === 'long')
  const left = Math.max(0, goalMin - (doneToday ? mins(today.filter(isCardio)) : 0))
  const easyMin = Math.min(75, Math.max(25, (left - hardN * 55) / Math.max(1, nCardio - hardN + (hasLong ? 0.7 : 0))))
  const form = Math.floor(Date.parse(i.day) / 864e5 / 7) % WEEK_FORMS
  // ein gewählter Ablauf gilt nur, solange Sportart und Art der Einheit dieselben bleiben
  const formFor = (d: string, kind: PlanKind, sp: PlanSport, def: number) => {
    const id = i.edits.filter((e) => e.day === d && e.a === 'form').at(-1)?.form, n = id ? +id.split('-')[2] : def
    return id === formId(kind, sp, n) ? n : def
  }
  let nStr = 0
  const days = slots.map((s, k): PlanDay => {
    const e = edit(s.d)
    const base = { date: s.d, shift: s.shift, win: s.win, known: s.known, edit: e && e.a !== 'move' ? e.a : moved(s.d) ? ('move' as const) : level(s.d)?.a ?? null, note: null as string | null, done: false, base: 'rest' as PlanKind, maxKm: null as number | null, capWhy: null as string | null, swap: false }
    const rest = (why: Why, note: string | null = null): PlanDay => ({ ...base, kind: 'rest', sport: null, title: why === 'event' ? ev.name : 'Ruhetag', minutes: 0, intensity: '', steps: '', parts: [], load: 0, why, note })
    const step = (l: number) => { ctl += (l - ctl) / 42; atl += (l - atl) / 7 }
    if (k === 0 && doneToday) {
      step(todayLoad)
      const top = today.reduce((a, b) => ((b.durationSec ?? 0) > (a.durationSec ?? 0) ? b : a))
      const lv = topEffort(today)?.level, top3 = lv === 'easy' ? null : lv
      const sp: PlanSport = SPORT_RE.run.test(top.type) ? 'run' : SPORT_RE.ride.test(top.type) ? 'ride' : 'strength'
      return { ...base, kind: top3 ? (top3 === 'hard' ? 'intervals' : 'tempo') : sp === 'strength' ? 'strength' : 'endurance', sport: sp, title: top.name || 'Training', minutes: Math.round(mins(today)), intensity: '', steps: '', parts: [], load: Math.round(todayLoad), why: 'done', done: true }
    }
    const p = pick.get(s.d)
    if (s.off || !p) { step(0); return s.off ? rest(s.off.why, s.off.note) : rest(s.shift?.kind === 'nacht' ? 'night' : 'filler') }
    let { kind, why } = p
    if (e?.a === 'alt') {
      step(loadOf('strength', 'strength', 20))
      return { ...base, kind: 'strength', sport: 'strength', title: 'Stabi oder Kraft', minutes: 20, intensity: 'kontrolliert', steps: '', parts: ['20 min Rumpf und Hüfte, zum Beispiel die Stabi-Routine im Reiter Training'], load: loadOf('strength', 'strength', 20), why: 'alt' }
    }
    if (kind === 'strength') {
      const m = Math.min(s.max, down5(med(l90.filter((a) => SPORT_RE.strength.test(a.type)).map((a) => (a.durationSec ?? 0) / 60)) || 30), 75)
      step(loadOf(kind, 'strength', m))
      const min = Math.max(15, m), sore = i.phase?.kind === 'injured' || !!i.pain
      // bei Schmerzen oder Verletzung keine Übungen vorgeben, die die Stelle treffen könnten
      const w = sore ? null : strength(min, formFor(s.d, kind, 'strength', form + nStr++))
      return { ...base, kind, sport: 'strength', title: w?.title ?? 'Krafttraining', minutes: min, intensity: 'mit Reserve', steps: '', parts: w?.parts ?? [`${min} min Kraft ohne die Stelle, die wehtut, im letzten Satz bleiben zwei Wiederholungen Reserve`], load: loadOf(kind, 'strength', m), why }
    }
    // Form in der Simulation zu tief: aus hart wird locker
    if (isHardKind(kind) && ctl0 != null && ctl - atl < -Math.max(15, ctl * 0.45)) { kind = 'easy'; why = 'easyform'; eased = true }
    if (why === 'easy') why = hardDays.has(addDaysIso(s.d, -1)) ? 'easyafter' : isHardKind(pick.get(addDaysIso(s.d, 1))?.kind ?? 'rest') ? 'easybefore' : 'easy'
    const limForm = { pause: null, injured: i.phase?.kind === 'injured', duty: dutyForm(i.shifts, s.d) }
    // geplante Läufe dürfen die Obergrenze nicht selbst hochschrauben: Es gilt höchstens, was die echten Läufe hergeben
    const real = k === 0 ? [] : dayLimits(i.acts, s.d, limForm)
    const lim = k === 0 ? i.limits : dayLimits(sim, s.d, limForm).map((l) => { const r = real.find((x) => x.sport === l.sport); return r && r.max < l.max ? r : l })
    // nach langer Laufpause nie zwei Lauftage hintereinander
    const runsOff = runBreak && sim.some((a) => SPORT_RE.run.test(a.type) && a.date === addDaysIso(s.d, -1))
    const room = (sp: 'run' | 'ride') => { const l = lim.find((x) => x.sport === sp); return !l || l.max === 0 || (sp === 'run' && runsOff) ? 0 : Math.max(0, l.maxMin - (k === 0 ? Math.round(mins(today)) : 0)) }
    // harte und lange Einheiten zuerst in der Hauptsportart, sonst nach Anteil
    const want: 'run' | 'ride' = share >= 1 ? 'run' : share <= 0 ? 'ride' : (mix.run + (share >= 0.5 ? 0.5 : 0)) / (mix.all + 0.5) < share ? 'run' : 'ride'
    const bikeFits = rideFirst && (isHardKind(kind) || kind === 'long') && room('ride') >= (kind === 'long' ? 45 : minFor(kind, 'ride', form))
    // eine gewählte Intensität hält auch die Sportart fest; ein späterer Sportwechsel dreht sie um
    const lv = level(s.d), own = lv?.sport === 'run' || lv?.sport === 'ride' ? lv.sport : null
    const main = own ?? (bikeFits ? 'ride' : want)
    let sp = e?.a === 'sport' && !(own && lv!.at > e.at) ? (main === 'run' ? 'ride' : 'run') : main
    if (moved(s.d)?.sport === 'run' || moved(s.d)?.sport === 'ride') sp = moved(s.d)!.sport as 'run' | 'ride'
    const other = sp === 'run' ? 'ride' : 'run'
    const barred = (x: 'run' | 'ride') => !known(x) || (x === 'run' ? noRun : noRide)
    if (barred(sp) || room(sp) < 15) { if (!barred(other) && room(other) >= 15) sp = other; else { step(0); const l = lim.find((x) => x.sport === sp); return rest('limit', l?.why ?? null) } }
    // reicht das Limit hier nicht für die harte Einheit, in der anderen Sportart aber schon, wechselt sie dorthin
    if (isHardKind(kind) && !e && !own && !moved(s.d) && room(sp) < minFor(kind, sp, form) && !barred(other) && room(other) >= minFor(kind, other, form)) sp = other
    const cap = Math.min(room(sp), isHardKind(kind) && s.win?.hardUntil != null ? s.win.hardUntil - s.win.from : s.max)
    let m = isHardKind(kind) ? Math.max(sp === 'ride' ? 65 : 45, easyMin) : kind === 'long' ? Math.max(easyMin * 1.5, 45) : easyMin
    if (e?.a === 'short') m *= 0.6
    const want0 = m
    m = Math.min(m, cap)
    if (isHardKind(kind) && m < minFor(kind, sp, form)) {
      if (cap >= minFor(kind, sp, form)) m = minFor(kind, sp, form)
      else { kind = 'easy'; why = e?.a === 'short' ? 'wish' : 'limit'; base.note = lim.find((x) => x.sport === sp)?.why ?? null }
    } else if (m < want0 - 5 && room(sp) <= s.max) base.note = lim.find((x) => x.sport === sp)?.why ?? null
    const minutes = Math.max(15, down5(m))
    base.base = kind
    if (lv) {
      if (levelOf(kind) !== 'easy') kind = 'easy'
      why = 'wish'
    }
    // zu kurz für den üblichen Aufbau: Dauer und Intensität stehen, den Ablauf legt man selbst fest
    const own0 = formFor(s.d, kind, sp, isHardKind(kind) ? form : 0)
    const w = workout(kind as 'easy', sp, minutes, own0) ?? workout(kind as 'easy', sp, minutes, isHardKind(kind) ? form : 0) ?? { title: `${kind === 'tempo' ? 'Zügige' : 'Harte'} Einheit`, intensity: kind === 'tempo' ? 'Zone 3' : 'Zone 4–5', steps: `- ${minutes}m ${kind === 'tempo' ? 'Z3' : 'Z4'}${sp === 'run' ? ' HR' : ''}`, parts: [], minutes }
    const alt = sp === 'run' ? 'ride' : 'run'
    base.swap = !barred(alt) && room(alt) >= 15
    const lr = lim.find((x) => x.sport === 'run')
    if (sp === 'run' && lr) base.capWhy = lr.why
    if (sp === 'run' && lr) base.maxKm = Math.round(Math.max(0, lr.max - (k === 0 ? lr.done : 0)) * 10) / 10
    const load = loadOf(kind, sp, w.minutes)
    step(load)
    mix.all++
    if (sp === 'run') mix.run++
    sim.push({ id: `plan-${s.d}`, date: s.d, start: `${s.d}T17:00:00`, type: sp === 'run' ? 'Run' : 'Ride', name: w.title, durationSec: w.minutes * 60, distanceM: w.minutes * 60 * speed(sp), load, hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: null, avgHr: null, maxHr: null, kcal: null })
    return { ...base, kind, sport: sp, title: w.title, minutes: w.minutes, intensity: w.intensity, steps: w.steps, parts: w.parts, load, why }
  })
  return { from: i.day, period, reason, days, minutes: days.reduce((s, d) => s + (d.sport !== 'strength' ? d.minutes : 0), 0), usual, hard: days.filter((d) => isHardKind(d.kind) && !d.done).length, goal, review: [...rev, ...now], eased, ctlEnd: ctl0 == null ? null : Math.round(ctl) }
}

/** freies Fenster mit Uhrzeit, harte Einheiten mit Abstand zum Schlaf */
export const windowOf = (d: PlanDay): [number, number] | null => (!d.win || d.kind === 'rest' || d.done ? null : [d.win.from, isHardKind(d.kind) && d.win.hardUntil != null ? d.win.hardUntil : d.win.to])
export const shiftName = (s: Shift) => KIND_LABEL[s.kind]
export { CALM_MIN }
