import { describe, expect, it } from 'vitest'
import { trainingEffect } from './effect'
import type { Activity } from './biometricsEngine'

const day = (n: number) => new Date(Date.UTC(2026, 11, 24) - n * 86400000).toISOString().slice(0, 10)
const ride = (n: number, ef: number): Activity => ({ id: 'r' + n, date: day(n), start: day(n), type: 'Ride', name: '', durationSec: 3000, ef, avgHr: 140 }) as Activity

describe('Wirkt dein Training?', () => {
  it('erkennt Stillstand: mehr Belastung, gleiche Effizienz', () => {
    const acts = [1, 5, 9, 13, 20, 30, 34, 38, 42, 50].map((n) => ride(n, 1.15))
    const well = [{ date: day(56), ctl: 30 }, { date: day(28), ctl: 30 }, { date: day(0), ctl: 38 }] as never
    const r = trainingEffect(acts, well, day(0), 4)
    expect(r.ctlChange).toBe(8)
    expect(r.rows[0].group).toBe('rideOut')
    expect(r.verdict).toBe('stillstand')
  })
  it('erkennt Wirkung', () => {
    const acts = [...[30, 34, 38, 42].map((n) => ride(n, 1.1)), ...[1, 5, 9, 13].map((n) => ride(n, 1.2))]
    const well = [{ date: day(28), ctl: 30 }, { date: day(0), ctl: 36 }] as never
    expect(trainingEffect(acts, well, day(0), 4).verdict).toBe('wirkt')
  })
  it('Unterschied kleiner als die Streuung → offen', () => {
    const ef = [1, 1.3, 1.05, 1.2], up = [1.04, 1.33, 1.1, 1.24]
    const acts = [...[30, 34, 38, 42].map((n, i) => ride(n, ef[i])), ...[1, 5, 9, 13].map((n, i) => ride(n, up[i]))]
    const well = [{ date: day(28), ctl: 30 }, { date: day(0), ctl: 36 }] as never
    expect(trainingEffect(acts, well, day(0), 4).verdict).toBe('offen')
  })
  it('zu wenig Einheiten → kein Urteil', () => {
    expect(trainingEffect([ride(1, 1.2)], [], day(0), 4).verdict).toBeNull()
  })
})
