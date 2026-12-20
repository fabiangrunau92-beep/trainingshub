import { describe, expect, it } from 'vitest'
import { matches, phi, pointsOf, sleepParts, standing, vdot, type Row } from './leagues'
import { addDaysIso } from './biometricsEngine'

describe('Ligen', () => {
  it('VDOT nach Daniels: 5 km in 20:00 ≈ 49,8; 26:21 ≈ 36', () => {
    expect(vdot(5000, 1200)).toBeCloseTo(49.8, 0)
    expect(vdot(5000, 1581)).toBeGreaterThan(35)
    expect(vdot(5000, 1581)).toBeLessThan(37.5)
  })
  it('phi', () => {
    expect(phi(0)).toBeCloseTo(0.5, 3)
    expect(phi(1.96)).toBeCloseTo(0.975, 2)
  })
  it('Standing: Liga, Zone', () => {
    const s = standing([{ k: 'a', label: '', v: 0.49, w: 1, raw: '' }])!
    expect(s.name).toBe('Ambitionierter Hobbysportler')
    expect(s.zone).toBe('up')
    expect(standing([{ k: 'a', label: '', v: 0.42, w: 1, raw: '' }])!.zone).toBe('down')
    expect(standing([{ k: 'a', label: '', v: 0.95, w: 1, raw: '' }], 'sleep')!.name).toBe('Schlaf-Elite')
  })
  it('Schlaf: 8 h jede Nacht bei Ziel 8 = Spitze', () => {
    const rows: Row[] = Array.from({ length: 28 }, (_, i) => ({ date: addDaysIso('2026-12-20', -i), hrv: null, rhr: null, sleepH: 8, recovery: null, load: 0, ctl: null }))
    const s = standing(sleepParts(rows, '2026-12-20', 8))!
    expect(s.score).toBeGreaterThan(98)
  })
  it('Spieltage: Sieg/Remis/Niederlage, 3-1-0', () => {
    const sc: Record<string, number> = {}
    for (let i = 0; i < 40; i++) sc[addDaysIso('2026-12-20', -i)] = 50 + (i % 14 < 7 ? 3 : 0)
    const m = matches((d) => sc[d] ?? null, '2026-12-20', 3)
    expect(m.length).toBe(3)
    expect(pointsOf(m)).toBe(m.reduce((s, x) => s + (x.result === 'S' ? 3 : x.result === 'U' ? 1 : 0), 0))
  })
})

import { rideTime, strideLength, tanda, timeForVdot } from './predict'
describe('Prognosen', () => {
  it('VDOT 50 → 5 km ≈ 19:57, Marathon ≈ 3:10', () => {
    expect(timeForVdot(50, 5000)).toBeGreaterThan(19.5 * 60)
    expect(timeForVdot(50, 5000)).toBeLessThan(20.3 * 60)
    expect(timeForVdot(50, 42195) / 3600).toBeGreaterThan(3.05)
    expect(timeForVdot(50, 42195) / 3600).toBeLessThan(3.2)
  })
  it('Tanda: 40 km/Woche, 6:00/km → ca. 4:05', () => {
    const t = tanda(40, 360) / 3600
    expect(t).toBeGreaterThan(3.8)
    expect(t).toBeLessThan(4.3)
  })
  it('Schrittlänge: 3 m/s, 85 (Einzelbein) → 170 spm, 1,06 m', () => {
    const s = strideLength(3, 85)
    expect(s.spm).toBe(170)
    expect(s.m).toBeCloseTo(1.06, 2)
  })
  it('Rad: 250 W FTP, 75 kg: 100 km flach 2:45–3:30, mit 1000 Hm langsamer', () => {
    const f = rideTime(100000, 100, { ftp: 250, riderKg: 75 })
    const h = rideTime(100000, 1000, { ftp: 250, riderKg: 75 })
    expect(f.sec / 3600).toBeGreaterThan(2.75)
    expect(f.sec / 3600).toBeLessThan(3.5)
    expect(h.sec).toBeGreaterThan(f.sec)
  })
})
