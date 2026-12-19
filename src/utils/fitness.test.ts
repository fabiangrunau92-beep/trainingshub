import { describe, expect, it } from 'vitest'
import { energy, fitnessAge, fitnessPoints, lastWeight, normVo2, vo2Estimates } from './fitness'

describe('VO2max', () => {
  it('Uhrwert hat Vorrang, sonst Median', () => {
    expect(vo2Estimates({ sex: 'M', weight: 77, ftp: 250, maxHr: 190, restingHR: 50, measured: 52 }).best).toBe(52)
    const e = vo2Estimates({ sex: 'M', weight: 75, ftp: 234, maxHr: 190, restingHR: 50, measured: null })
    expect(e.list).toHaveLength(2)
    expect(e.best).toBeCloseTo((10.8 * 300 / 75 + 7 + 15.3 * 190 / 50) / 2)
    expect(vo2Estimates({ sex: 'M', weight: null, ftp: null, maxHr: null, restingHR: null, measured: null }).best).toBeNull()
  })
})

describe('Fitness-Alter', () => {
  it('Norm interpoliert, Durchschnitt → eigenes Alter', () => {
    expect(normVo2(34, 'M').mean).toBe(49.1)
    const f = fitnessAge(49.1, 34, 'M')!
    expect(f.fitnessAge).toBe(34)
    expect(f.percentile).toBe(50)
    expect(fitnessAge(60, 34, 'M')!.fitnessAge).toBeLessThan(25)
    expect(fitnessAge(null, 34, 'M')).toBeNull()
  })
})

describe('Energie-Akku', () => {
  it('morgens = Erholung, sinkt mit Strain und Wachzeit', () => {
    expect(energy(80, 0, 0)).toBe(80)
    expect(energy(80, 10, 10)).toBe(Math.round(80 - 25 - 12))
    expect(energy(20, 21, 18)).toBe(5)
    expect(energy(null, 5, 5)).toBeNull()
  })
})

const w = (date: string, ctl: number | null, weight: number | null = null) => ({ date, ctl, weight }) as never

describe('Fitnesspunkte', () => {
  it('CTL, Tages- und Wochenänderung, Prognose ohne Training', () => {
    const days = Array.from({ length: 10 }, (_, i) => w(`2026-12-${String(10 + i).padStart(2, '0')}`, 40 + i))
    const p = fitnessPoints(days, '2026-12-19')!
    expect(p).toMatchObject({ points: 49, day: 1, week: 7, peak: 49 })
    expect(p.restIn7).toBe(Math.round(49 * Math.exp(-7 / 42)))
    expect(fitnessPoints([], '2026-12-19')).toBeNull()
  })
  it('letztes Gewicht', () => {
    expect(lastWeight([w('2026-12-01', null, 78), w('2026-12-05', null, null)], '2026-12-19')).toBe(78)
  })
})
