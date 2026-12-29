import { describe, expect, it } from 'vitest'
import { alertness, energyAt, energyCourse, tiredSpan } from './energyDay'
import { energy } from './fitness'

const base = { recovery: 70, strain: 8, acts: [{ start: 17 * 60, end: 18 * 60, load: 60 }], wake: 7 * 60, end: 23 * 60, sleepH: 8 }

describe('Energie im Tagesverlauf', () => {
  it('endet bei derselben Zahl wie der Energie-Akku', () => {
    expect(energyCourse(base).at(-1)!.v).toBe(energy(70, 8, 16))
    expect(energyAt({ ...base, acts: [] }, 12 * 60)).toBe(energy(70, 8, 5))
  })
  it('zieht die Einheit erst in ihrer Zeit ab und steigt nie', () => {
    expect(energyAt(base, 17 * 60)).toBe(58) // 70 − 12
    expect(energyAt(base, 18 * 60)).toBe(37) // 70 − 13,2 − 20
    const v = energyCourse(base).map((p) => p.v)
    expect(v.every((x, i) => !i || x <= v[i - 1])).toBe(true)
  })
  it('normaler Tag ohne müde Stunden, Nachtdienst ab etwa halb zwei', () => {
    expect(alertness(23 * 60, 420, 8)).toBeCloseTo(8.9, 0)
    expect(tiredSpan(energyCourse(base))).toBeNull()
    const t = tiredSpan(energyCourse({ ...base, end: 1440 + 7 * 60 }))!
    expect(t[0]).toBeGreaterThanOrEqual(1440 + 60)
    expect(t[0]).toBeLessThanOrEqual(1440 + 120)
  })
  it('kurzes Tief am frühen Morgen verdeckt die müde Nacht nicht', () => {
    const p = (l: [number, boolean][]) => l.map(([t, tired]) => ({ t, v: 50, tired }))
    expect(tiredSpan(p([[240, true], [255, true], [270, false], [1400, true], [1430, true], [1490, true]]))).toEqual([1400, 1490])
    expect(tiredSpan(p([[240, true], [270, false], [300, false]]))).toBeNull()
  })
  it('Vorschlaf schiebt die Müdigkeit hinaus', () => {
    const night = { ...base, end: 1440 + 7 * 60 }
    const a = tiredSpan(energyCourse(night))![0]
    const b = tiredSpan(energyCourse({ ...night, naps: [[1140, 1230]] }))
    expect(b == null || b[0] > a).toBe(true)
  })
  it('ohne Schlafdauer keine Aussage zur Müdigkeit', () => {
    expect(tiredSpan(energyCourse({ ...base, end: 1860, sleepH: null }))).toBeNull()
  })
})
