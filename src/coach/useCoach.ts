import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { erasOf } from '../api/dayCache'
import { useIntervals } from '../api/queries'
import { eraOf, isDevice } from '../utils/eras'
import { dayOf } from '../api/dayCache'
import { activityLoad, addDaysIso, type WellnessDay } from '../utils/biometricsEngine'
import type { IntervalsData } from '../api/intervals'
import { useCalib } from '../store/calibStore'
import { useHealth } from '../store/healthStore'
import { hrvValue } from '../utils/hrv'
import type { HcDay } from '../native/health'
import { useUi } from '../store/uiStore'
import { judge, type Judgement } from './judge'
import { METRICS } from './metrics'

type Row = { d: string; v: number }
/** Rohwerte direkt aus Intervals (ganzer Verlauf, einmal je Datenstand) */
const RAW: Record<string, (w: WellnessDay) => number | null | undefined> = {
  hrv: (w) => hrvValue(w, 'rmssd'),
  sdnn: (w) => hrvValue(w, 'sdnn'),
  rhr: (w) => w.restingHR,
  sleepH: (w) => (w.sleepSecs != null ? w.sleepSecs / 3600 : null),
  sleepScore: (w) => w.sleepScore,
  avgSleepingHR: (w) => w.avgSleepingHR,
  respiration: (w) => w.respiration,
  spO2: (w) => w.spO2,
  steps: (w) => w.steps,
  weight: (w) => w.weight,
  bodyFat: (w) => w.bodyFat,
  ctl: (w) => w.ctl,
  atl: (w) => w.atl,
  tsb: (w) => (w.ctl != null && w.atl != null ? Math.round(w.ctl) - Math.round(w.atl) : null),
  eftp: (w) => w.eftp,
  vo2max: (w) => w.vo2max,
  rampRate: (w) => w.rampRate,
  floors: (w) => w.floors,
}
/** fehlt der Wert in Intervals, kommt er wie in der Anzeige aus Health Connect */
const HC: Record<string, keyof HcDay> = { respiration: 'resp', spO2: 'spo2', floors: 'floors' }
/** aus dem Tagesrechner (nur letzte 90 Tage, weil aufwendiger) */
const DERIVED: Record<string, (m: ReturnType<typeof dayOf>) => number | null> = {
  recovery: (m) => m.recovery,
  sleepPct: (m) => m.sleepPct,
  strain: (m) => (m.strain > 0 ? m.strain : null),
}

const cache = new WeakMap<IntervalsData, Map<string, Row[]>>()
function series(data: IntervalsData, key: string): Row[] {
  let m = cache.get(data)
  if (!m) cache.set(data, (m = new Map()))
  let s = m.get(key)
  if (s) return s
  if (RAW[key]) s = data.wellness.map((w) => ({ d: w.date, v: RAW[key](w) })).filter((r): r is Row => r.v != null && Number.isFinite(r.v))
  else if (key === 'load') {
    const by = new Map<string, number>()
    for (const a of data.activities) {
      const l = activityLoad(a)
      if (l) by.set(a.date, (by.get(a.date) ?? 0) + l)
    }
    s = [...by].map(([d, v]) => ({ d, v })).sort((x, y) => x.d.localeCompare(y.d))
  } else s = []
  m.set(key, s)
  return s
}

/** erster Tag mit Wert im ganzen Verlauf (nur Rohwerte aus Intervals) */
export const firstValue = (data: IntervalsData, key: string): string | null => (RAW[key] ? (series(data, key)[0]?.d ?? null) : null)

/** Ein Eintrag je Kalendertag der 365 Tage vor `day` (ohne `day`), null = kein Wert; Körperwerte nur von derselben Uhr */
export function historyOf(data: IntervalsData, key: string, day: string, hc?: Record<string, HcDay> | null): (number | null)[] {
  const starts = isDevice(key) ? erasOf(data) : []
  const era = starts.length ? starts[eraOf(starts, day)] : ''
  const year = addDaysIso(day, -365)
  const from = era > year ? era : year
  if (DERIVED[key]) {
    const out: (number | null)[] = []
    for (let i = 90; i >= 1; i--) {
      const d = addDaysIso(day, -i)
      if (d < from) continue
      out.push(DERIVED[key](dayOf(data, d)))
    }
    return out
  }
  const at = (d: string) => Math.round((Date.parse(d) - Date.parse(from)) / 864e5)
  const out: (number | null)[] = Array(Math.max(0, at(day))).fill(null)
  const put = (d: string, v: unknown) => {
    if (d >= from && d < day && typeof v === 'number' && Number.isFinite(v)) out[at(d)] = v
  }
  if (hc && HC[key]) for (const d in hc) put(d, hc[d][HC[key]])
  // dieselbe Messmethode wie der Tageswert, nie gemischt
  const src = key === 'hrv' && dayOf(data, day).hrvMethod === 'sdnn' ? 'sdnn' : key
  for (const r of series(data, src)) put(r.d, r.v)
  return out
}

/** Einschätzung des Datentrainers für einen Wert am gewählten Tag */
export function useJudge(key: string, value: number | null | undefined, on?: string): Judgement | null {
  const { data } = useIntervals()
  const shown = isoDay(useUi((s) => s.date))
  const day = on ?? shown
  const hc = useHealth((s) => (HC[key] ? s.daily : null))
  const ver = useCalib((s) => (DERIVED[key] ? s.ver : 0))
  return useMemo(() => {
    const def = METRICS[key]
    if (!data || !def) return null
    return judge(def, value, historyOf(data, key, day, hc))
  }, [data, key, value, day, hc, ver]) // eslint-disable-line react-hooks/exhaustive-deps
}
