import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useDayMetrics, useIntervals, wakeMinToday } from '../api/queries'
import { useHealth } from '../store/healthStore'
import { useSettings } from '../store/settingsStore'
import { useShifts } from '../store/shiftStore'
import { activityLoad, addDaysIso } from '../utils/biometricsEngine'
import { energyAt, energyCourse, tiredSpan, type EnergyPoint } from '../utils/energyDay'
import { HOME_MIN, KIND_LABEL, localDay, shiftOn } from '../utils/shifts'
import { useClockNow } from './clock'
import { useTonight } from './useTonight'

export interface EnergyDay {
  points: EnergyPoint[]
  /** Minuten seit 0 Uhr; null = vergangener Tag */
  now: number | null
  value: number
  shift: { from: number; to: number; label: string } | null
  acts: { from: number; to: number }[]
  tired: [number, number] | null
}

/** Energie-Akku über den gewählten Tag, bei einem Nachtdienst bis zur Bettzeit am nächsten Morgen */
export function useEnergyDay(date: Date): EnergyDay | null {
  const { data } = useIntervals()
  const clock = useClockNow()
  const shifts = useShifts((s) => s.shifts)
  const sleeps = useHealth((s) => s.sleeps)
  const lastSleep = useHealth((s) => s.lastSleep)
  const wakeTimes = useSettings((s) => s.wake)
  const today = localDay(clock.getTime())
  const sel = isoDay(date)
  // nach Mitternacht läuft der Tag des Nachtdienstes weiter
  const eve = sel === today ? shifts.find((s) => s.kind === 'nacht' && s.day === addDaysIso(today, -1) && clock.getTime() < s.end + HOME_MIN * 60000) : undefined
  const day = eve ? eve.day : sel
  const base = useMemo(() => (day === sel ? date : new Date(day + 'T12:00:00')), [day, sel, date])
  const m = useDayMetrics(base)
  const tonight = useTonight(base)
  return useMemo(() => {
    if (!data || !m || m.recovery == null || day > today) return null
    const zero = new Date(day + 'T00:00:00').getTime()
    const min = (ms: number) => Math.round((ms - zero) / 60000)
    const slept = sleeps.find((s) => s.date === day)
    // heute derselbe Weg wie beim Energie-Akku, damit beide Zahlen übereinstimmen
    const wake = day !== today && slept && slept.endMin < 18 * 60 ? slept.endMin : wakeMinToday(day, lastSleep, shifts, wakeTimes)
    const live = sel === today
    const now = live ? min(clock.getTime()) : null
    if (now != null && now < wake) return null
    const s = shiftOn(shifts, day)
    const night = s?.kind === 'nacht' ? min(s.end) + HOME_MIN : null
    let bed = night ?? wake + 16 * 60
    if (live && night == null && tonight) bed = tonight.b.bedMin < wake ? tonight.b.bedMin + 1440 : tonight.b.bedMin
    const acts = data.activities
      .filter((a) => a.date === day && (activityLoad(a) ?? 0) > 0)
      .map((a) => {
        const start = Number(a.start.slice(11, 13)) * 60 + Number(a.start.slice(14, 16))
        return { start, end: start + (a.elapsedSec ?? a.durationSec ?? 0) / 60, load: activityLoad(a)! }
      })
    const i = { recovery: m.recovery, strain: m.trainStrain, acts, wake, end: Math.max(bed, now ?? 0, wake + 60), sleepH: m.sleepSecs ? m.sleepSecs / 3600 : null, naps: slept?.naps }
    const points = energyCourse(i)
    return {
      points,
      now,
      value: energyAt(i, now ?? i.end),
      shift: s && min(s.end) > wake ? { from: Math.max(wake, min(s.start)), to: Math.min(i.end, min(s.end)), label: KIND_LABEL[s.kind] } : null,
      acts: acts.filter((a) => a.end > wake && a.start < i.end).map((a) => ({ from: Math.max(wake, a.start), to: Math.min(i.end, a.end) })),
      tired: tiredSpan(points),
    }
  }, [data, m, day, sel, today, clock, shifts, sleeps, lastSleep, wakeTimes, tonight])
}
