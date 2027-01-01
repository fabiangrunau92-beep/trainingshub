import { describe, expect, it } from 'vitest'
import { BASE_WEIGHTS, calibrate, dailyPerf, hrvEraStart, MIN_PAIRS, type Pair } from './calibrate'
import type { Activity } from './biometricsEngine'
import { sleepBefore } from './sleepOrder'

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
  it('übernimmt bei reinem Zufall höchstens in rund 5 % der Fälle', () => {
    let seed = 3
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const g = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd())
    for (const n of [30, 90]) {
      let hits = 0
      for (let q = 0; q < 300; q++) if (calibrate(Array.from({ length: n }, (_, i) => ({ date: day(i), z: { hrv: g(), rhr: g(), sleep: g() }, perf: 0.04 * g() }))).applied) hits++
      expect(hits / 300, `n = ${n}`).toBeLessThan(0.09)
    }
  })
  it('Einheit vor dem Tagschlaf gehört zum Schlaf des Vortags', () => {
    const at = (i: number, t: string) => act(i, 1.5, { start: `${day(i)}T${t}:00` })
    const night = [{ kind: 'nacht' as const, end: new Date(`${day(8)}T06:30:00`).getTime() }]
    const key = sleepBefore([{ date: day(5), endMin: 14 * 60 }], night)
    expect(key(at(5, '07:00'))).toBe(day(4))
    expect(key(at(5, '17:00'))).toBe(day(5))
    expect(key(at(6, '07:00'))).toBe(day(6))
    // nach einem Nachtdienst ohne Schlafzeiten bleibt offen, was zuerst kam
    expect(key(at(8, '07:00'))).toBeNull()
  })
  it('neue Messreihe nach langer Lücke (andere Uhr)', () => {
    const d = (s: string) => ({ date: s, hrv: 40 })
    expect(hrvEraStart([d('2026-06-01'), d('2026-07-10'), d('2026-12-13'), d('2026-12-14'), { date: '2026-12-15', hrv: null }])).toBe('2026-12-13')
  })
})
