import type { DailyRow } from '../api/queries'
import { colors } from '../theme/tokens'
import { hm } from './format'

export type MetricId = 'recovery' | 'hrv' | 'rhr' | 'sleepH' | 'sleepPct' | 'sleepScore' | 'strain' | 'load' | 'steps' | 'weight' | 'ctl' | 'tsb' | 'atl' | 'eftp' | 'rampRate' | 'avgSleepingHR' | 'respiration' | 'spO2' | 'vo2max' | 'bodyFat' | 'floors'

export interface MetricDef {
  id: MetricId
  label: string
  unit: string
  color: string
  /** Periodenwert: Mittel oder Summe */
  agg: 'avg' | 'sum'
  /** höher = besser? null = neutral */
  better: 'up' | 'down' | null
  get: (r: DailyRow) => number | null
  fmt: (v: number) => string
  /** Quelle in einem Wort */
  src: 'Intervals' | 'Berechnet' | 'Schätzung' | 'Uhr'
}

const d1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString('de-DE')
const d0 = (v: number) => (Math.round(v) || 0).toLocaleString('de-DE')

export const METRICS: Record<MetricId, MetricDef> = {
  recovery: { id: 'recovery', label: 'Erholung', unit: '%', color: colors.recGreen, agg: 'avg', better: 'up', get: (r) => r.recovery, fmt: d0, src: 'Schätzung' },
  hrv: { id: 'hrv', label: 'HRV', unit: 'ms', color: colors.recGreen, agg: 'avg', better: 'up', get: (r) => r.hrv, fmt: d0, src: 'Intervals' },
  rhr: { id: 'rhr', label: 'Ruhepuls', unit: 'bpm', color: colors.recRed, agg: 'avg', better: 'down', get: (r) => r.rhr, fmt: d0, src: 'Intervals' },
  sleepH: { id: 'sleepH', label: 'Schlafdauer', unit: 'h', color: colors.sleep, agg: 'avg', better: 'up', get: (r) => r.sleepH, fmt: (v) => hm(v * 3600), src: 'Intervals' },
  sleepPct: { id: 'sleepPct', label: 'Schlafleistung', unit: '%', color: colors.sleep, agg: 'avg', better: 'up', get: (r) => r.sleepPct, fmt: d0, src: 'Berechnet' },
  sleepScore: { id: 'sleepScore', label: 'Schlafscore', unit: '', color: colors.sleep, agg: 'avg', better: 'up', get: (r) => r.sleepScore, fmt: d0, src: 'Intervals' },
  strain: { id: 'strain', label: 'Tageslast', unit: '', color: colors.strain, agg: 'avg', better: null, get: (r) => r.strain, fmt: d1, src: 'Berechnet' },
  load: { id: 'load', label: 'Trainingslast', unit: '', color: colors.strain, agg: 'sum', better: null, get: (r) => r.load, fmt: d0, src: 'Intervals' },
  steps: { id: 'steps', label: 'Schritte', unit: '', color: colors.strain2, agg: 'avg', better: 'up', get: (r) => r.steps, fmt: d0, src: 'Intervals' },
  weight: { id: 'weight', label: 'Gewicht', unit: 'kg', color: colors.text, agg: 'avg', better: null, get: (r) => r.weight, fmt: d1, src: 'Intervals' },
  ctl: { id: 'ctl', label: 'Fitness (CTL)', unit: '', color: colors.strain2, agg: 'avg', better: 'up', get: (r) => r.ctl, fmt: d1, src: 'Intervals' },
  tsb: { id: 'tsb', label: 'Form (TSB)', unit: '', color: colors.recYellow, agg: 'avg', better: null, get: (r) => r.tsb, fmt: d0, src: 'Intervals' },
  atl: { id: 'atl', label: 'Ermüdung (ATL)', unit: '', color: colors.recYellow, agg: 'avg', better: null, get: (r) => r.atl, fmt: d1, src: 'Intervals' },
  eftp: { id: 'eftp', label: 'Schwelle (eFTP)', unit: 'W', color: colors.strain, agg: 'avg', better: 'up', get: (r) => r.eftp ?? null, fmt: d0, src: 'Intervals' },
  rampRate: { id: 'rampRate', label: 'Anstieg der Fitness', unit: 'pro Woche', color: colors.strain2, agg: 'avg', better: null, get: (r) => r.rampRate ?? null, fmt: d1, src: 'Intervals' },
  avgSleepingHR: { id: 'avgSleepingHR', label: 'Puls im Schlaf', unit: 'bpm', color: colors.sleep, agg: 'avg', better: 'down', get: (r) => r.avgSleepingHR ?? null, fmt: d0, src: 'Intervals' },
  respiration: { id: 'respiration', label: 'Atemfrequenz', unit: '/min', color: colors.strain2, agg: 'avg', better: null, get: (r) => r.respiration ?? null, fmt: d1, src: 'Uhr' },
  spO2: { id: 'spO2', label: 'Sauerstoffsättigung', unit: '%', color: colors.sleep, agg: 'avg', better: 'up', get: (r) => r.spO2 ?? null, fmt: d0, src: 'Uhr' },
  vo2max: { id: 'vo2max', label: 'VO2max', unit: '', color: colors.recGreen, agg: 'avg', better: 'up', get: (r) => r.vo2max ?? null, fmt: d1, src: 'Intervals' },
  bodyFat: { id: 'bodyFat', label: 'Körperfett', unit: '%', color: colors.text, agg: 'avg', better: 'down', get: (r) => r.bodyFat ?? null, fmt: d1, src: 'Intervals' },
  floors: { id: 'floors', label: 'Etagen', unit: '', color: colors.strain, agg: 'avg', better: 'up', get: (r) => r.floors ?? null, fmt: d0, src: 'Uhr' },
}

