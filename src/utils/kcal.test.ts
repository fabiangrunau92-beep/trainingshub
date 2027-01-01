import { describe, expect, it } from 'vitest'
import type { Activity, WellnessDay } from './biometricsEngine'
import { bmr, kcalAvg, kcalDays, kcalRanges, trainKcal, type KcalBody } from './kcal'

const act = (p: Partial<Activity>) => ({ id: 'a', date: '2026-12-02', start: '2026-12-02T10:00:00', type: 'Ride', name: '', durationSec: 3600, distanceM: null, load: 40, kcal: null, avgWatts: null, ...p }) as Activity
const well = (date: string, p: Partial<WellnessDay> = {}) => ({ date, steps: null, weight: null, ...p }) as WellnessDay
const body: KcalBody = { weight: 70, heightCm: 170, ageOn: (d) => +d.slice(0, 4) - 1986, sex: 'M' }

describe('Kalorien', () => {
  it('Grundumsatz nach Mifflin-St Jeor', () => {
    expect(bmr(70, 170, 40, 'M')).toBe(1567.5)
    expect(bmr(70, 170, 40, 'F')).toBe(1401.5)
  })
  it('Einheit ohne Ruheanteil, Ersatzwege ohne Kalorienwert', () => {
    expect(trainKcal(act({ kcal: 600 }), 70, 2400)).toBe(500)
    expect(trainKcal(act({ avgWatts: 150 }), 70, 2400)).toBe(440)
    expect(trainKcal(act({ type: 'Run', distanceM: 10000 }), 80, 2400)).toBe(800)
    expect(trainKcal(act({ type: 'WeightTraining' }), 80, 2400)).toBe(200)
  })
  it('Alltag aus Schritten, aufgezeichnete Wege nicht doppelt', () => {
    const w = [well('2026-12-01', { weight: 80, steps: 10000 }), well('2026-12-02', { steps: 10000 })]
    const [a, b] = kcalDays(w, [act({ type: 'Walk', distanceM: 3000, kcal: null })], {}, body, '2026-12-01', '2026-12-02')
    expect(a.active).toBeCloseTo(300)
    expect(b.daily).toBeCloseTo(180)
    expect(b.train).toBeCloseTo(120)
    expect(b.active).toBeCloseTo(300)
    expect(b.total).toBeCloseTo(300 + b.passive)
  })
  it('Uhrwert gilt nur, wenn er höher ist', () => {
    const w = [well('2026-12-01', { weight: 80, steps: 10000 }), well('2026-12-02', { steps: 10000 })]
    const r = kcalDays(w, [], { '2026-12-01': { kcal: 700 }, '2026-12-02': { kcal: 100 } }, body, '2026-12-01', '2026-12-02')
    expect(r.map((d) => [Math.round(d.active!), d.watch])).toEqual([[700, true], [300, false]])
  })
  it('Tage ohne Schritte zählen nicht im Durchschnitt, heute nur bis jetzt', () => {
    const w = [well('2026-12-01', { weight: 80 }), well('2026-12-02', { steps: 10000 })]
    const r = kcalDays(w, [], {}, body, '2026-12-01', '2026-12-02', { day: '2026-12-02', part: 0.5 })
    expect(r[0].active).toBeNull()
    expect(r[1].passive).toBeCloseTo(r[0].passive / 2)
    expect(kcalAvg(r)!.n).toBe(1)
    expect(kcalRanges(r)).toEqual([7])
  })
  it('ohne Größe oder Alter keine Werte', () => {
    expect(kcalDays([], [], {}, { ...body, heightCm: null }, '2026-12-01', '2026-12-02')).toEqual([])
  })
})
