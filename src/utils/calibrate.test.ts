import { describe, expect, it } from 'vitest'
import { BASE_WEIGHTS, calibrate, dailyPerf, hrvEraStart, MIN_PAIRS, type Pair } from './calibrate'
import type { Activity } from './biometricsEngine'

const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
const act = (i: number, ef: number, extra: Partial<Activity> = {}): Activity =>
  ({ id: String(i), date: day(i), start: day(i), type: 'Ride', name: '', durationSec: 3600, distanceM: null, load: 50, hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: null, avgHr: 140, maxHr: 160, kcal: null, ef, ...extra }) as Activity

describe('Lernende Erholung', () => {
  it('Leistung relativ zum eigenen Median, ohne Puls-Ausreißer und kurze Einheiten', () => {
    const a = [act(0, 1.5), act(2, 1.5), act(4, 1.5), act(6, 1.5), act(8, 1.65), act(9, 1.2, { hrIssue: 'x' }), act(10, 1.2, { durationSec: 600 })]
    const p = dailyPerf(a)
    expect(p.size).toBe(1)
    expect(p.get(day(8))).toBeCloseTo(0.1, 5)
  })
  it('bleibt beim Standard mit zu wenig Tagen', () => {
    const ps: Pair[] = Array.from({ length: MIN_PAIRS - 1 }, (_, i) => ({ date: day(i), z: { hrv: i % 3, rhr: 0, sleep: 0 }, perf: (i % 3) * 0.01 }))
    const c = calibrate(ps)
    expect(c.applied).toBe(false)
    expect(c.weights).toEqual(BASE_WEIGHTS)
  })
  it('gewichtet den Faktor stärker, der bei dir die Leistung trifft', () => {
    const ps: Pair[] = Array.from({ length: 60 }, (_, i) => {
      const s = Math.sin(i * 1.7)
      const h = Math.cos(i * 2.3)
      return { date: day(i), z: { hrv: h, rhr: Math.sin(i * 0.9), sleep: s }, perf: s * 0.03 }
    })
    const c = calibrate(ps)
    expect(c.applied).toBe(true)
    expect(c.weights.sleep).toBeGreaterThan(BASE_WEIGHTS.sleep)
    expect(c.weights.hrv + c.weights.rhr + c.weights.sleep).toBeCloseTo(1, 5)
    expect(c.spreadMine!).toBeGreaterThan(c.spreadBase!)
  })
  it('neue Messreihe nach langer Lücke (andere Uhr)', () => {
    const d = (s: string) => ({ date: s, hrv: 40 })
    expect(hrvEraStart([d('2026-06-01'), d('2026-07-10'), d('2026-12-13'), d('2026-12-14'), { date: '2026-12-15', hrv: null }])).toBe('2026-12-13')
  })
})
