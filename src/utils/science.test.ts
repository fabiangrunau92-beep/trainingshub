import { describe, expect, it } from 'vitest'
import { autoRest, caffeineAt, carbsPerHour, changes, criticalSpeed, durability, ewmaAcwr, heatPenaltyPct, lastCoffeeBefore } from './science'

describe('science', () => {
  it('EWMA-ACWR: konstante Last ≈ 1, Spitze > 1,3', () => {
    expect(ewmaAcwr(Array(40).fill(50))!.ratio).toBeCloseTo(1, 1)
    const spike = [...Array(33).fill(40), ...Array(7).fill(120)]
    expect(ewmaAcwr(spike)!.zone).toBe('danger')
    // Wiedereinstieg nach Pause: Quote über 2, aber nur 131 Last in 7 Tagen
    expect(ewmaAcwr([...Array(53).fill(0), 26, 0, 0, 0, 38, 24, 43])).toMatchObject({ zone: 'restart' })
    expect(ewmaAcwr(Array(10).fill(50))).toBeNull()
  })
  it('Koffein: Peak ~45 min, Halbwertszeit 5 h', () => {
    const d = [{ t: 0, mg: 100 }]
    const peak = caffeineAt(d, 0.75 * 3600000)
    expect(peak).toBeGreaterThan(85)
    expect(caffeineAt(d, 5.75 * 3600000) / peak).toBeCloseTo(0.5, 1)
    const bed = 22 * 3600000
    const last = lastCoffeeBefore(bed, 80)
    expect(caffeineAt([{ t: last, mg: 80 }], bed)).toBeLessThan(52)
  })
  it('Hitze', () => {
    expect(heatPenaltyPct(12)).toBe(0)
    expect(heatPenaltyPct(25)).toBeCloseTo(3.5)
  })
  it('Critical Speed aus Bestzeiten', () => {
    // CS 4 m/s, D' 200 m
    const secs = [180, 300, 600, 1200]
    const r = criticalSpeed(secs.map((t) => 4 * t + 200), secs)!
    expect(r.cs).toBeCloseTo(4)
    expect(r.dPrime).toBeCloseTo(200)
  })
  it('Durchhaltevermögen', () => {
    const a = (date: string, dec: number) => ({ id: date, date, start: date, type: 'Ride', name: '', durationSec: 7200, distanceM: 0, load: 0, hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: null, avgHr: null, maxHr: null, kcal: null, decoupling: dec })
    const r = durability([a('2026-12-01', 3), a('2026-12-05', 4), a('2026-12-09', 9)], '2026-12-20')!
    expect(r.median).toBe(4)
    expect(r.rating).toBe('gut')
  })
  it('Verpflegung + Vergleich', () => {
    expect(carbsPerHour(180).g[1]).toBe(90)
    const c = changes([{ key: 'hrv', label: 'HRV', now: 60, prev: 50, better: 'up' }, { key: 'x', label: 'x', now: 100, prev: 101, better: 'up' }])
    expect(c).toHaveLength(1)
    expect(c[0].good).toBe(true)
  })
})

describe('autoRest', () => {
  it('ruht nach 6 Tagen am Stück', () => {
    expect(autoRest({ daily: [0, 50, 50, 50, 50, 50, 50, 0], zone: 'sweet', tsb: 0, readiness: 70 }).rest).toBe(true)
    expect(autoRest({ daily: [0, 0, 50, 50, 50, 50, 50, 0], zone: 'sweet', tsb: 0, readiness: 70 }).rest).toBe(false)
  })
  it('ruht bei tiefer Form, bei roter Ampel nur mit mäßiger Erholung', () => {
    expect(autoRest({ daily: [], zone: 'danger', tsb: 0, readiness: 50, level: 'reduced' }).rest).toBe(true)
    expect(autoRest({ daily: [], zone: 'danger', tsb: 0, readiness: 80, level: 'high' }).rest).toBe(false)
    expect(autoRest({ daily: [], zone: 'sweet', tsb: -35, readiness: 80 }).rest).toBe(true)
  })
})
