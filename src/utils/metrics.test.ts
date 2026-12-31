import { describe, expect, it } from 'vitest'
import { addDaysIso, computeDay, type DayMetrics, type WellnessDay } from './biometricsEngine'
import { healthspanUncertainty } from './healthspan'
import { dropOutliers, hrvMethod, hrvTrend } from './hrv'
import { insights } from './insights'
import { baselineQuality, qualityInfo, worst } from './quality'
import { formScore, levelOf, readiness } from './readiness'

const END = '2026-12-20'
const w = (date: string, p: Partial<WellnessDay> = {}): WellnessDay => ({
  date, hrv: null, hrvSDNN: null, restingHR: null, sleepSecs: null, sleepScore: null, respiration: null, spO2: null,
  ctl: null, atl: null, weight: null, vo2max: null, steps: null, bodyFat: null, ...p,
})
/** n Tage bis END, Wert je Tag aus f(i), i = 0 ist der älteste */
const days = (n: number, f: (i: number) => Partial<WellnessDay>) => Array.from({ length: n }, (_, i) => w(addDaysIso(END, i - n + 1), f(i)))

describe('Datenqualität', () => {
  it('Baseline-Stufen nach Anzahl Tage', () => {
    expect(baselineQuality(2)).toBe('insufficient')
    expect(baselineQuality(10)).toBe('limited')
    expect(baselineQuality(18)).toBe('medium')
    expect(baselineQuality(25)).toBe('high')
  })
  it('schlechteste Stufe gewinnt, Gründe nur für nicht-hohe', () => {
    expect(worst('high', 'limited', 'medium')).toBe('limited')
    expect(qualityInfo([['high', 'a'], ['medium', 'b']])).toEqual({ level: 'medium', reasons: ['b'] })
  })
})

describe('HRV', () => {
  it('rMSSD hat Vorrang, SDNN wird nie beigemischt', () => {
    expect(hrvMethod([w('a', { hrvSDNN: 60 }), w('b', { hrv: 40 })])).toBe('rmssd')
    expect(hrvMethod([w('a', { hrvSDNN: 60 })])).toBe('sdnn')
    expect(hrvMethod([w('a')])).toBeNull()
    // heute nur SDNN, Fenster mit rMSSD → kein HRV-Wert heute
    const d = days(20, (i) => (i === 19 ? { hrvSDNN: 90, restingHR: 55 } : { hrv: 40 + (i % 3), restingHR: 55 }))
    const m = computeDay(d, [], END)
    expect(m.hrvMethod).toBe('rmssd')
    expect(m.hrv).toBeNull()
    expect(m.quality.recovery.level).toBe('limited')
  })
  it('Ausreißer werden entfernt', () => {
    expect(dropOutliers([40, 41, 42, 39, 40, 41, 200])).not.toContain(200)
    expect(dropOutliers([1, 2, 300])).toEqual([1, 2, 300]) // zu wenig Werte
  })
  it('MAD = 0: einzelner Ausreißer fällt weg, kleine Schwankung bleibt', () => {
    expect(dropOutliers([40, 40, 40, 40, 40, 40, 90])).not.toContain(90)
    expect(dropOutliers([55, 55, 55, 55, 55, 56, 54])).toHaveLength(7)
  })
  it('fast gleiche Messwerte: Messrauschen ist kein Trend', () => {
    const t = hrvTrend(days(37, (i) => ({ hrv: i < 30 ? 50 : 49.5 })), END)!
    expect(t.status).toBe('normal')
    expect(t.low).toBeCloseTo(50 * Math.exp(-0.025), 5)
  })
  it('Trend unter Normalbereich bei 7 Tagen tiefer HRV', () => {
    const d = days(37, (i) => ({ hrv: i < 30 ? 50 + (i % 5) - 2 : 38 }))
    const t = hrvTrend(d, END)!
    expect(t.status).toBe('below')
    expect(t.avg7).toBeCloseTo(38, 5)
    expect(t.low).toBeLessThan(50)
  })
  it('kein Trend bei zu wenig Messungen', () => {
    expect(hrvTrend(days(10, () => ({ hrv: 40 })), END)).toBeNull()
  })
})

