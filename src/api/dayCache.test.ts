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
  it('nimmt den Normalbereich nur aus der jetzigen Uhr', () => {
    // alte Uhr: Schlafwert vorhanden, Ruhepuls 60; neue Uhr ab Tag 40: kein Schlafwert, Ruhepuls 52
    const mk = (n: number) => Array.from({ length: 40 + n }, (_, i) => ({ date: addDaysIso('2026-01-01', i), hrv: i < 40 ? 60 + (i % 3) : 38 + (i % 3), restingHR: i < 40 ? 60 + (i % 3) : 52 + (i % 2), sleepSecs: 27000, sleepScore: i < 40 ? 80 : null })) as unknown as WellnessDay[]
    const m = dayOf({ wellness: mk(12), activities: [] }, addDaysIso('2026-01-01', 51))
    expect(m.rhrBase!.mean).toBeLessThan(54)
    expect(m.hrvBase!.mean).toBeLessThan(41)
    // am zweiten Tag der neuen Uhr gibt es noch keinen eigenen Normalbereich: lieber keine Erholung als eine falsche
    const d2 = dayOf({ wellness: mk(3), activities: [] }, addDaysIso('2026-01-01', 41))
    expect(d2.recovery).toBeNull()
    expect(d2.quality.recovery.reasons[0]).toContain('Neue Uhr')
  })
  it('andere Uhr ohne Pause und mit denselben Werten: erst eingeschränkt, dann eigener Normalbereich', () => {
    const mk = (n: number) => Array.from({ length: 30 + n }, (_, i) => ({ date: addDaysIso('2026-09-01', i), hrv: (i < 30 ? 40 : 60) + (i % 5) * 2 - 4, restingHR: (i < 30 ? 55 : 50) + (i % 3) - 1, sleepSecs: 28000 })) as unknown as WellnessDay[]
    const at = (n: number) => dayOf({ wellness: mk(n), activities: [] }, addDaysIso('2026-09-01', 29 + n))
    expect(at(5).quality.recovery.level).toBe('limited')
    expect(at(5).quality.recovery.reasons[0]).toContain('an mehreren Tagen')
    expect(at(12).recovery!).toBeLessThan(80)
    expect(at(12).hrvBase!.mean).toBeGreaterThan(55)
    // im Rückblick gelten schon die ersten Tage als neue Uhr
    expect(dayOf({ wellness: mk(12), activities: [] }, addDaysIso('2026-09-01', 31)).recovery).toBeNull()
  })
})
