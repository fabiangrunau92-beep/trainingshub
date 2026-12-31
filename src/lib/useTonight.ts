import { colors } from '../theme/tokens'
import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useDayMetrics, useIntervals } from '../api/queries'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { addDaysIso, SLEEP_BASE_H, sleepNeed } from '../utils/biometricsEngine'
import { sleepBank } from '../utils/sleepBank'
import { useShifts } from '../store/shiftStore'
import { HOME_MIN, nightEndingOn, type Shift } from '../utils/shifts'
import { nightAhead } from '../utils/nightAhead'

export const PINK = colors.recRed
export type { Shift }

/** Schlafbedarf heute Nacht + Plan für morgen früh */
export function useTonight(on?: Date) {
  const sel = useUi((s) => s.date)
  // fester Tag für Widgets und Mitteilungen, sonst der gewählte
  const date = on ?? sel
  const m = useDayMetrics(date)
  const { data } = useIntervals()
  const wake = useSettings((s) => s.wake)
  const goalH = useSettings((s) => s.manual.sleepGoalH)
  const day = isoDay(date)
  const sh = useShifts()
  return useMemo(() => {
    if (!data || !m) return null
    const tomorrow = addDaysIso(day, 1)
    // Schuld nur über das Schlafkonto (früher ins Bett), nicht zusätzlich im Bedarf
    const need = sleepNeed(m.trainStrain, 0)
    // eine Quelle für Schlafkonto-Tab, Lumo und Verbessern-Karte
    const bank = sleepBank(data.wellness, data.activities, day, 7, goalH ?? SLEEP_BASE_H)
    const wd = new Date(tomorrow + 'T12:00:00Z').getUTCDay()
    // Ziel aus den Einstellungen hat Vorrang, sonst berechneter Bedarf
    const targetH = goalH ?? need.totalH
    const debt = Math.max(0, -bank.balanceH)
    const { b, night, known, today, next } = nightAhead(day, wake, sh, targetH, debt)
    const afterNight = nightEndingOn(sh.shifts, day)
    const shift = { known, today, next, afterNight, night }
    // genaue Bettzeit als Zeitpunkt (Nachtdienst: Morgen nach dem Dienst)
    const bedAt = night && today ? today.end + HOME_MIN * 60000 : null
    return { need, bank, b, wd, targetH, goalSet: goalH != null, shift, bedAt }
  }, [data, m, wake, day, goalH, sh])
}

