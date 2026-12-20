import { describe, expect, it } from 'vitest'
import { sleepBank } from './sleepBank'
import { progress, rankOf, weeklyLoadFor } from './rank'
import { lnCv, slopePerWeek } from './hrv'
import { addDaysIso, type WellnessDay } from './biometricsEngine'

const wd = (date: string, p: Partial<WellnessDay> = {}): WellnessDay => ({ date, hrv: null, restingHR: null, sleepSecs: null, sleepScore: null, ...p }) as WellnessDay
const END = '2026-12-20'

describe('Schlafkonto', () => {
  it('7 h statt 8 h jede Nacht → Schuld, neueste Nacht voll gewichtet', () => {
    const days = Array.from({ length: 14 }, (_, i) => wd(addDaysIso(END, -i), { sleepSecs: 7 * 3600 }))
    const b = sleepBank(days, [], END)
    expect(b.measured).toBe(14)
    expect(b.week).toBe(-7)
    expect(b.balanceH).toBeLessThan(-7)
    expect(b.balanceH).toBeGreaterThan(-14)
    expect(b.level).toBe('hoch')
  })
  it('Überschuss max. +1 h je Nacht, fehlende Nächte zählen nicht', () => {
    const b = sleepBank([wd(END, { sleepSecs: 11 * 3600 })], [], END)
    expect(b.measured).toBe(1)
    expect(b.balanceH).toBe(1)
    expect(b.level).toBe('gut')
  })
})

describe('Status-Stufen', () => {
  it('Grenzen', () => {
    expect(rankOf(0).name).toBe('Einsteiger')
    expect(rankOf(35).name).toBe('Amateursportler')
    expect(rankOf(55).name).toBe('Ambitionierter Sportler')
    expect(rankOf(130).name).toBe('Profi')
  })
  it('Halten = 7 × CTL', () => {
    expect(weeklyLoadFor(40, 0)).toBe(280)
    expect(weeklyLoadFor(40, 2)).toBeGreaterThan(280)
  })
  it('Fortschritt und ETA', () => {
    const days = Array.from({ length: 30 }, (_, i) => wd(addDaysIso(END, -29 + i), { ctl: 25 + i * 0.3 } as Partial<WellnessDay>))
    const p = progress(days, [], END)!
    expect(p.rank.name).toBe('Amateursportler')
    expect(p.next?.name).toBe('Ambitionierter Sportler')
    expect(p.etaWeeks).toBeGreaterThan(0)
  })
})

describe('HRV-Analyse', () => {
  it('CV 0 bei konstanter HRV, Steigung', () => {
    expect(lnCv([50, 50, 50, 50, 50])).toBeCloseTo(0)
    expect(lnCv([50, 50])).toBeNull()
    expect(slopePerWeek([1, 2, 3, 4, 5, 6, 7])).toBeCloseTo(7)
  })
})
