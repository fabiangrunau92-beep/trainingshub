/** Trainingskalender: was an einem Tag war oder geplant ist. Vergangenes kommt aus den Einheiten, Kommendes aus dem Wochenplan. */
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { STABI } from '../utils/ownSessions'
import { SPORT_RE } from '../utils/sport'
import { guessEffort, isSession, topEffort, type Effort } from './performance'
import type { Phase } from '../store/extrasStore'
import type { PlanSport } from './sessions'
import { levelOf, type Level, type PlanDay, type PlanEdit, type Planned } from './weekPlan'

/** open = so weit reicht der Plan noch nicht, none = vorbei und nichts aufgezeichnet */
export type DayState = 'done' | 'planned' | 'moved' | 'missed' | 'rest' | 'none' | 'open'
export interface CalDay {
  date: string
  state: DayState
  /** other = aufgezeichnet, aber weder Lauf, Rad noch Kraft */
  sport: PlanSport | 'other' | null
  minutes: number
  /** geplante oder, sobald erledigt, gemessene Intensität */
  level: Level | null
  effort: Effort | null
  /** alles, was an dem Tag aufgezeichnet wurde */
  acts: Activity[]
  plan: PlanDay | null
  /** Grund, warum kein Training anstand */
  off: 'sick' | 'vacation' | null
  /** was damals geplant war */
  was: Planned | null
}

export const mondayOf = (d: string) => addDaysIso(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7))
export const weekOf = (d: string) => Array.from({ length: 7 }, (_, k) => addDaysIso(mondayOf(d), k))
/** erster Tag des Monats, `n` Monate weiter */
export const monthStart = (d: string, n = 0) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 10)
export const monthOf = (d: string) => {
  const a = monthStart(d), n = new Date(Date.UTC(+a.slice(0, 4), +a.slice(5, 7), 0)).getUTCDate()
  return Array.from({ length: n }, (_, k) => addDaysIso(a, k))
}

const sportOf = (a: Activity) => (['run', 'ride', 'strength'] as const).find((s) => SPORT_RE[s].test(a.type)) ?? 'other'
/** Auch kurze Einheiten und andere Sportarten stehen im Kalender; Gehen erst ab 30 Minuten und nicht als Arbeitsweg, Stabi hat ein eigenes Zeichen */
const shown = (a: Activity) => a.type !== STABI && (a.durationSec ?? 0) >= (/walk|hik/i.test(a.type) ? 1800 : 300) && !(a.commute && sportOf(a) === 'other')
const mins = (l: Activity[]) => Math.round(l.reduce((s, a) => s + (a.durationSec ?? 0), 0) / 60)

export function calDays(dates: string[], i: { day: string; acts: Activity[]; plan: PlanDay[]; planned: Record<string, Planned>; edits: PlanEdit[]; phase?: Phase | null; sick?: { end: string; days: number } | null }): CalDay[] {
  const by = new Map<string, Activity[]>(), want = new Set(dates)
  for (const a of i.acts) if (want.has(a.date)) by.set(a.date, [...(by.get(a.date) ?? []), a])
  return dates.map((date): CalDay => {
    const acts = by.get(date) ?? [], plan = i.plan.find((p) => p.date === date) ?? null
    // steht heute noch eine Einheit an, erledigt sie nur ein richtiges Training
    const real = acts.filter(isSession), did = real.length || (date === i.day && plan && plan.kind !== 'rest' && !plan.done) ? real : acts.filter(shown)
    const was = date < i.day ? (i.planned[date] ?? null) : null
    // laufende oder zuletzt beendete Krankheit und laufender Urlaub gelten auch rückwirkend für die Tage seit dem Eintrag
    const k = i.phase?.kind, now = (k === 'sick' || k === 'vacation') && date >= i.phase!.since ? k : null
    const off: CalDay['off'] = plan?.why === 'sick' || plan?.why === 'vacation' ? plan.why : date <= i.day && now ? now : i.sick && date < i.sick.end && date >= addDaysIso(i.sick.end, -i.sick.days) ? 'sick' : null
    const base = { date, acts, off, plan, was, sport: null, minutes: 0, level: null, effort: null }
    const e0 = topEffort(did) ?? did.map((a) => guessEffort(a, i.acts)).find((e) => !!e) ?? null
    if (did.length) return { ...base, effort: e0, level: e0?.level ?? null, state: 'done', sport: sportOf(did.reduce((a, b) => ((b.durationSec ?? 0) > (a.durationSec ?? 0) ? b : a))), minutes: mins(did) }
    if (plan && plan.kind !== 'rest') return { ...base, state: 'planned', sport: plan.sport, minutes: plan.minutes, level: plan.sport === 'strength' ? null : levelOf(plan.kind) }
    const e = i.edits.filter((x) => x.day === date && (x.a === 'move' || x.a === 'skip')).at(-1)
    if (e?.a === 'move') return { ...base, state: 'moved', sport: e.sport ?? null }
    if (plan) return { ...base, state: 'rest' }
    if (date >= i.day) return { ...base, state: 'open' }
    if (off) return { ...base, state: 'rest' }
    if (was && was.kind !== 'rest' && e?.a !== 'skip') return { ...base, state: 'missed', sport: was.sport, minutes: was.minutes }
    return { ...base, state: was || e ? 'rest' : 'none' }
  })
}

export interface CalSum { done: number; planned: number; doneMin: number; planMin: number; runKm: number; rideKm: number; /** Anteil der Zeit, die schon geschafft ist */ pct: number | null }
export function calSum(days: CalDay[]): CalSum {
  const of = (s: DayState) => days.filter((d) => d.state === s), min = (l: CalDay[]) => l.reduce((n, d) => n + d.minutes, 0)
  const km = (s: 'run' | 'ride') => days.flatMap((d) => d.acts).filter((a) => SPORT_RE[s].test(a.type)).reduce((n, a) => n + (a.distanceM ?? 0), 0) / 1000
  const doneMin = min(of('done')), planMin = min(of('planned'))
  return { done: of('done').reduce((n, d) => n + (d.acts.filter(isSession).length || 1), 0), planned: of('planned').length, doneMin, planMin, runKm: km('run'), rideKm: km('ride'), pct: doneMin + planMin ? Math.round((doneMin / (doneMin + planMin)) * 100) : null }
}
