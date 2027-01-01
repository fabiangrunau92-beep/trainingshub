/**
 * Trainingswissenschaftliche Kennzahlen aus Tageslasten und Zonenzeiten.
 * ACWR: Gabbett 2016 (Sweet Spot 0,8–1,3) · Monotonie/Strain: Foster 1998 · Intensitätsverteilung + Polarisations-Index: Seiler 2010, Treff 2019
 */
import type { Activity } from './biometricsEngine'

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0)
const sd = (v: number[]) => {
  if (v.length < 2) return 0
  const m = mean(v)
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1))
}

export type { AcwrZone } from './science'

/** Belastungsquote: EINE Rechnung in der ganzen App (exponentiell, utils/science ewmaAcwr) */
export { ewmaAcwr as acwr } from './science'

/** Foster: Monotonie = Ø / SD der 7 Tageslasten (Ruhetage = 0), Trainings-Strain = Wochenlast × Monotonie */
export function monotony(daily7: number[]): { monotony: number; strain: number; week: number } | null {
  if (daily7.length !== 7) return null
  const week = daily7.reduce((a, b) => a + b, 0)
  if (week <= 0) return null
  const s = sd(daily7)
  const mono = s > 0 ? mean(daily7) / s : 10
  return { monotony: Math.round(mono * 100) / 100, strain: Math.round(week * mono), week: Math.round(week) }
}

export interface Distribution {
  low: number
  mid: number
  high: number
  /** Polarisations-Index nach Treff 2019, > 2 = polarisiert */
  pi: number | null
  model: 'polarisiert' | 'pyramidal' | 'überwiegend locker' | 'schwellenbetont' | 'intensitätsbetont' | 'zu wenig Daten'
  totalH: number
}

/** Index-Grenzen low/mid/high für n Zonen (Intervals: 7 HF-Zonen Coggan, oder 5) */
export const buckets = (n: number): [number, number] => (n >= 7 ? [2, 4] : n === 6 ? [2, 4] : n === 5 ? [2, 3] : [1, 2])

/** zählt in Intervals nicht zur Ausdauer: Kraft, Workout und Yoga */
export const NO_CARDIO = /^(WeightTraining|Workout|Yoga|Stability)$/i
const has = (z: number[] | null) => !!z?.some((s) => s > 0)
/** Zonenzeiten einer Einheit wie „Kombinierte Zonen“ in Intervals: Leistung, wo gemessen, sonst Puls */
export const zonesOf = (a: Activity): number[] | null => (NO_CARDIO.test(a.type) ? null : has(a.powerZoneSecs) ? a.powerZoneSecs : has(a.hrZoneSecs) ? a.hrZoneSecs : null)

/** Drei-Zonen-Verteilung aus den kombinierten Zonenzeiten */
export function distribution(acts: Activity[]): Distribution {
  let low = 0
  let mid = 0
  let high = 0
  for (const a of acts) {
    const z = zonesOf(a)
    if (!z) continue
    const [m, h] = buckets(z.length)
    z.forEach((s, i) => {
      if (i < m) low += s
      else if (i < h) mid += s
      else high += s
    })
  }
  const tot = low + mid + high
  if (tot < 1800) return { low: 0, mid: 0, high: 0, pi: null, model: 'zu wenig Daten', totalH: tot / 3600 }
  const f = [low / tot, mid / tot, high / tot]
  // Treff 2019: Index nur bei Struktur locker > hart > mittel; ohne Mittelzone mit 0,01 gerechnet
  const structure = f[0] > f[2] && f[2] > f[1]
  const raw = !structure ? null : f[1] > 0 ? Math.log10((f[0] / f[1]) * f[2] * 100) : f[2] > 0.01 ? Math.log10((f[0] / 0.01) * (f[2] - 0.01) * 100) : null
  const pi = raw == null ? null : Math.round(raw * 100) / 100
  const model =
    raw != null && raw > 2 ? 'polarisiert' : f[0] >= 0.75 && structure ? 'überwiegend locker' : f[0] > f[1] && f[1] >= f[2] ? 'pyramidal' : f[1] >= f[2] ? 'schwellenbetont' : 'intensitätsbetont'
  return { low: f[0], mid: f[1], high: f[2], pi, model, totalH: tot / 3600 }
}
