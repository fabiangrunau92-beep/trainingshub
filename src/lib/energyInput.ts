import { useMemo } from 'react'
import { useIntervals, wakeMinToday } from '../api/queries'
import { useFeelLog } from '../store/feelStore'
import { useHealth, type SleepSession } from '../store/healthStore'
import { useSettings } from '../store/settingsStore'
import { useShifts } from '../store/shiftStore'
import { activityLoad, addDaysIso, footSteps, type Activity, type DayMetrics } from '../utils/biometricsEngine'
import { actSpan, fitHr, fitHrv, type HoursByDay, type HrModel, type HrvModel, type Span } from '../utils/dayHours'
import type { EnergyInput } from '../utils/energyDay'
import { clockMin, localDay, nightEndingOn } from '../utils/shifts'
import { useClockNow } from './clock'

/** Zeiten, in denen der Puls nicht zum Lernen taugt: Einheiten, Nickerchen, die Nacht am Abend */
export function busySpans(day: string, acts: Activity[], sleeps: Map<string, SleepSession>): Span[] {
  const next = sleeps.get(addDaysIso(day, 1))
  const night: Span = [next && next.startMin > 720 ? next.startMin : 23 * 60, 1440]
  return [...acts.filter((a) => a.date === day).map(actSpan), ...(sleeps.get(day)?.naps ?? []), night]
}

const DEF_WAKE = 7 * 60
interface Learned { model: HrModel | null; n: number; hrv: HrvModel | null }
let memo: { k: unknown[]; v: Learned } | null = null
/** eigener Zusammenhang von Bewegung und Puls, einmal je Datenstand gerechnet */
export function hrModelFor(day: string, hours: HoursByDay, acts: Activity[], sleeps: SleepSession[]): Learned {
  const k = [day, hours, acts, sleeps]
  if (memo?.k.every((x, i) => x === k[i])) return memo.v
  const by = new Map(sleeps.map((s) => [s.date, s]))
  const byDay = new Map<string, Activity[]>()
  for (const a of acts) if (hours[a.date]) byDay.set(a.date, [...(byDay.get(a.date) ?? []), a])
  const wake = (d: string) => by.get(d)?.endMin ?? DEF_WAKE
  const busy = (d: string) => busySpans(d, byDay.get(d) ?? [], by)
  const v = { ...fitHr(hours, wake, busy, day), hrv: fitHrv(hours, wake, busy, day) }
  memo = { k, v }
  return v
}

/** Aufstehzeit nur geschätzt: Wer schon trainiert, ist wach. Vor 4 Uhr gehört die Einheit noch zum Abend davor */
export const earlyWake = (wake: number, acts: Activity[]) => Math.min(wake, ...acts.map((a) => actSpan(a)[0]).filter((t) => t >= 240))

/** Zeitpunkt der Rechnung: Uhr der App oder der letzte Abgleich, je nachdem, was neuer ist */
export function useEnergyNow(): Date {
  const clock = useClockNow()
  const at = useHealth((s) => s.hoursAt)
  return useMemo(() => (at > clock.getTime() && localDay(at) === localDay(clock.getTime()) ? new Date(at) : clock), [clock, at])
}

/** alles, was in den Energie-Akku eines Tages einfließt; `end` null = Stand am Abend nach 16 Stunden */
export function useEnergyInput(day: string, m: DayMetrics | null, live: boolean, end: number | null): { input: EnergyInput; learned: number; hrv: HrvModel | null } | null {
  const { data } = useIntervals()
  const now = useEnergyNow()
  const shifts = useShifts((s) => s.shifts)
  const sleeps = useHealth((s) => s.sleeps)
  const lastSleep = useHealth((s) => s.lastSleep)
  const hours = useHealth((s) => s.hours)
  const wakeTimes = useSettings((s) => s.wake)
  const log = useFeelLog((s) => s.log)
  return useMemo(() => {
    if (!data || m?.recovery == null) return null
    const min = (ms: number) => clockMin(ms, day)
    const next = addDaysIso(day, 1)
    const slept = sleeps.find((s) => s.date === day)
    const known = slept && slept.endMin < 18 * 60 ? slept.endMin : lastSleep?.date === day && lastSleep.endMin < 18 * 60 ? lastSleep.endMin : null
    const wake = known ?? earlyWake(wakeMinToday(day, lastSleep, shifts, wakeTimes), nightEndingOn(shifts, day) ? [] : data.activities.filter((a) => a.date === day))
    const t = live ? min(now.getTime()) : null
    const { model, n, hrv } = hrModelFor(day, hours, data.activities, sleeps)
    const input: EnergyInput = {
      day,
      recovery: m.recovery,
      acts: data.activities
        // nach Mitternacht gehört dazu, was noch vor der Bettzeit liegt (Nachtdienst)
        .filter((a) => (a.date === day || (a.date === next && end != null && actSpan(a)[0] + 1440 < end)) && (activityLoad(a) ?? 0) > 0)
        .map((a) => {
          const [start, stop] = actSpan(a).map((x) => (a.date === day ? x : x + 1440))
          return { start, end: stop, load: activityLoad(a)!, foot: footSteps(a) > 0 }
        }),
      wake,
      end: Math.max(end ?? wake + 16 * 60, t ?? 0, wake + 60),
      sleepH: m.sleepSecs ? m.sleepSecs / 3600 : null,
      now: t,
      stepLoad: m.stepLoad,
      naps: slept?.naps?.filter(([a]) => a >= wake),
      hours,
      model,
      stressed: log.filter((x) => x.k === 'stressed').map((x) => min(x.t)).filter((t) => t >= 0 && t < 2880),
    }
    return { input, learned: n, hrv }
  }, [data, m, day, live, end, now, shifts, sleeps, lastSleep, hours, wakeTimes, log])
}
