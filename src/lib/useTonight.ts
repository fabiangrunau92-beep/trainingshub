import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { useDayMetrics, useIntervals } from '../api/queries'
import { useSettings } from '../store/settingsStore'
import { useUi } from '../store/uiStore'
import { addDaysIso, sleepDebtH, sleepNeed } from '../utils/biometricsEngine'
import { sleepBank } from '../utils/sleepBank'
import { bedtime } from '../utils/sleepPlan'

export const PINK = '#E86FA8'

/** Schlafbedarf heute Nacht + Plan für morgen früh */
export function useTonight() {
  const date = useUi((s) => s.date)
  const m = useDayMetrics(date)
  const { data } = useIntervals()
  const wake = useSettings((s) => s.wake)
  const day = isoDay(date)
  return useMemo(() => {
    if (!data || !m) return null
    const tomorrow = addDaysIso(day, 1)
    const need = sleepNeed(m.strain, sleepDebtH(data.wellness, tomorrow))
    const bank = sleepBank(data.wellness, data.activities, day)
    const wd = new Date(tomorrow + 'T12:00:00Z').getUTCDay()
    const b = bedtime(wake, wd, need.totalH, Math.max(0, -bank.balanceH))
    return { need, bank, b, wd }
  }, [data, m, wake, day])
}

