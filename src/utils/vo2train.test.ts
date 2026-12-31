import { describe, expect, it } from 'vitest'
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'
import { checkStream } from './streamAnalysis'
import { athleteRank, calibrateVo2, fromEffort, peers, points, usable, vo2Train } from './vo2train'

const ride = (date: string, np: number, hr: number, p: Partial<Activity> = {}) => ({ id: date, date, type: 'Ride', durationSec: 3600, np, avgHr: hr, ...p }) as Activity
const well = (date: string, vo2max: number | null = null) => ({ date, restingHR: 50, vo2max }) as WellnessDay
const D0 = '2026-06-01'
const days = (n: number, vo2?: (i: number) => number | null) => Array.from({ length: n }, (_, i) => well(addDaysIso(D0, i), vo2?.(i) ?? null))
const ctx = (acts: Activity[], wellness: WellnessDay[]) => ({ acts, wellness, maxHr: 190, weight: () => 75, checked: {} })

describe('VO2max aus Einheiten', () => {
  it('Formel: bei Maximalpuls = ACSM, bei halber Reserve doppelt so viel über Ruhe', () => {
    expect(fromEffort('ride', 300, 190, 75, 50, 190)).toBeCloseTo((10.8 * 300) / 75 + 7)
    expect(fromEffort('run', 3, 120, 75, 50, 190)).toBeCloseTo(36 / 0.5 + 3.5)
    expect(fromEffort('ride', 100, 90, 75, 50, 190)).toBeNull()
  })
  it('verwirft Gehen, bergige Läufe, kurze Fahrten und unplausiblen Puls', () => {
    const run = (p: Partial<Activity>) => ({ id: 'r', date: D0, type: 'Run', durationSec: 1800, avgSpeed: 2.5, avgHr: 140, cadence: 82, distanceM: 4500, elevationM: 20, ...p }) as Activity
    expect(usable(run({}))).toBe('run')
    expect(usable(run({ cadence: 55 }))).toBeNull()
    expect(usable(run({ elevationM: 200 }))).toBeNull()
    expect(usable(ride(D0, 180, 140, { durationSec: 600 }))).toBeNull()
    expect(usable(ride(D0, 180, 140, { hrIssue: 'x' }))).toBeNull()
    expect(usable(ride(D0, 180, 140, { type: 'EBikeRide' }))).toBeNull()
  })
  it('eicht auf die Uhr und braucht 3 Einheiten in 6 Wochen', () => {
    const acts = Array.from({ length: 10 }, (_, i) => ride(addDaysIso(D0, i * 2), 180, 140))
    const w = days(60, (i) => (i < 20 && i % 2 === 0 ? 50 : null))
    const p = points(ctx(acts, w))
    const cal = calibrateVo2(p, w)
    expect(cal.n).toEqual({ ride: 10, run: 0 })
    expect(cal.k.run).toBe(1)
    // kommt eine nicht geeichte Sportart dazu, gilt die weite Spanne
    const mix = [...p, { id: 'r', date: addDaysIso(D0, 19), way: 'run' as const, raw: 50 }]
    expect(vo2Train(mix, cal, addDaysIso(D0, 20))).toMatchObject({ half: 10, cal: 0 })
    expect(vo2Train(p, cal, addDaysIso(D0, 20))).toMatchObject({ n: 8, half: 5, way: 'ride' })
    // nur noch 3 Einheiten im Zeitraum: größere Spanne
    expect(vo2Train(p, cal, addDaysIso(D0, 55))).toMatchObject({ n: 3, half: 5 * Math.sqrt(8 / 3) })
    expect(vo2Train(p, cal, addDaysIso(D0, 20))!.value).toBeCloseTo(50)
    expect(vo2Train(p, cal, addDaysIso(D0, 58))).toBeNull()
    expect(calibrateVo2(p, days(60))).toEqual({ k: { ride: 1, run: 1 }, n: { ride: 0, run: 0 } })
  })
  it('einzelne Puls-Aussetzer zählen nicht, ab 60 s und 3 % ist die Einheit unbrauchbar', () => {
    const s = (bad: number) => ({ time: Array.from({ length: 1800 }, (_, i) => i), watts: Array(1800).fill(200), heartrate: Array.from({ length: 1800 }, (_, i) => (i >= 600 && i < 600 + bad ? 50 : 160)) })
    expect(checkStream(s(20), 'ride')!.hr).toBeCloseTo(160)
    expect(checkStream(s(20), 'ride')!.x).toBeCloseTo(200)
    expect(checkStream(s(300), 'ride')).toBeNull()
  })
  it('neue Einheiten zählen erst nach der Prüfung', () => {
    const c = { ...ctx([ride(D0, 180, 140)], days(1)), strictFrom: D0 }
    expect(points(c)).toHaveLength(0)
    expect(points({ ...c, checked: { [D0]: { hr: 140, x: 180 } } })).toHaveLength(1)
  })
})

describe('Vergleich', () => {
  it('Mittelwert = 50 von 100, außerhalb des Alters kein Vergleich', () => {
    expect(athleteRank(51.7, 34, 'M', 'ride')!.below).toBe(50)
    expect(athleteRank(43.7, 34, 'M', 'ride')!.below).toBe(16)
    expect(athleteRank(50, 70, 'M', 'ride')).toBeNull()
    expect(peers(42.4, 34, 'M')).toMatchObject({ below: 50, from: 30 })
    expect(peers(39.15, 34, 'M')!.below).toBe(38)
    expect(peers(20, 34, 'M')!.below).toBe(5)
    expect(peers(80, 34, 'M')!.below).toBe(95)
    expect(peers(40, 85, 'M')).toBeNull()
  })
})