describe('Recovery-Faktoren', () => {
  it('Beiträge summieren sich zum Gesamt-z, Gewichte zu 1', () => {
    const d = days(25, (i) => ({ hrv: 40 + (i % 4), restingHR: 55 + (i % 3), sleepSecs: 7.5 * 3600 }))
    d[24] = { ...d[24], hrv: 50, restingHR: 52 }
    const m = computeDay(d, [], END)
    expect(m.factors.map((f) => f.key)).toEqual(['hrv', 'rhr', 'sleep'])
    expect(m.factors.reduce((s, f) => s + f.weight, 0)).toBeCloseTo(1, 9)
    expect(m.factors[0].contribution).toBeGreaterThan(0)
    expect(m.quality.recovery.level).toBe('high')
  })
  it('ohne Daten: keine Recovery, Qualität zu wenig', () => {
    const m = computeDay([], [], END)
    expect(m.recovery).toBeNull()
    expect(m.quality.recovery.level).toBe('insufficient')
    expect(m.quality.sleep.level).toBe('insufficient')
  })
})

describe('Trainingsbereitschaft', () => {
  const base = { recoveryQuality: 'high' as const, hrvStatus: 'normal' as const, ctl: 50, atl: 50 }
  it('Teilwerte', () => {
    expect(formScore(50, 50)).toBe(60)
    expect(formScore(50, 65)).toBe(0) // −30 %
    expect(formScore(10, 8)).toBeCloseTo(86.67, 1) // klein: in % von 15
  })
  it('Stufen', () => {
    expect([levelOf(80), levelOf(60), levelOf(40), levelOf(10)]).toEqual(['high', 'normal', 'reduced', 'rest'])
  })
  it('Referenzfall: grüne Erholung, neutrale Form → normal', () => {
    const r = readiness({ ...base, recovery: 70 })!
    // 0,65·70 + 0,35·60 = 66,5
    expect(r.score).toBe(67)
    expect(r.level).toBe('normal')
    expect(r.parts.reduce((s, p) => s + p.weight, 0)).toBeCloseTo(1, 9)
  })
  it('rote Erholung nie intensiv, auch bei super Form', () => {
    const r = readiness({ ...base, recovery: 30, atl: 20, hrvStatus: 'above' })!
    expect(r.level === 'reduced' || r.level === 'rest').toBe(true)
  })
  it('HRV-Trend unter Normal und gelbe Erholung → höchstens reduziert', () => {
    expect(readiness({ ...base, recovery: 60, atl: 30, hrvStatus: 'below' })!.level).toBe('reduced')
  })
  it('ohne Erholung nicht bestimmbar; ohne CTL eingeschränkt', () => {
    expect(readiness({ ...base, recovery: null })).toBeNull()
    expect(readiness({ ...base, recovery: 70, ctl: null })!.quality.level).toBe('limited')
  })
})

describe('Fitness-Alter-Spanne', () => {
  it('Spanne wächst bei wenig Daten und geschätzter VO2max', () => {
    expect(healthspanUncertainty({ confidence: 1, status: 'OK' }, true)).toEqual({ spread: 1, quality: 'high' })
    expect(healthspanUncertainty({ confidence: 0.1, status: 'INSUFFICIENT_DATA' }, false)).toEqual({ spread: 6.1, quality: 'insufficient' })
  })
})

describe('Hinweise', () => {
  const dm = (date: string, p: Partial<DayMetrics>): DayMetrics => ({ date, sleepPct: 95, rhrZ: 0, hrvTrend: null, ...p }) as DayMetrics
  it('drei kurze Nächte und erhöhter Ruhepuls', () => {
    const s = [0, 1, 2, 3].map((i) => dm(addDaysIso(END, i - 3), { sleepPct: i ? 70 : 95, rhrZ: i ? -1.5 : 0 }))
    const ids = insights(s, []).map((i) => i.id)
    expect(ids).toContain('sleep-short')
    expect(ids).toContain('rhr-up')
  })
  it('HRV unter Normal bei steigender Last', () => {
    const s = [0, 1, 2, 3].map((i) => dm(addDaysIso(END, i - 3), { hrvTrend: i === 3 ? ({ status: 'below' } as DayMetrics['hrvTrend']) : null }))
    const wl = [w(addDaysIso(END, -3), { atl: 20 }), w(END, { atl: 30 })]
    expect(insights(s, wl)[0]).toMatchObject({ id: 'hrv-load', title: 'HRV sinkt, Belastung steigt' })
  })
  it('keine Hinweise ohne Auffälligkeit', () => {
    expect(insights([dm(END, {})], [])).toEqual([])
  })
})
