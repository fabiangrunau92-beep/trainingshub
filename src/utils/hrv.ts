/**
 * HRV-Auswertung nach Plews et al. 2012/2013 und Buchheit 2014:
 * - nur EINE Messmethode (rMSSD bevorzugt, SDNN nur wenn nie rMSSD vorliegt), nie gemischt
 * - Ausreißer robust entfernen (Median ± 3 × MAD × 1,4826)
 * - Trend = 7-Tage-Mittel von ln(rMSSD); Normalbereich = 30-Tage-Mittel ± 0,5 SD (kleinste sinnvolle Änderung)
 */
import type { Maybe } from './biometricsEngine'

export type HrvMethod = 'rmssd' | 'sdnn'

export interface HrvLike {
  date: string
  hrv: number | null
  hrvSDNN: number | null
}

const pos = (v: Maybe<number>): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0

export const HRV_TREND_DAYS = 7
export const HRV_TREND_MIN = 4
export const HRV_SWC = 0.5

/** Methode für ein Fenster: rMSSD, sobald irgendein rMSSD-Wert existiert */
export function hrvMethod(rows: HrvLike[]): HrvMethod | null {
  if (rows.some((r) => pos(r.hrv))) return 'rmssd'
  if (rows.some((r) => pos(r.hrvSDNN))) return 'sdnn'
  return null
}

export const hrvValue = (r: Maybe<HrvLike>, m: HrvMethod | null): number | null => {
  if (!r || !m) return null
  const v = m === 'rmssd' ? r.hrv : r.hrvSDNN
  return pos(v) ? v : null
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  const h = s.length >> 1
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2
}

/** entfernt Ausreißer (> 3 robuste SD vom Median); bei < 5 Werten unverändert */
export function dropOutliers(v: number[]): number[] {
  if (v.length < 5) return v
  const med = median(v)
  const mad = median(v.map((x) => Math.abs(x - med))) * 1.4826
  if (mad === 0) return v
  return v.filter((x) => Math.abs(x - med) <= 3 * mad)
}

export type HrvStatus = 'below' | 'normal' | 'above'

export interface HrvTrend {
  method: HrvMethod
  /** 7-Tage-Mittel (ms, zurückgerechnet aus ln) */
  avg7: number
  n7: number
  /** Normalbereich in ms */
  low: number
  high: number
  status: HrvStatus
  nBase: number
}

const addDays = (iso: string, d: number) => {
  const t = new Date(iso + 'T12:00:00Z')
  t.setUTCDate(t.getUTCDate() + d)
  return t.toISOString().slice(0, 10)
}

/** 7-Tage-Trend bis einschließlich `date` gegen den Normalbereich der 30 Tage davor */
export function hrvTrend(rows: HrvLike[], date: string): HrvTrend | null {
  const from7 = addDays(date, -(HRV_TREND_DAYS - 1))
  const from30 = addDays(from7, -30)
  const win = rows.filter((r) => r.date >= from30 && r.date <= date)
  const method = hrvMethod(win)
  if (!method) return null
  const last7 = dropOutliers(win.filter((r) => r.date >= from7).map((r) => hrvValue(r, method)).filter(pos))
  const base = dropOutliers(win.filter((r) => r.date < from7).map((r) => hrvValue(r, method)).filter(pos))
  if (last7.length < HRV_TREND_MIN || base.length < 7) return null
  const ln7 = last7.map(Math.log)
  const lnB = base.map(Math.log)
  const m7 = ln7.reduce((a, b) => a + b, 0) / ln7.length
  const mB = lnB.reduce((a, b) => a + b, 0) / lnB.length
  const sdB = Math.sqrt(lnB.reduce((a, b) => a + (b - mB) ** 2, 0) / (lnB.length - 1))
  const lo = mB - HRV_SWC * sdB
  const hi = mB + HRV_SWC * sdB
  return {
    method,
    avg7: Math.exp(m7),
    n7: last7.length,
    low: Math.exp(lo),
    high: Math.exp(hi),
    status: m7 < lo ? 'below' : m7 > hi ? 'above' : 'normal',
    nBase: base.length,
  }
}
