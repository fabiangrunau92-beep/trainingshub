import { describe, expect, it } from 'vitest'
import type { WellnessDay } from './biometricsEngine'
import { cleanWeights } from './weightQuality'

const row = (day: number, weight: number | null) => ({ date: new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10), weight }) as WellnessDay
const daily = (v: (number | null)[], step = 1) => v.map((x, i) => row(i * step, x))
const kept = (w: WellnessDay[]) => cleanWeights(w).map((d) => d.weight)

describe('cleanWeights', () => {
  it('verwirft einzelne, doppelte und eingestreute Fehlwerte', () => {
    expect(kept(daily([70, 70.2, 69.9, 70, 64.5, 70.1, 70, 69.8, 70]))[4]).toBeNull()
    expect(kept(daily([70, 70, 70, 70, 64.5, 64.5, 70, 70, 70, 70])).filter((v) => v === 64.5)).toEqual([])
    expect(kept(daily([70, 64.5, 70, 70, 64.5, 70, 70, 64.5, 70, 70])).filter((v) => v === 64.5)).toEqual([])
    expect(kept(daily([70, 70, 70, 70, 70, 64.5]))[5]).toBeNull()
    expect(kept(daily([70, 70, 70, 64.5, 70, 70, 70], 7))[3]).toBeNull()
  })
  it('behält schnelle echte Abnahme und Zunahme vollständig', () => {
    for (const perDay of [-0.0015, 0.0015]) {
      const d = daily(Array.from({ length: 90 }, (_, i) => 90 * (1 + perDay * i)))
      expect(cleanWeights(d)).toBe(d)
      const weekly = daily(Array.from({ length: 14 }, (_, i) => 90 * (1 + perDay * 7 * i)), 7)
      expect(cleanWeights(weekly)).toBe(weekly)
    }
  })
  it('erkennt ein neues Niveau ab vier Messungen in Folge an', () => {
    const alt = [70, 70, 70, 70, 70, 70]
    expect(kept(daily([...alt, 65.8, 65.8, 65.8])).slice(6)).toEqual([null, null, null])
    expect(kept(daily([...alt, 65.8, 66, 65.8, 65.7]))).toEqual([...alt, 65.8, 66, 65.8, 65.7])
  })
  it('behält die ersten Werte nach langer Messpause', () => {
    const d = [row(0, 67), row(2, 67), row(4, 67), row(6, 67), row(7, 68.2), row(60, 70), row(61, 70.4)]
    expect(cleanWeights(d)).toBe(d)
  })
  it('lässt wenige Werte und Lücken unverändert', () => {
    const d = daily([70, null, 58, 70])
    expect(cleanWeights(d)).toBe(d)
  })
})
