/** Lernende Erholung: einmal am Tag im Leerlauf nachrechnen, ob die Gewichtung zu deinen Leistungen passt */
import { useEffect } from 'react'
import { isoDay } from '../api/intervals'
import { dayOf } from '../api/dayCache'
import { useIntervals } from '../api/queries'
import { useCalib } from '../store/calibStore'
import { addDaysIso, type DayMetrics } from '../utils/biometricsEngine'
import { useHealth } from '../store/healthStore'
import { useShifts } from '../store/shiftStore'
import { calibrate, pairs } from '../utils/calibrate'
import { sleepBefore } from '../utils/sleepOrder'

const DAYS = 365
const EVERY = 20 * 3600000

export function useCalibration() {
  const { data } = useIntervals()
  useEffect(() => {
    if (!data || Date.now() - useCalib.getState().at < EVERY) return
    let dead = false
    const t = setTimeout(() => {
      if (dead) return
      const end = isoDay(new Date())
      const days: DayMetrics[] = []
      for (let i = DAYS; i >= 1; i--) days.push(dayOf(data, addDaysIso(end, -i)))
      const from = addDaysIso(end, -DAYS - 60)
      const c = calibrate(pairs(days, data.activities.filter((a) => a.date >= from), sleepBefore(useHealth.getState().sleeps, useShifts.getState().shifts)))
      useCalib.getState().save(c, Date.now())
    }, 6000)
    return () => {
      dead = true
      clearTimeout(t)
    }
  }, [data])
}
