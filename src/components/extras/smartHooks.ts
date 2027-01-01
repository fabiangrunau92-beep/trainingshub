import { useMemo } from 'react'
import { isoDay } from '../../api/intervals'
import { useDaily, useIntervals } from '../../api/queries'
import { useSettings } from '../../store/settingsStore'
import { useUi } from '../../store/uiStore'
import { addDaysIso, type Activity } from '../../utils/biometricsEngine'
import { closedDays, ewmaAcwr, type Acwr } from '../../utils/science'

/** EWMA-ACWR (60 Tage Lastverlauf); `on` = fester Tag für Widgets und Morgen-Check, sonst der gewählte */
export function useAcwr(on?: Date): Acwr | null {
  const sel = useUi((s) => s.date)
  const rows = useDaily(on ?? sel, 60)
  return useMemo(() => ewmaAcwr(closedDays(rows, isoDay(new Date()))), [rows])
}

const COMMUTE_RX = /arbeit|pendel|commute|work|büro|buero|dienst/i
const FOOT = /Walk|Run|Hike/

/** Pendeln zu Fuß: Intervals-Flag, Name oder Distanz ≈ eigener Arbeitsweg (Werktag) */
export function isCommute(a: Activity, km?: number): boolean {
  // Laufband ist kein Arbeitsweg
  if (!FOOT.test(a.type) || a.indoor || /^Virtual/.test(a.type)) return false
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
    // Woche und Serie laufen über den Jahreswechsel, nur die Jahreswerte nicht
    const from = addDaysIso(end, -130)
    const all = data.activities.filter((a) => a.date <= end && (a.date.startsWith(y) || a.date >= from) && isCommute(a, km))
    const list = all.filter((a) => a.date.startsWith(y))
    const wk = addDaysIso(end, -6)
    const sum = (l: Activity[]) => ({ n: l.length, km: l.reduce((s, a) => s + (a.distanceM ?? 0) / 1000, 0), min: l.reduce((s, a) => s + (a.durationSec ?? 0) / 60, 0) })
    const months = Array(12).fill(0)
    for (const a of list) months[+a.date.slice(5, 7) - 1] += (a.distanceM ?? 0) / 1000
    const yr = sum(list)
    // Serie: Werktage in Folge mit Fußweg (Wochenenden zählen nicht)
    const days = new Set(all.map((a) => a.date))
    let streak = 0
    for (let d = end, i = 0; i < 120; i++, d = addDaysIso(d, -1)) {
      const wd = new Date(d + 'T12:00:00Z').getUTCDay()
      if (wd === 0 || wd === 6) continue
      if (days.has(d)) streak++
      else if (d !== end) break
    }
    return {
      week: sum(all.filter((a) => a.date >= wk)),
      year: { ...yr, kcal: list.reduce((s, a) => s + (a.kcal ?? 0), 0) },
      months,
      // E-Scooter-Sharing ≈ 0,1 kg CO₂e/km über den Lebenszyklus (ITF/OECD 2020, grob)
      co2Kg: Math.round(yr.km * 0.042 * 10) / 10,
      streak,
    }
  }, [data, km, end])
}
