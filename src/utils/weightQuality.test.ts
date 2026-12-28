import { describe, expect, it } from 'vitest'
import type { WellnessDay } from './biometricsEngine'
import { cleanWeights } from './weightQuality'

const row = (day: number, weight: number | null) => ({ date: new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10), weight }) as WellnessDay
const daily = (v: (number | null)[], step = 1) => v.map((x, i) => row(i * step, x))
const kept = (w: WellnessDay[]) => cleanWeights(w).map((d) => d.weight)

describe('cleanWeights', () => {
  it('verwirft einzelne, doppelte und eingestreute Fehlwerte', () => {
    expect(kept(daily([84, 84.2, 83.9, 84, 77.4, 84.1, 84, 83.8, 84]))[4]).toBeNull()
    expect(kept(daily([84, 84, 84, 84, 77.4, 77.4, 84, 84, 84, 84])).filter((v) => v === 77.4)).toEqual([])
    expect(kept(daily([84, 77.4, 84, 84, 77.4, 84, 84, 77.4, 84, 84])).filter((v) => v === 77.4)).toEqual([])
    expect(kept(daily([84, 84, 84, 84, 84, 77.4]))[5]).toBeNull()
    expect(kept(daily([84, 84, 84, 77.4, 84, 84, 84], 7))[3]).toBeNull()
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
    const alt = [84, 84, 84, 84, 84, 84]
    expect(kept(daily([...alt, 79, 79, 79])).slice(6)).toEqual([null, null, null])
    expect(kept(daily([...alt, 79, 79.2, 79, 78.8]))).toEqual([...alt, 79, 79.2, 79, 78.8])
  })
  it('behält die ersten Werte nach langer Messpause', () => {
    const d = [row(0, 80), row(2, 80), row(4, 80), row(6, 80), row(7, 81.4), row(60, 84), row(61, 84.4)]
    expect(cleanWeights(d)).toBe(d)
  })
  it('lässt wenige Werte und Lücken unverändert', () => {
    const d = daily([84, null, 70, 84])
    expect(cleanWeights(d)).toBe(d)
  })
})
