import { describe, expect, it } from 'vitest'
import { toDetail } from '../api/intervals'
import type { Activity } from './biometricsEngine'
import { actValues } from './actValues'
import { analyseStreams } from './streamAnalysis'
import { cadenceOf, ftpGap, nextTime, workoutInsights } from './workoutInsights'

const ride = (i: number, p: Partial<Activity> = {}): Activity => ({ id: 'a' + i, date: `2026-12-${String(i).padStart(2, '0')}`, start: `2026-12-${String(i).padStart(2, '0')}T17:00:00`, type: 'VirtualRide', name: 'Rad', durationSec: 2700, distanceM: 25000, load: 43, hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: 250, eftp: 213, np: 191, avgWatts: 184, avgHr: 140, maxHr: 170, kcal: 500, avgSpeed: 9.3, ef: 1.3, ...p }) as Activity
const seq = (n: number) => Array.from({ length: n }, (_, i) => i)

describe('Trainingsanalyse', () => {
  it('ordnet die Intensität an der geschätzten Schwelle ein', () => {
    const g = ftpGap(ride(21))!
    expect(g.ifNew).toBeCloseTo(0.897, 3)
    expect(g.loadNew).toBeCloseTo(60.3, 1)
    expect(ftpGap(ride(21, { ftp: 215 }))).toBeNull()
    expect(ftpGap(ride(21, { type: 'Run' }))).toBeNull()
  })
  it('Puls-Aussetzer: warnt und wertet die Pulsdrift nicht', () => {
    const n = 2700
    const stream = analyseStreams({ time: seq(n), watts: seq(n).map(() => 180), heartrate: seq(n).map((i) => (i > 1000 && i < 1500 ? 0 : 150)) })
    const f = workoutInsights({ a: ride(21, { decoupling: 12 }), all: [], stream })
    expect(f.some((x) => x.id === 'hrbad')).toBe(true)
    expect(f.some((x) => x.id === 'drift')).toBe(false)
    expect(nextTime(f, ride(21))[0]).toMatch(/Pulsmessung/)
  })
  it('Schrittfrequenz zählt beide Beine', () => {
    expect(cadenceOf(ride(1, { type: 'Run', cadence: 79 }))).toBe(158)
    expect(cadenceOf(ride(1, { cadence: 85 }))).toBe(85)
  })
  it('erfindet nichts bei fehlenden Werten', () => {
    const bare = ride(3, { type: 'WeightTraining', load: null, np: null, avgWatts: null, avgHr: null, maxHr: null, kcal: null, avgSpeed: null, distanceM: null, ef: null, ftp: null, eftp: null })
    const txt = JSON.stringify([workoutInsights({ a: bare, all: [bare] }), actValues(bare, [bare], toDetail({}))])
    expect(txt).not.toMatch(/NaN|undefined|null W|Infinity/)
  })
  it('vergleicht Einzelwerte mit früheren Einheiten', () => {
    const all = [10, 11, 12, 13, 14].map((i) => ride(i, { avgWatts: 150 }))
    const v = actValues(ride(21), all, null).find((x) => x.label === 'Durchschnitt' && x.group === 'Leistung')!
    expect(v.show).toBe('184 W')
    expect(v.compare).toMatch(/höchste Wert der letzten 6/)
  })
})
