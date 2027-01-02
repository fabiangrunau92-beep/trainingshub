/**
 * Verbindet die Coach-Rechnung mit der App. `CoachSync` läuft einmal (in App), alle anderen lesen nur das Ergebnis.
 * So rechnet niemand doppelt, und Karte, Vorschlag, Widget, Gespräch und Hinweise sagen dasselbe.
 */
import { useEffect, useLayoutEffect, useMemo } from 'react'
import { dayOf } from '../api/dayCache'
import { isoDay } from '../api/intervals'
import { useDaily, useIntervals, useProfile, useReadiness, useSportZones } from '../api/queries'
import { useAutoRest, useDataStatus, useForecast, useLimits, useStop } from '../components/extras/hooks'
import { useHour, useToday } from '../lib/clock'
import { useTonight } from '../lib/useTonight'
import { useCoachStore } from '../store/coachStore'
import { useExtras } from '../store/extrasStore'
import { useFeelLog } from '../store/feelStore'
import { useHealth } from '../store/healthStore'
import { useSettings } from '../store/settingsStore'
import { useShifts } from '../store/shiftStore'
import { useUi } from '../store/uiStore'
import { ageOn } from '../utils/age'
import { addDaysIso } from '../utils/biometricsEngine'
import { bigQuestions } from '../utils/bigQuestions'
import { toClock, usualWake } from '../utils/sleepPlan'
import { wakeOn } from '../utils/shifts'
import { analyse, strainOf, withPlan } from './coachEngine'
import { useCoachNow, type CoachNow } from './coachNow'
import type { Action } from './dialog'
import { learn, merge, rules } from './learn'
import { isSession, withoutGaps } from './performance'
import { useVo2Store } from '../store/vo2Store'
import { targets } from './sessions'
import { planStab, STAB_WEEK } from './stability'
import { useStabi } from '../store/stabiStore'
import { mainFocus } from '../utils/stabi'
import { weatherNote } from './weatherNote'
import { weekPlan, type PlanDay, type PlanEdit } from './weekPlan'

/** ab dieser Stunde steht für heute nichts mehr an */
const LATE = 20

function useCompute(): CoachNow | null {
  const today = useToday()
  const hour = useHour()
  const day = isoDay(today)
  const { data } = useIntervals()
  const rows = useDaily(today, 365)
  const rd = useReadiness(today)
  const rest = useAutoRest(today)
  const limits = useLimits(today)
  const stop = useStop(today)
  const t = useTonight(today)
  const missing = useDataStatus(today)?.missing
  const { shifts, from, to, granted } = useShifts()
  const wake = useSettings((s) => s.wake)
  const goalH = useSettings((s) => s.manual.sleepGoalH)
  const goals = useExtras((s) => s.goals)
  const phase = useExtras((s) => s.phase)
  const sick = useExtras((s) => s.sick)
  const answers = useFeelLog((s) => s.answers)
  const tap = useFeelLog((s) => s.log.at(-1) ?? null)
  const gaps = useVo2Store((s) => s.g)
  const stabi = useStabi((s) => s.done)
  const stabPer = useStabi((s) => s.perWeek) ?? STAB_WEEK
  const edits = useCoachStore((s) => s.edits)
  const planned = useCoachStore((s) => s.planned)
  const insights = useCoachStore((s) => s.insights)
  const banned = useCoachStore((s) => s.banned)
  const run = useSportZones('Run'), ride = useSportZones('Ride')
  const hours = useForecast().data
  const { data: prof } = useProfile()
  const height = useSettings((s) => s.manual.heightCm) ?? prof?.heightCm ?? null
  const birth = useSettings((s) => s.manual.birthYear)
  // der gespeicherte Plan von heute ist ein Ergebnis und darf keine neue Rechnung auslösen
  const past = useMemo(() => Object.entries(planned).filter(([d]) => d < day && d >= addDaysIso(day, -3)), [planned, day])
  const pastKey = JSON.stringify(past)
  const live = useMemo(() => insights.filter((x) => !banned.includes(x.id)), [insights, banned])
  return useMemo(() => {
    if (!data || !rows.length || !t) return null
    const k = phase && phase.kind !== 'normal' ? phase : null
    const p0 = analyse({ day, now: Date.now(), rows, acts: data.activities, metrics: (d) => dayOf(data, d), readiness: rd, limits, stop, balance: t.bank.balanceH, sleepGoal: goalH ?? t.targetH, shifts, phase: k?.kind ?? null, goals, answers, tap, missing: missing ?? [], insights: live })
    const pain = p0.pain && p0.pain.max >= 2 ? (p0.pain.on === 'run' || p0.pain.on === 'ride' ? p0.pain.on : 'all') : null
    const st = strainOf(p0, answers, Date.now())
    const w = weekPlan({ day, acts: withoutGaps(data.activities, gaps), rows, readiness: p0.feelsOff && rd?.level !== 'rest' ? 'reduced' : p0.m ? (rd?.level ?? null) : null, rest, limits, stop, late: hour >= LATE, shifts, covered: (d) => !!granted && !!from && !!to && d >= from && d <= to, wakeMin: wakeOn(shifts, day, usualWake(wake), t.targetH), bedMin: t.b.bedMin, sleepH: t.targetH, goals, phase: k, pain, ...st, sick, edits, planned: Object.fromEntries(JSON.parse(pastKey)), ...rules(live, banned) })
    const eftp = rows.findLast((r) => r.eftp != null)?.eftp ?? null
    const main = mainFocus(data.activities, day)
    const stab = planStab({ day, days: w.days, done: stabi, per: stabPer, phase: k?.kind ?? null, ill: st.ill || !!st.feverTill, late: hour >= LATE, main: main === 'knee' ? 'knee' : 'hip' })
    return { p: withPlan(p0, w), w, stab, insights: live, data, rows, shifts, limits, bed: toClock(t.b.bedMin), me: { heightCm: height, age: ageOn(day, birth, prof), lthr: run?.lthr ?? null }, targets: (d) => targets(d.kind, d.sport, { acts: data.activities, day, run, ride, eftp }), weather: (d) => weatherNote(hours, d) }
  }, [data, rows, rd, rest, limits, stop, t, missing, shifts, from, to, granted, wake, goalH, goals, phase, sick, answers, tap, edits, pastKey, live, banned, run, ride, hours, day, hour, gaps, stabi, stabPer, height, birth, prof])
}

