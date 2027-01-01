/** VO2max und Warnung bei Pulsausfall: neue Einheiten einmal sekundengenau laden und Puls-Aussetzer suchen, im Leerlauf und nacheinander */
import { useEffect } from 'react'
import { streamsOf } from '../api/actArchive'
import { IntervalsError, isoDay } from '../api/intervals'
import { useIntervals } from '../api/queries'
import { useSettings } from '../store/settingsStore'
import { useVo2Store } from '../store/vo2Store'
import { addDaysIso, type Activity } from '../utils/biometricsEngine'
import { GAP_DAYS, hrExpected, type HrGaps } from '../utils/hrWarning'
import { checkStream, hrGap } from '../utils/streamAnalysis'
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
      const { m: have, g: seen } = useVo2Store.getState()
      const gapFrom = addDaysIso(isoDay(new Date()), -GAP_DAYS)
      const needVo2 = (a: Activity) => !(a.id in have) && !!usable(a)
      const needGap = (a: Activity) => a.date > gapFrom && !(a.id in seen) && !!a.avgHr && hrExpected(a)
      // neueste zuerst: sie zählen für den heutigen Wert
      const todo = data.activities.filter((a) => a.date >= from && (needVo2(a) || needGap(a))).sort((a, b) => b.date.localeCompare(a.date))
      const yesterday = addDaysIso(isoDay(new Date()), -1)
      let got: Record<string, Checked> = {}
      let gaps: HrGaps = {}
      const keep = () => {
        if (Object.keys(got).length || Object.keys(gaps).length) useVo2Store.getState().add(got, gaps)
        got = {}
        gaps = {}
      }
      for (const a of todo) {
        try {
          const raw = await streamsOf(key, a.id, a.date, c.signal)
          if (raw) {
            if (needVo2(a)) got[a.id] = checkStream(raw, usable(a)!)
            if (needGap(a)) gaps[a.id] = hrGap(raw)
          }
          // keine Aufzeichnung vorhanden: nicht jedes Mal neu fragen; ganz neue Einheiten können noch nachkommen
          else if (a.date < yesterday) {
            if (needVo2(a)) got[a.id] = null
            if (needGap(a)) gaps[a.id] = [0, 0]
          }
        } catch (e) {
          // einzelne Einheit nicht abrufbar: weiter; ohne Netz oder bei zu vielen Anfragen: beim nächsten Start
          if (!(e instanceof IntervalsError && e.code === 'http')) break
        }
        if (Object.keys(got).length + Object.keys(gaps).length >= BATCH) keep()
      }
      keep()
    }, 8000)
    return () => (clearTimeout(t), c.abort())
  }, [data, key])
}
