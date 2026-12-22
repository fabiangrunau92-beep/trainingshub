import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useDayMetrics, useIntervals } from '../api/queries'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { addDaysIso, SLEEP_BASE_H, sleepDebtH, sleepNeed } from '../utils/biometricsEngine'
import { sleepBank } from '../utils/sleepBank'
import { bedtime } from '../utils/sleepPlan'

export const PINK = '#E86FA8'

/** Schlafbedarf heute Nacht + Plan für morgen früh */
export function useTonight() {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  const { data } = useIntervals()
  const wake = useSettings((s) => s.wake)
  const goalH = useSettings((s) => s.manual.sleepGoalH)
  const day = isoDay(date)
  return useMemo(() => {
    if (!data || !m) return null
    const tomorrow = addDaysIso(day, 1)
    const need = sleepNeed(m.strain, sleepDebtH(data.wellness, tomorrow))
    // eine Quelle für Schlafkonto-Tab, Lumo und Verbessern-Karte
    const bank = sleepBank(data.wellness, data.activities, day, 7, goalH ?? SLEEP_BASE_H)
    const wd = new Date(tomorrow + 'T12:00:00Z').getUTCDay()
    // Ziel aus den Einstellungen hat Vorrang, sonst berechneter Bedarf
    const targetH = goalH ?? need.totalH
    const b = bedtime(wake, wd, targetH, Math.max(0, -bank.balanceH))
    return { need, bank, b, wd, targetH, goalSet: goalH != null }
  }, [data, m, wake, day, goalH])
}

