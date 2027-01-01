import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useDayMetrics } from '../api/queries'
import { useHealth } from '../store/healthStore'
import { useSettings } from '../store/settingsStore'
import { useShifts } from '../store/shiftStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { energyRun, tiredSpan, type EnergyHour, type EnergyParts, type EnergyPoint } from '../utils/energyDay'
import { HOME_MIN, KIND_LABEL, localDay, shiftOn, wakeOn } from '../utils/shifts'
import { usualWake } from '../utils/sleepPlan'
import { useEnergyInput, useEnergyNow } from './energyInput'
import { stressDay, type StressHour } from '../utils/stressDay'
import { useTonight } from './useTonight'

export interface EnergyDay {
  points: EnergyPoint[]
  /** Minuten seit 0 Uhr; null = vergangener Tag */
  now: number | null
  value: number
  parts: EnergyParts
  hours: EnergyHour[]
  /** Stress je Stunde, selbst errechnet */
  stress: StressHour[]
  shift: { from: number; to: number; label: string } | null
  acts: { from: number; to: number }[]
  tired: [number, number] | null
  /** was an Stundenwerten da ist */
  data: { steps: boolean; hr: boolean; learned: number; ready: boolean; hrv: boolean }
}

/** Energie-Akku über den gewählten Tag, bei einem Nachtdienst bis zur Bettzeit am nächsten Morgen */
export function useEnergyDay(date: Date): EnergyDay | null {
  const clock = useEnergyNow()
  const shifts = useShifts((s) => s.shifts)
  const wakeTimes = useSettings((s) => s.wake)
  const hours = useHealth((s) => s.hours)
  const today = localDay(clock.getTime())
  const sel = isoDay(date)
  // nach Mitternacht läuft der Tag des Nachtdienstes weiter
  const eve = sel === today ? shifts.find((s) => s.kind === 'nacht' && s.day === addDaysIso(today, -1) && clock.getTime() < s.end + HOME_MIN * 60000) : undefined
  const day = eve ? eve.day : sel
  const base = useMemo(() => (day === sel ? date : new Date(day + 'T12:00:00')), [day, sel, date])
  const m = useDayMetrics(base)
  const tonight = useTonight(base)
  const live = sel === today
  const s = shiftOn(shifts, day)
  const zero = new Date(day + 'T00:00:00').getTime()
  const min = (ms: number) => Math.round((ms - zero) / 60000)
  let end = s?.kind === 'nacht' ? min(s.end) + HOME_MIN : null
  if (end == null && live && tonight) end = tonight.b.bedMin < wakeOn(shifts, day, usualWake(wakeTimes), 8) ? tonight.b.bedMin + 1440 : tonight.b.bedMin
  const q = useEnergyInput(day, m, live, end)
  const from = s ? min(s.start) : 0
  const to = s ? min(s.end) : 0
  return useMemo(() => {
    if (!q || day > today) return null
    const i = q.input
    if (i.now != null && i.now < i.wake) return null
    const r = energyRun(i)
    const h = hours[day]
    return {
      ...r,
      stress: stressDay(r.hours, hours, day, q.hrv),
      now: i.now,
      shift: s && to > i.wake ? { from: Math.max(i.wake, from), to: Math.min(i.end, to), label: KIND_LABEL[s.kind] } : null,
      acts: i.acts.filter((a) => a.end > i.wake && a.start < i.end).map((a) => ({ from: Math.max(i.wake, a.start), to: Math.min(i.end, a.end) })),
      tired: tiredSpan(r.points),
      data: { steps: !!h?.steps.some((x) => x != null), hr: !!h?.hr.some((x) => x != null), learned: q.learned, ready: !!i.model, hrv: !!q.hrv },
    }
  }, [q, day, today, hours, s, from, to])
}