/** einmal in App eingebaut: rechnet, merkt den Plan des Tages und prüft einmal täglich die Erkenntnisse */
export function CoachSync() {
  const now = useCompute()
  useLayoutEffect(() => useCoachNow.setState({ now }), [now])
  const { data } = useIntervals()
  const today = useToday()
  const day = isoDay(today)
  const rows = useDaily(today, 365)
  const shifts = useShifts((s) => s.shifts)
  const answers = useFeelLog((s) => s.answers)
  const notes = useCoachStore((s) => s.notes)

  // Plan von heute festhalten, solange noch nicht trainiert wurde und der Tag nicht vorbei ist
  const d = now?.w.days[0]
  const trained = !!data?.activities.some((a) => a.date === day && isSession(a))
  useEffect(() => {
    if (!d || d.date !== day || trained || d.why === 'rest') return
    const s = useCoachStore.getState(), o = s.planned[day]
    if (o && o.kind === d.kind && o.sport === d.sport && o.minutes === d.minutes) return
    s.plan(day, { kind: d.kind, sport: d.sport, minutes: d.minutes, title: d.title, load: d.load })
  }, [d, day, trained])

  // Lernen ist die teuerste Rechnung: in Ruhe nach dem Start, nur bei neuen Daten
  useEffect(() => {
    if (!data || !rows.length) return
    const id = setTimeout(() => {
      const s = useCoachStore.getState()
      const big = bigQuestions({ today: day, acts: data.activities, rows, shifts, sleeps: useHealth.getState().sleeps, answers, moods: [] })
      const next = merge(s.insights, learn({ day, acts: data.activities, rows, notes, big }), day)
      if (JSON.stringify(next) !== JSON.stringify(s.insights)) s.setInsights(next)
    }, 4000)
    return () => clearTimeout(id)
  }, [data, rows, shifts, answers, notes, day])
  return null
}

/** Eine Änderung ausführen, egal ob sie vom Knopf oder aus dem Gespräch kommt */
export function runAction(a: Action) {
  const s = useCoachStore.getState()
  if (a.do === 'edit') {
    const d = useCoachNow.getState().now?.w.days.find((x) => x.date === a.day)
    s.edit(editOf(a.day, a.a, d, a.to))
  } else if (a.do === 'edits') {
    const days = useCoachNow.getState().now?.w.days
    for (const x of a.list) s.edit(editOf(x.day, x.a, days?.find((y) => y.date === x.day), x.to))
  } else if (a.do === 'phase') useExtras.getState().setPhase(a.kind === 'normal' ? null : { kind: a.kind, since: isoDay(new Date()) })
  else if (a.to === 'feel') useUi.getState().openFeel()
  else useUi.getState().openCoach(a.to)
}
/** Übernehmen und Verschieben halten fest, was für eine Einheit gemeint war */
export const editOf = (day: string, a: PlanEdit['a'], d?: PlanDay, to?: string): PlanEdit => ({ day, a, at: Date.now(), ...(to ? { to } : {}), ...((a === 'accept' || a === 'move' || a === 'easy') && d ? { kind: a === 'accept' || a === 'move' ? d.kind : d.base, ...(d.sport ? { sport: d.sport } : {}) } : {}) })
