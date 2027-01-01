import { planStab } from './stability'
import type { Tap } from '../utils/feelModel'
/** Erfundene Daten für die Tests des Coaches (keine echten Werte) */
import { dayOf } from '../api/dayCache'
import type { IntervalsData } from '../api/intervals'
import type { DailyRow } from '../api/queries'
import type { Goal, PhaseKind } from '../store/extrasStore'
import type { ChatMsg, SessionNote } from '../store/coachStore'
import { activityLoad, addDaysIso, type Activity, type WellnessDay } from '../utils/biometricsEngine'
import { bigQuestions } from '../utils/bigQuestions'
import { eraOf, eraStarts } from '../utils/eras'
import type { Answer } from '../utils/feelAsk'
import { dayLimits } from '../utils/limits'
import { readiness } from '../utils/readiness'
import { autoRest, closedDays, ewmaAcwr } from '../utils/science'
import { dutyForm } from '../utils/duty'
import { nightEndingOn, type Shift, type ShiftKind } from '../utils/shifts'
import { sleepBank } from '../utils/sleepBank'
import { analyse, strainOf, withPlan } from './coachEngine'
import type { DialogInput } from './dialog'
import { learn, merge, rules } from './learn'
import { targets } from './sessions'
import { weekPlan, type PlanEdit, type Planned } from './weekPlan'

/** ein Freitag */
export const DAY = '2030-03-15'
export const back = (n: number) => addDaysIso(DAY, -n)
const back0 = (d: string) => Math.round((Date.parse(DAY) - Date.parse(d)) / 864e5)

export const act = (date: string, type: 'Run' | 'Ride' | 'WeightTraining', min: number, o: Partial<Activity> & { hard?: boolean; w?: number; v?: number } = {}): Activity => {
  const { hard, w = 170, v = 2.7, ...rest } = o
  const s = min * 60, run = type === 'Run', hr = hard ? 158 : 138
  const z = hard ? [0.2, 0.3, 0.1, 0.1, 0.2, 0.1, 0] : [0.45, 0.5, 0.05, 0, 0, 0, 0]
  return {
    id: `${type}-${date}-${min}`, date, start: `${date}T17:00:00`, type, name: run ? 'Lauf' : type === 'Ride' ? 'Fahrt' : 'Kraft', durationSec: s,
    distanceM: type === 'WeightTraining' ? null : s * (run ? v : 7.5), load: Math.round(min * (hard ? 1.25 : type === 'WeightTraining' ? 0.4 : 0.8)),
    hrZoneSecs: type === 'WeightTraining' ? null : z.map((x) => x * s), hrZones: [130, 145, 155, 165, 172, 178, 190], powerZoneSecs: type === 'Ride' ? z.map((x) => x * s) : null, powerZones: null, ftp: 230,
    avgHr: type === 'WeightTraining' ? 100 : hr, maxHr: hr + 20, kcal: null, avgWatts: type === 'Ride' ? w : null, np: type === 'Ride' ? w : null, ef: type === 'Ride' ? w / hr : run ? (v * 60) / hr : null, avgSpeed: run ? v : 7.5, elevationM: 20, ...rest,
  }
}
export const shift = (day: string, kind: ShiftKind): Shift => {
  const [a, b] = { frueh: [6, 14], tag: [9, 17], spaet: [14, 22], nacht: [21, 31] }[kind]
  const t = new Date(`${day}T00:00:00`).getTime()
  return { day, kind, title: kind, start: t + a * 36e5, end: t + b * 36e5 }
}

export interface World {
  n: number
  hour: number
  /** Einheiten `k` Tage zurück */
  train: (k: number) => Activity[]
  hrv: (k: number) => number | null
  rhr: (k: number) => number | null
  sleep: (k: number) => number | null
  steps: (k: number) => number | null
  weight: (k: number) => number | null
  shifts: Shift[]
  covered: boolean
  phase: PhaseKind | null
  goals: Goal[]
  answers: Answer[]
  edits: PlanEdit[]
  planned: Record<string, Planned>
  notes: Record<string, SessionNote>
  banned: string[]
  tap?: Tap | null
  chat: ChatMsg[]
  /** Fitnesspunkte zu Beginn */
  ctl0: number
  sick?: { end: string; days: number } | null
}
/** Mo Kraft, Di Rad locker, Do hart, Sa lang: vier Tage die Woche */
export const regular = (k: number): Activity[] => {
  if (k <= 0) return []
  const d = back(k), wd = new Date(d + 'T12:00:00Z').getUTCDay()
  return wd === 2 ? [act(d, 'Ride', 60)] : wd === 4 ? [act(d, 'Ride', 65, { hard: true })] : wd === 6 ? [act(d, 'Ride', 90)] : wd === 0 ? [act(d, 'Run', 35)] : wd === 1 ? [act(d, 'WeightTraining', 30)] : []
}
const wave = (k: number, a: number) => a * Math.sin(k * 1.7)

