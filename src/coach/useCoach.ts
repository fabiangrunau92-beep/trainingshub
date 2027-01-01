import { useMemo } from 'react'
import { isoDay } from '../api/intervals'
import { erasOf, useIntervals } from '../api/queries'
import { eraOf, isDevice } from '../utils/eras'
import { dayOf } from '../api/dayCache'
import { addDaysIso, type WellnessDay } from '../utils/biometricsEngine'
import type { IntervalsData } from '../api/intervals'
import { useHealth } from '../store/healthStore'
import { useUi } from '../store/uiStore'
import { judge, type Judgement } from './judge'
import { METRICS } from './metrics'

type Row = { d: string; v: number }
/** Rohwerte direkt aus Intervals (ganzer Verlauf, einmal je Datenstand) */
const RAW: Record<string, (w: WellnessDay) => number | null | undefined> = {
  hrv: (w) => w.hrv,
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
  tsb: (w) => (w.ctl != null && w.atl != null ? w.ctl - w.atl : null),
  eftp: (w) => w.eftp,
  vo2max: (w) => w.vo2max,
  rampRate: (w) => w.rampRate,
}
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
    for (const a of data.activities) if (a.load) by.set(a.date, (by.get(a.date) ?? 0) + a.load)
    s = [...by].map(([d, v]) => ({ d, v })).sort((x, y) => x.d.localeCompare(y.d))
  } else s = []
  m.set(key, s)
  return s
}

/** erster Tag mit Wert im ganzen Verlauf (nur Rohwerte aus Intervals) */
export const firstValue = (data: IntervalsData, key: string): string | null => (RAW[key] ? (series(data, key)[0]?.d ?? null) : null)

/** Werte der 365 Tage vor `day` (ohne `day`); Körperwerte nur von derselben Uhr */
export function historyOf(data: IntervalsData, key: string, day: string): number[] {
  const starts = isDevice(key) ? erasOf(data) : []
  const era = starts.length ? starts[eraOf(starts, day)] : ''
  const year = addDaysIso(day, -365)
  const from = era > year ? era : year
  if (DERIVED[key]) {
    const out: number[] = []
    for (let i = 90; i >= 1; i--) {
      const d = addDaysIso(day, -i)
      if (d < from) continue
      const v = DERIVED[key](dayOf(data, d))
      if (v != null) out.push(v)
    }
    return out
  }
  return series(data, key)
    .filter((r) => r.d >= from && r.d < day)
    .map((r) => r.v)
}

/** Einschätzung des Datentrainers für einen Wert am gewählten Tag */
export function useJudge(key: string, value: number | null | undefined, on?: string): Judgement | null {
  const { data } = useIntervals()
  const shown = isoDay(useUi((s) => s.date))
  const day = on ?? shown
  const hc = useHealth((s) => (key === 'floors' ? s.daily : null))
  return useMemo(() => {
    const def = METRICS[key]
    if (!data || !def) return null
    // Etagen stehen nicht in Intervals, sondern in Health Connect
    const hist = hc ? Object.entries(hc).filter(([d]) => d >= addDaysIso(day, -365) && d < day).sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v.floors) : historyOf(data, key, day)
    return judge(def, value, hist)
  }, [data, key, value, day, hc])
}
