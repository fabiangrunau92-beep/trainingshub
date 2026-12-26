import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { airShare, lastIndoor, ownRides, rideKmh, rideWatts, runCost, treadmill } from './indoor'

describe('Laufband', () => {
  it('Kosten nach Minetti: 3,6 J/kg/m flach, rund 6 bei 10 %', () => {
    expect(runCost(0)).toBe(3.6)
    expect(runCost(0.1)).toBeCloseTo(5.97, 1)
  })
  it('ohne Steigung ist es draußen etwas langsamer, mit passender Steigung gleich', () => {
    const r = treadmill(12, 0, 80)
    expect(r.flat).toBeLessThan(12)
    expect(r.flat).toBeGreaterThan(11.6)
    expect(treadmill(12, r.matchGrade, 80).flat).toBeCloseTo(12, 1)
  })
  it('1 % passt bei schnellem Tempo, darunter reicht weniger (Jones & Doust 1996)', () => {
    expect(treadmill(18, 0, 70).matchGrade).toBeGreaterThan(0.7)
    expect(treadmill(18, 0, 70).matchGrade).toBeLessThan(1.3)
    expect(treadmill(10, 0, 70).matchGrade).toBeLessThan(0.5)
  })
  it('Luftanteil: 6,13 % je 1 % Körpergewicht', () => {
    expect(airShare(5, 60)).toBeCloseTo((6.13 * ((0.24 * 25) / (60 * 9.81)) * 100) / 100, 5)
  })
  it('am gleichen Berg draußen kaum langsamer', () => {
    const r = treadmill(10, 5, 80)
    expect(r.hill).toBeLessThan(10)
    expect(r.hill).toBeGreaterThan(9.8)
    expect(r.flat).toBeGreaterThan(12)
  })
})

describe('Rolle', () => {
  const c = { kg: 86, cda: 0.32 }
  it('200 W auf flacher Straße: 33 bis 34 km/h, Hin- und Rückrechnung stimmen', () => {
    const v = rideKmh(200, c)
    expect(v).toBeGreaterThan(33)
    expect(v).toBeLessThan(34)
    expect(rideWatts(v / 3.6, c)).toBeCloseTo(200, 3)
  })
  it('Handrechnung bei 36 km/h: (4,218 + 19,2) N · 10 m/s / 0,975', () => {
    expect(rideWatts(10, c)).toBeCloseTo(((86 * 9.81 * 0.005 + 19.2) * 10) / 0.975, 6)
  })
  it('Gegenwind und Anstieg bremsen, Aero-Haltung hilft', () => {
    expect(rideKmh(200, { ...c, windKmh: 15 })).toBeLessThan(rideKmh(200, c) - 5)
    expect(rideKmh(200, { ...c, gradePct: 8 })).toBeLessThan(11)
    expect(rideKmh(200, { ...c, cda: 0.27 })).toBeGreaterThan(rideKmh(200, c))
  })
})

describe('eigene Einheiten', () => {
  const ride = (d: number, w: number, kmh: number, indoor?: boolean) => ({ type: 'Ride', date: `2026-12-${d}`, start: `2026-12-${d}T10:00:00`, avgWatts: w, avgSpeed: kmh / 3.6, distanceM: 30000, indoor }) as Activity
  it('vergleicht nur Fahrten, die sicher draußen waren und ähnlich viel Watt hatten', () => {
    const a = [ride(10, 150, 27, false), ride(11, 155, 28, false), ride(12, 145, 26, false), ride(13, 220, 34, false), ride(14, 150, 40, true), ride(15, 150, 40)]
    expect(ownRides(a, 150, '2026-12-26')).toEqual({ n: 3, kmh: expect.closeTo(27, 5) })
    expect(ownRides(a.slice(0, 2), 150, '2026-12-26')).toBeNull()
    expect(lastIndoor(a, 'ride', '2026-12-26')?.date).toBe('2026-12-14')
  })
})