export function world(o: Partial<World> = {}) {
  const w: World = { n: 200, hour: 9, train: regular, hrv: (k) => 50 + wave(k, 4), rhr: (k) => 52 + wave(k + 1, 1.5), sleep: (k) => 7.9 + wave(k + 2, 0.5), steps: (k) => (k === 0 ? 3120 : 9500 + Math.round(wave(k, 1200))), weight: (k) => (k % 3 ? null : 80 + wave(k, 0.3)), shifts: [], covered: true, phase: null, goals: [], answers: [], edits: [], planned: {}, notes: {}, banned: [], chat: [], ctl0: 35, ...o }
  const acts: Activity[] = [], days: WellnessDay[] = []
  let ctl = w.ctl0, atl = w.ctl0
  for (let k = w.n; k >= 0; k--) {
    const date = back(k), l = w.train(k), load = l.reduce((s, a) => s + (activityLoad(a) ?? 0), 0)
    acts.push(...l)
    ctl += (load - ctl) / 42
    atl += (load - atl) / 7
    const s = w.sleep(k)
    days.push({ date, hrv: w.hrv(k), restingHR: w.rhr(k), sleepSecs: s == null ? null : s * 3600, ctl, atl, eftp: 225 } as WellnessDay)
  }
  const data = { wellness: days, activities: acts, fetchedAt: 0 } as unknown as IntervalsData
  const now = new Date(`${DAY}T${String(w.hour).padStart(2, '0')}:00:00`).getTime()
  const eras = eraStarts(days)
  const rows = days.slice(-365).map((d): DailyRow => {
    const m = dayOf(data, d.date), load = acts.filter((a) => a.date === d.date).reduce((s, a) => s + (activityLoad(a) ?? 0), 0)
    return { date: d.date, era: eraOf(eras, d.date), recovery: m.recovery, hrv: m.hrv, rhr: m.restingHR, sleepH: m.sleepSecs != null ? m.sleepSecs / 3600 : null, sleepPct: m.sleepPct, sleepScore: null, strain: m.strain, load, steps: w.steps(back0(d.date)), weight: w.weight(back0(d.date)), ctl: d.ctl!, atl: d.atl!, tsb: Math.round(d.ctl!) - Math.round(d.atl!) }
  })
  const m = dayOf(data, DAY), last = rows.at(-1)!
  const rd = readiness({ recovery: m.recovery, recoveryQuality: m.quality.recovery.level, hrvStatus: m.hrvTrend?.status ?? null, ctl: last.ctl, atl: last.atl })
  const zone = ewmaAcwr(closedDays(rows.slice(-60), DAY))?.zone ?? null
  const rest = autoRest({ daily: rows.slice(-60).map((r) => r.load), zone, tsb: last.tsb, readiness: rd?.score ?? null, level: rd?.level ?? null, afterNight: nightEndingOn(w.shifts, DAY) != null })
  const limits = dayLimits(acts, DAY, { pause: w.phase === 'sick' ? 'Du bist krank, deshalb heute kein Sport.' : rest.rest ? rest.why : null, injured: w.phase === 'injured', reduced: rd?.level === 'reduced', zone, duty: dutyForm(w.shifts, DAY) })
  const stop = limits.length && limits.every((l) => ['pause', 'done', 'over'].includes(l.state)) ? limits[0].why : null
  const big = bigQuestions({ today: DAY, acts, rows, shifts: w.shifts, answers: w.answers, moods: [] })
  const insights = merge([], learn({ day: DAY, acts, rows, notes: w.notes, big }), DAY)
  const p0 = analyse({ day: DAY, now, rows, acts, metrics: (d) => dayOf(data, d), readiness: rd, limits, stop, balance: days.length > 7 ? sleepBank(days, acts, DAY, 7, 8).balanceH : null, sleepGoal: 8, shifts: w.shifts, phase: w.phase, goals: w.goals, answers: w.answers, tap: w.tap, missing: [!last.hrv && 'HRV', !last.rhr && 'Ruhepuls', !last.sleepH && 'Schlaf'].filter(Boolean) as string[], insights })
  const plan = weekPlan({ day: DAY, acts, rows, readiness: p0.feelsOff && rd?.level !== 'rest' ? 'reduced' : rd?.level ?? null, rest, limits, stop, late: w.hour >= 20, shifts: w.shifts, covered: () => w.covered, wakeMin: 420, bedMin: 1380, sleepH: 8, goals: w.goals, phase: w.phase ? { kind: w.phase, since: DAY } : null, pain: p0.pain && p0.pain.max >= 2 ? (p0.pain.on === 'run' || p0.pain.on === 'ride' ? p0.pain.on : 'all') : null, ...strainOf(p0, w.answers, now), sick: w.sick, edits: w.edits, planned: w.planned, ...rules(insights, w.banned) })
  const p = withPlan(p0, plan)
  const stab = planStab({ day: DAY, days: plan.days, done: [], per: 3, phase: w.phase ?? null, main: 'hip' })
  const dialog: DialogInput = { p, w: plan, stab, insights, planned: w.planned, chat: w.chat, edits: w.edits, data, rows, shifts: w.shifts, limits, targets: (d) => targets(d.kind, d.sport, { acts, day: DAY, run: null, ride: null, eftp: 225 }) }
  return { p, plan, data, rows, acts, insights, dialog, limits, ids: p.findings.map((f) => f.id) }
}
