/** VO2max: neue Einheiten einmal sekundengenau laden und Puls-Aussetzer herausrechnen, im Leerlauf und nacheinander */
import { useEffect } from 'react'
import { fetchStreams, isoDay } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { useSettings } from '../store/settingsStore'
import { useVo2Store } from '../store/vo2Store'
import { addDaysIso } from '../utils/biometricsEngine'
import { checkStream } from '../utils/streamAnalysis'
import { usable, type Checked } from '../utils/vo2train'

/** ältere Einheiten zählen mit den Durchschnittswerten aus Intervals */
const DAYS = 60
const MAX = 25

export function useVo2Sync() {
  const { data } = useIntervals()
  const key = useSettings((s) => s.apiKey)
  useEffect(() => {
    if (!data || !key) return
    const c = new AbortController()
    const t = setTimeout(async () => {
      const from = addDaysIso(isoDay(new Date()), -DAYS)
      const have = useVo2Store.getState().m
      const todo = data.activities.filter((a) => a.date >= from && !(a.id in have) && usable(a)).slice(0, MAX)
      const got: Record<string, Checked> = {}
      try {
        for (const a of todo) {
          const raw = await fetchStreams(key, a.id, c.signal)
          if (raw) got[a.id] = checkStream(raw, usable(a)!)
        }
      } catch { /* ohne Netz: beim nächsten Start weiter */ }
      if (Object.keys(got).length) useVo2Store.getState().add(got)
    }, 8000)
    return () => (clearTimeout(t), c.abort())
  }, [data, key])
}
