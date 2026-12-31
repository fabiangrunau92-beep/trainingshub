import { describe, expect, it } from 'vitest'
import { bearing, calmSpeed, segments, windEffect, type WindTrack } from './wind'

/** gerade Fahrt nach Norden (dir 1) oder Süden, erfundene Orte */
const ride = (v: number, secs: number, dir: 1 | -1 = 1): WindTrack => {
  const i = Array.from({ length: secs }, (_, k) => k)
  return { time: i, dist: i.map((k) => k * v), alt: i.map(() => 50), pos: i.map((k) => [10 + (dir * k * v) / 111195, 20]) }
}

describe('Wind herausrechnen', () => {
  it('Kurs stimmt', () => {
    expect(bearing([10, 20], [11, 20])).toBeCloseTo(0)
    expect(bearing([10, 20], [10, 21])).toBeCloseTo(90)
    expect(bearing([10, 20], [9, 20])).toBeCloseTo(180)
  })
  it('Gegenwind kostet, Rückenwind schenkt Zeit', () => {
    const head = windEffect(ride(7, 1800), 6, 0, 90)!
    const tail = windEffect(ride(7, 1800, -1), 6, 0, 90)!
    expect(head.sec).toBeGreaterThan(60)
    expect(head.head).toBe(100)
    expect(tail.sec).toBeLessThan(-60)
    expect(tail.head).toBe(0)
    expect(head.lo).toBeLessThan(head.sec)
    expect(head.hi).toBeGreaterThan(head.sec)
    expect(head.ratio).toBeGreaterThan(1)
  })
  it('Leistungsgleichung: ohne Wind gleiches Tempo, Seitenwind fast keine Wirkung', () => {
    expect(calmSpeed(8, 0, 90, 0)).toBeCloseTo(8, 3)
    expect(Math.abs(windEffect(ride(7, 1800), 6, 90, 90)!.sec)).toBeLessThan(2)
    expect(windEffect(ride(7, 1800), 0, 0, 90)!.sec).toBeCloseTo(0, 1)
  })
  it('Stand und steile Abfahrt bleiben unverändert', () => {
    expect(calmSpeed(1, 3, 90, 0)).toBe(1)
    expect(calmSpeed(10, 2, 90, -8)).toBe(10)
  })
  it('Lücken im GPS und kurze Strecken', () => {
    const t = ride(7, 1800)
    t.pos[500] = null
    t.dist[501] = null
    expect(segments(t).every((s) => s.ds >= 100 && s.dt > 0)).toBe(true)
    expect(windEffect(ride(7, 100), 5, 0, 90)).toBeNull()
    expect(windEffect({ time: [], dist: [], alt: [], pos: [] }, 5, 0, 90)).toBeNull()
  })
})
