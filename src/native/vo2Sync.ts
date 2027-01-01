/** VO2max: neue Einheiten einmal sekundengenau laden und Puls-Aussetzer herausrechnen, im Leerlauf und nacheinander */
import { useEffect } from 'react'
import { fetchStreams, IntervalsError, isoDay } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { useSettings } from '../store/settingsStore'
import { useVo2Store } from '../store/vo2Store'
import { addDaysIso } from '../utils/biometricsEngine'
import { checkStream } from '../utils/streamAnalysis'
import { CHECK_DAYS, usable, type Checked } from '../utils/vo2train'

/** so viele Einheiten, dann zwischenspeichern */
const BATCH = 25

export function useVo2Sync() {
  const { data } = useIntervals()
  const key = useSettings((s) => s.apiKey)
  useEffect(() => {
    if (!data || !key) return
    const c = new AbortController()
    const t = setTimeout(async () => {
      const from = addDaysIso(isoDay(new Date()), -CHECK_DAYS)
      const have = useVo2Store.getState().m
      // neueste zuerst: sie zählen für den heutigen Wert
      const todo = data.activities.filter((a) => a.date >= from && !(a.id in have) && usable(a)).sort((a, b) => b.date.localeCompare(a.date))
      const yesterday = addDaysIso(isoDay(new Date()), -1)
      let got: Record<string, Checked> = {}
      const keep = () => {
        if (Object.keys(got).length) useVo2Store.getState().add(got)
        got = {}
      }
      for (const a of todo) {
        try {
          const raw = await fetchStreams(key, a.id, c.signal)
          if (raw) got[a.id] = checkStream(raw, usable(a)!)
          // keine Aufzeichnung vorhanden: nicht jedes Mal neu fragen; ganz neue Einheiten können noch nachkommen
          else if (a.date < yesterday) got[a.id] = null
        } catch (e) {
          // einzelne Einheit nicht abrufbar: weiter; ohne Netz oder bei zu vielen Anfragen: beim nächsten Start
          if (!(e instanceof IntervalsError && e.code === 'http')) break
        }
        if (Object.keys(got).length >= BATCH) keep()
      }
      keep()
    }, 8000)
    return () => (clearTimeout(t), c.abort())
  }, [data, key])
}
