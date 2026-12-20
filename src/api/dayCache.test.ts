import { describe, expect, it } from 'vitest'
import { computeDay, addDaysIso, type WellnessDay } from '../utils/biometricsEngine'
import { dayOf } from './dayCache'

describe('dayCache', () => {
  it('liefert dasselbe wie computeDay über die ganze Historie', () => {
    const wellness = Array.from({ length: 900 }, (_, i) => ({ date: addDaysIso('2024-01-01', i), hrv: 40 + (i % 9), restingHR: 52 + (i % 5), sleepSecs: 25000 + (i % 7) * 900 })) as unknown as WellnessDay[]
    const data = { wellness: [...wellness].reverse(), activities: [] }
    for (const d of ['2024-03-01', '2025-06-15', addDaysIso('2024-01-01', 899)]) {
      expect(dayOf(data, d)).toEqual(computeDay(wellness, [], d))
    }
  })
})
