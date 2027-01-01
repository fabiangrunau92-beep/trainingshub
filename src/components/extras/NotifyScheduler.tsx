import { useEffect, useMemo } from 'react'
import { useDaily, useIntervals } from '../../api/queries'
import { useTonight } from '../../lib/useTonight'
import { planNotices } from '../../native/notifyPlan'
import { useClockNow } from '../../lib/clock'
import { CH, configureBackground, replaceAll, type Planned } from '../../native/notify'
import { isNative } from '../../native/native'
import { useExtras } from '../../store/extrasStore'
import { useNotify } from '../../store/notifyStore'
import { useSettings } from '../../store/settingsStore'
import { usualWake } from '../../utils/sleepPlan'
import { fetchDays, nextFetchMin } from '../../utils/shifts'
import { useShifts } from '../../store/shiftStore'
import { isoDay } from '../../api/intervals'
import { useCoachNow } from '../../coach/coachNow'
import { NOTICE_IDS } from '../../coach/notice'
import { useCoachStore } from '../../store/coachStore'
import { useAutoRest } from './hooks'

/** plant alle lokalen Hinweise neu, sobald sich Daten oder Einstellungen ändern (nur in der App) */
export function NotifyScheduler() {
  const n = useNotify()
  const now = useClockNow()
  const t = useTonight(now)
  const wake = useSettings((s) => s.wake)
  const key = useSettings((s) => s.apiKey)
  const athlete = useSettings((s) => s.athleteId)
  const sleepGoal = useSettings((s) => s.manual.sleepGoalH) ?? 8
  const { challenges, goals, phase } = useExtras()
  const { data } = useIntervals()
  const sh = useShifts()
  const { shifts } = sh
  const rows = useDaily(now, 45)
  const auto = useAutoRest(now)
  const coach = useCoachNow((s) => s.now)
  const told = useCoachStore((s) => s.told)
  const plan = useMemo<Planned[]>(
    () => planNotices({ now, n, t: t && { balanceH: t.bank.balanceH, paybackMin: t.b.paybackMin, targetH: t.targetH }, wake, sh, sleepGoal, data: data ?? null, rows, rest: !!auto?.rest, challenges, goals, phase, coach: coach && { p: coach.p, w: coach.w }, told }),
    [coach, told, n, t, wake, auto, challenges, goals, phase, data, rows, now, sleepGoal, sh],
  )

  useEffect(() => {
    if (!isNative()) return
    const id = setTimeout(() => {
      void replaceAll(plan).then(() => {
        const c = plan.find((x) => x.id >= 900 && x.id < 1000)
        const id = c && NOTICE_IDS[c.id - 900]
        if (c && id && useCoachStore.getState().told[id] !== isoDay(c.at)) useCoachStore.getState().tell(id, isoDay(c.at))
      }).catch(() => {})
      // Hintergrund: Morgen-Hinweis mit echten Werten, falls die App nicht geöffnet wird
      const morning = n.on && n.kinds.morning
      const fetchMin = nextFetchMin(shifts, new Date(), usualWake(wake), sleepGoal)
      const days = fetchDays(shifts, new Date(), usualWake(wake), sleepGoal)
      const latest = Math.max(fetchMin, ...Object.values(days))
      // wer vor 4:15 Uhr aufsteht, bekommt den Hinweis trotzdem zum Abruf
      const early = Math.min(5, ...[fetchMin, ...Object.values(days)].map((m) => Math.floor(m / 60)))
      // Abruf läuft immer (Daten für den nächsten Start), Hinweise nur wenn gewünscht
      void configureBackground(!!key, key, athlete, !morning ? [] : [
        { id: 'morning', nid: 150, path: 'wellness/today', need: ['sleepSecs'], fromHour: early, toHour: Math.min(23, Math.max(13, Math.floor(latest / 60) + 3)), once: 'day', channel: CH.morning, title: 'Guten Morgen', body: 'Schlaf {sleepSecs:hm} h · HRV {hrv} ms · Ruhepuls {restingHR} – tippe für deinen Morgen-Check.', url: 'fitnesshub://open/morning' },
      ], fetchMin, days)
    }, 1500)
    return () => clearTimeout(id)
  }, [plan, n.on, n.kinds.morning, key, athlete, wake, shifts, sleepGoal])
  return null
}
