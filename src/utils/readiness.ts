/**
 * Trainingsbereitschaft 0–100 (eigenes Modell, Schätzung).
 * Kombiniert Erholung (HRV/Ruhepuls/Schlaf), HRV-Trend, Form (CTL−ATL aus Intervals),
 * akute Last der letzten 3 Tage und Schlafschuld. Bewusst nicht nur TSB:
 * bei roter Erholung (oder HRV-Trend unter Normal ohne grüne Erholung) höchstens „reduziert“.
 */
import type { HrvStatus } from './hrv'
import { qualityInfo, type Quality, type QualityInfo } from './quality'

export type ReadinessLevel = 'high' | 'normal' | 'reduced' | 'rest'

export interface ReadinessInput {
  recovery: number | null
  recoveryQuality: Quality
  hrvStatus: HrvStatus | null
  ctl: number | null
  atl: number | null
  /** Summe Load der letzten 3 Tage (ohne heute) */
  load3: number
  sleepDebtH: number
}

export interface ReadinessPart {
  key: 'recovery' | 'hrvTrend' | 'form' | 'load' | 'sleepDebt'
  label: string
  /** Teilwert 0–100 */
  score: number
  /** normiertes Gewicht (Summe 1) */
  weight: number
}

export interface Readiness {
  score: number
  level: ReadinessLevel
  parts: ReadinessPart[]
  quality: QualityInfo
}

export const READINESS_WEIGHTS = { recovery: 0.45, hrvTrend: 0.15, form: 0.2, load: 0.1, sleepDebt: 0.1 } as const

export const LEVEL_LABEL: Record<ReadinessLevel, string> = {
  high: 'Bereit für intensive Belastung',
  normal: 'Normale Trainingsbereitschaft',
  reduced: 'Reduzierte Bereitschaft',
  rest: 'Regeneration empfohlen',
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Form-Teilwert: bei CTL ≥ 15 relativ (TSB in % von CTL), sonst absolut */
export function formScore(ctl: number, atl: number): number {
  const tsb = ctl - atl
  return clamp(ctl >= 15 ? 60 + 2 * ((tsb / ctl) * 100) : 60 + 3 * tsb, 0, 100)
}

/** Last-Teilwert: Ø Tageslast der letzten 3 Tage im Verhältnis zur Fitness (CTL) */
export function loadScore(load3: number, ctl: number): number {
  const r = load3 / 3 / Math.max(ctl, 10)
  return clamp(r <= 1 ? 100 : 100 - 40 * (r - 1), 0, 100)
}

export const levelOf = (score: number): ReadinessLevel => (score >= 75 ? 'high' : score >= 55 ? 'normal' : score >= 35 ? 'reduced' : 'rest')

export function readiness(i: ReadinessInput): Readiness | null {
  if (!num(i.recovery)) return null
  const raw: [ReadinessPart['key'], string, number, number][] = [['recovery', 'Erholung', i.recovery, READINESS_WEIGHTS.recovery]]
  if (i.hrvStatus) raw.push(['hrvTrend', 'HRV-Trend 7 Tage', i.hrvStatus === 'below' ? 25 : i.hrvStatus === 'above' ? 80 : 60, READINESS_WEIGHTS.hrvTrend])
  const hasLoad = num(i.ctl) && num(i.atl)
  if (hasLoad) {
    raw.push(['form', 'Form (Fitness − Ermüdung)', formScore(i.ctl as number, i.atl as number), READINESS_WEIGHTS.form])
    raw.push(['load', 'Last der letzten 3 Tage', loadScore(i.load3, i.ctl as number), READINESS_WEIGHTS.load])
  }
  raw.push(['sleepDebt', 'Schlafschuld', clamp(100 - 25 * i.sleepDebtH, 0, 100), READINESS_WEIGHTS.sleepDebt])
  const wSum = raw.reduce((s, r) => s + r[3], 0)
  const parts = raw.map(([key, label, score, w]) => ({ key, label, score: Math.round(score), weight: w / wSum }))
  const score = Math.round(parts.reduce((s, p) => s + p.score * p.weight, 0))
  let level = levelOf(score)
  // rote Erholung: nie „intensiv“ oder „normal“
  if (i.recovery < 34 && (level === 'high' || level === 'normal')) level = 'reduced'
  // HRV-Trend unter Normal und Erholung nicht grün: höchstens „reduziert“
  if (i.hrvStatus === 'below' && i.recovery < 67 && (level === 'high' || level === 'normal')) level = 'reduced'
  return {
    score,
    level,
    parts,
    quality: qualityInfo([
      [i.recoveryQuality, 'Erholung mit eingeschränkter Datenlage'],
      [i.hrvStatus ? 'high' : 'medium', 'Noch kein HRV-Trend (mind. 4 Messungen in 7 Tagen und 7 davor)'],
      [hasLoad ? 'high' : 'limited', 'Keine Fitness-/Ermüdungswerte aus Intervals'],
    ]),
  }
}
