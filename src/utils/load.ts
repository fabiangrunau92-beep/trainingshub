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

export type AcwrZone = 'low' | 'sweet' | 'high' | 'danger'

/** Acute:Chronic Workload Ratio aus Tageslasten (ältester zuerst, mind. 28 Tage) */
export function acwr(daily: number[]): { ratio: number; acute: number; chronic: number; zone: AcwrZone } | null {
  if (daily.length < 28) return null
  const acute = mean(daily.slice(-7))
  const chronic = mean(daily.slice(-28))
  if (chronic <= 0) return null
  const ratio = Math.round((acute / chronic) * 100) / 100
  return { ratio, acute, chronic, zone: ratio < 0.8 ? 'low' : ratio <= 1.3 ? 'sweet' : ratio <= 1.5 ? 'high' : 'danger' }
}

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
  model: 'polarisiert' | 'pyramidal' | 'schwellenbetont' | 'zu wenig Daten'
  totalH: number
}

/** Index-Grenzen low/mid/high für n Zonen (Intervals: 7 HF-Zonen Coggan, oder 5) */
const buckets = (n: number): [number, number] => (n >= 7 ? [2, 4] : n === 6 ? [2, 4] : n === 5 ? [2, 3] : [1, 2])

/** Drei-Zonen-Verteilung aus HF-Zonenzeiten (sonst Leistungszonen) */
export function distribution(acts: Activity[]): Distribution {
  let low = 0
  let mid = 0
  let high = 0
  for (const a of acts) {
    const z = a.hrZoneSecs?.some((s) => s > 0) ? a.hrZoneSecs : a.powerZoneSecs?.some((s) => s > 0) ? a.powerZoneSecs : null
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
  const pi = f[1] > 0 && f[2] > 0 ? Math.round(Math.log10((f[0] / f[1]) * f[2] * 100) * 100) / 100 : null
  const model = pi != null && pi > 2 && f[0] > f[2] && f[2] > f[1] ? 'polarisiert' : f[0] > f[1] && f[1] >= f[2] ? 'pyramidal' : 'schwellenbetont'
  return { low: f[0], mid: f[1], high: f[2], pi, model, totalH: tot / 3600 }
}