export interface PeriodStat {
  value: number | null
  prev: number | null
  n: number
}

const aggOf = (def: MetricDef, rows: DailyRow[]): { v: number | null; n: number } => {
  const v = rows.map(def.get).filter((x): x is number => x != null && Number.isFinite(x))
  if (!v.length) return { v: null, n: 0 }
  const s = v.reduce((a, b) => a + b, 0)
  return { v: def.agg === 'sum' ? s : s / v.length, n: v.length }
}

/** Wert der letzten `len` Tage und der `len` Tage davor (rows: mind. 2·len, ältester zuerst) */
export function periodStat(def: MetricDef, rows: DailyRow[], len: number): PeriodStat {
  const cur = aggOf(def, rows.slice(-len))
  const prev = aggOf(def, rows.slice(-2 * len, -len))
  return { value: cur.v, prev: prev.v, n: cur.n }
}

export interface Analysis {
  mean: number
  min: number
  max: number
  sd: number
  n: number
  /** lineare Steigung pro Woche */
  slopeWeek: number
  /** Ø je Wochentag Mo..So (null = keine Werte) */
  weekday: (number | null)[]
  best: { date: string; v: number } | null
  worst: { date: string; v: number } | null
}

/** Tiefenanalyse einer Metrik über die übergebenen Tage */
export function analyse(def: MetricDef, rows: DailyRow[]): Analysis | null {
  const pts = rows.map((r, i) => ({ i, date: r.date, v: def.get(r) })).filter((p): p is { i: number; date: string; v: number } => p.v != null && Number.isFinite(p.v))
  if (pts.length < 2) return null
  const n = pts.length
  const mean = pts.reduce((a, p) => a + p.v, 0) / n
  const sd = Math.sqrt(pts.reduce((a, p) => a + (p.v - mean) ** 2, 0) / (n - 1))
  const mi = pts.reduce((a, p) => a + p.i, 0) / n
  const cov = pts.reduce((a, p) => a + (p.i - mi) * (p.v - mean), 0)
  const vx = pts.reduce((a, p) => a + (p.i - mi) ** 2, 0)
  const slopeWeek = vx > 0 ? (cov / vx) * 7 : 0
  const wd: number[][] = Array.from({ length: 7 }, () => [])
  for (const p of pts) wd[(new Date(p.date + 'T12:00:00Z').getUTCDay() + 6) % 7].push(p.v)
  const sorted = [...pts].sort((a, b) => a.v - b.v)
  const hi = sorted.at(-1)!
  const lo = sorted[0]
  const upGood = def.better !== 'down'
  return {
    mean,
    min: lo.v,
    max: hi.v,
    sd,
    n,
    slopeWeek,
    weekday: wd.map((x) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null)),
    best: def.better ? { date: (upGood ? hi : lo).date, v: (upGood ? hi : lo).v } : null,
    worst: def.better ? { date: (upGood ? lo : hi).date, v: (upGood ? lo : hi).v } : null,
  }
}
