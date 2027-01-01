import { useMemo } from 'react'
import { isoDay } from '../../api/intervals'
import { useDaily, useIntervals } from '../../api/queries'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { addDaysIso, type Activity } from '../../utils/biometricsEngine'
import { closedDays, ewmaAcwr, type Acwr } from '../../utils/science'

/** EWMA-ACWR für den gewählten Tag (60 Tage Lastverlauf) */
export function useAcwr(): Acwr | null {
  const rows = useDaily(useUi((s) => s.date), 60)
  return useMemo(() => ewmaAcwr(closedDays(rows, isoDay(new Date()))), [rows])
}

const COMMUTE_RX = /arbeit|pendel|commute|work|büro|buero|dienst/i
const FOOT = /Walk|Run|Hike/

/** Pendeln zu Fuß: Intervals-Flag, Name oder Distanz ≈ eigener Arbeitsweg (Werktag) */
export function isCommute(a: Activity, km?: number): boolean {
  if (!FOOT.test(a.type)) return false
  if (a.commute || COMMUTE_RX.test(a.name)) return true
  if (!km || !a.distanceM) return false
  const wd = new Date(a.date + 'T12:00:00Z').getUTCDay()
  const d = a.distanceM / 1000
  return wd >= 1 && wd <= 5 && Math.abs(d - km) <= Math.max(0.4, km * 0.3)
}

export interface CommuteStats {
  week: { n: number; km: number; min: number }
  year: { n: number; km: number; min: number; kcal: number }
  months: number[]
  co2Kg: number
  streak: number
}

export function useCommute(): CommuteStats | null {
  const { data } = useIntervals()
  const km = useSettings((s) => s.manual.commuteKm)
  const date = useUi((s) => s.date)
  const end = isoDay(date)
  return useMemo(() => {
    if (!data) return null
    const y = end.slice(0, 4)
    const list = data.activities.filter((a) => a.date <= end && a.date.startsWith(y) && isCommute(a, km))
    const wk = addDaysIso(end, -6)
    const sum = (l: Activity[]) => ({ n: l.length, km: l.reduce((s, a) => s + (a.distanceM ?? 0) / 1000, 0), min: l.reduce((s, a) => s + (a.durationSec ?? 0) / 60, 0) })
    const months = Array(12).fill(0)
    for (const a of list) months[+a.date.slice(5, 7) - 1] += (a.distanceM ?? 0) / 1000
    const yr = sum(list)
    // Serie: Werktage in Folge mit Fußweg (Wochenenden zählen nicht)
    const days = new Set(list.map((a) => a.date))
    let streak = 0
    for (let d = end, i = 0; i < 120; i++, d = addDaysIso(d, -1)) {
      const wd = new Date(d + 'T12:00:00Z').getUTCDay()
      if (wd === 0 || wd === 6) continue
      if (days.has(d)) streak++
      else if (d !== end) break
    }
    return {
      week: sum(list.filter((a) => a.date >= wk)),
      year: { ...yr, kcal: list.reduce((s, a) => s + (a.kcal ?? 0), 0) },
      months,
      // E-Scooter-Sharing ≈ 0,1 kg CO₂e/km über den Lebenszyklus (ITF/OECD 2020, grob)
      co2Kg: Math.round(yr.km * 0.042 * 10) / 10,
      streak,
    }
  }, [data, km, end])
}
