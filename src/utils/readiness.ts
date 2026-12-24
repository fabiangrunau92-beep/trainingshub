/**
 * Trainingsbereitschaft 0–100 (eigenes Modell, Schätzung) seit 24.12.: nur noch
 * 0,65 × Erholung + 0,35 × Form. HRV, Ruhepuls und Schlaf stecken schon in der Erholung,
 * die Last der letzten Tage schon in der Form (ATL) – keine Doppelzählung mehr.
 * HRV-Trend und rote Erholung wirken nur noch als Obergrenze („höchstens reduziert“).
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

export const READINESS_WEIGHTS = { recovery: 0.65, form: 0.35 } as const

export const LEVEL_LABEL: Record<ReadinessLevel, string> = {
  high: 'Bereit für intensive Belastung',
  normal: 'Normale Trainingsbereitschaft',
  reduced: 'Reduzierte Bereitschaft',
  rest: 'Regeneration empfohlen',
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Form-Teilwert: TSB in % von max(CTL, 15) – eine Formel, stetig auch bei wenig Training */
export function formScore(ctl: number, atl: number): number {
  const tsb = ctl - atl
  return clamp(60 + 2 * ((tsb / Math.max(ctl, 15)) * 100), 0, 100)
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
  const hasLoad = num(i.ctl) && num(i.atl)
  if (hasLoad) raw.push(['form', 'Form (Fitness − Ermüdung)', formScore(i.ctl as number, i.atl as number), READINESS_WEIGHTS.form])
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
