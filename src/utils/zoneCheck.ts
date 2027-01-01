/**
 * Zonen-Check: passen die in Intervals eingestellten Schwellen noch zu den Leistungen der letzten 90 Tage?
 * Rad: FTP ≈ 95 % der besten 20-Minuten-Leistung (Allen & Coggan, Training and Racing with a Power Meter),
 *      bevorzugt Intervals' eigenes eFTP-Modell.
 * Lauf: Schwellentempo nach Daniels = Geschwindigkeit bei 88 % der VDOT aus der besten 5- bzw. 10-km-Zeit.
 * Hinweis erst ab 5 % Abweichung. Nur ein Hinweis, Intervals wird nicht verändert.
 */
import type { PaceCurve, PowerCurve } from '../api/intervals'
import { curveOf } from './perfProfile'
import { vdot } from './leagues'

export const ZONE_TOL = 0.05

export interface ZoneHint {
  sport: 'ride' | 'run'
  set: number
  est: number
  /** (est − set) / set */
  rel: number
  basis: string
}

export function rideCheck(ftpSet: number | null, curves: PowerCurve[] | undefined): ZoneHint | null {
  if (!ftpSet || ftpSet < 50) return null
  const c90 = curveOf(curves, 'd90')
  const model = (curves ?? []).find((c) => /42/.test(c.id) || /42/.test(c.label))?.ftp ?? c90?.ftp ?? null
  const i = c90 ? c90.secs.indexOf(1200) : -1
  const p20 = c90 && i >= 0 ? c90.watts[i] : null
  const est = model ?? (p20 ? p20 * 0.95 : null)
  if (!est) return null
  const rel = (est - ftpSet) / ftpSet
  if (Math.abs(rel) < ZONE_TOL) return null
  return { sport: 'ride', set: ftpSet, est: Math.round(est), rel, basis: model ? 'das Leistungsmodell von Intervals' : '95 % deiner besten 20 Minuten' }
}

/** Geschwindigkeit (m/s) zur Sauerstoffaufnahme nach Daniels/Gilbert: vo2 = −4,6 + 0,182258 v + 0,000104 v² (v in m/min) */
export function speedAtVo2(vo2: number): number {
  const a = 0.000104, b = 0.182258, c = -4.6 - vo2
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a) / 60
}

export function runCheck(thresholdPace: number | null | undefined, curves: PaceCurve[] | undefined): ZoneHint | null {
  if (!thresholdPace || thresholdPace < 1.2 || thresholdPace > 7) return null
  const c90 = curveOf(curves, 'd90')
  if (!c90) return null
  let best: number | null = null
  for (const m of [5000, 10000]) {
    const i = c90.distance.findIndex((d) => Math.abs(d - m) / m < 0.01)
    if (i >= 0 && c90.secs[i] > 0) best = Math.max(best ?? 0, vdot(m, c90.secs[i]))
  }
  if (!best) return null
  const est = speedAtVo2(0.88 * best)
  const rel = (est - thresholdPace) / thresholdPace
  if (Math.abs(rel) < ZONE_TOL) return null
  return { sport: 'run', set: thresholdPace, est, rel, basis: 'Formel nach Daniels aus deiner besten 5- oder 10-km-Zeit' }
}
