import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { drivers, pearson, percentileOfLast, periodCompare } from './drivers'

const row = (i: number, load: number, rec: number): DailyRow => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, recovery: rec, hrv: null, rhr: null, sleepH: 7, sleepPct: null, sleepScore: null, strain: 0, load, steps: null, weight: null, ctl: null, atl: null, tsb: null })

describe('drivers', () => {
  it('pearson', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1)
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1)
  })
  it('harte Vortage senken Erholung', () => {
    const loads = Array.from({ length: 30 }, (_, i) => (i % 3 === 0 ? 150 : i % 3 === 1 ? 40 : 0))
    const rows = loads.map((l, i) => row(i, l, i ? 80 - loads[i - 1] / 5 : 80))
    const d = drivers(rows, (r) => r.recovery).find((x) => x.key === 'load')!
    expect(d.diff).toBeCloseTo(-30, 0)
    expect(d.r).toBeLessThan(-0.9)
  })
  it('Zeitraumvergleich und Perzentil', () => {
    const rows = Array.from({ length: 20 }, (_, i) => row(i, 0, i < 10 ? 50 : 70))
    expect(periodCompare(rows, (r) => r.recovery, 10)).toEqual({ now: 70, prev: 50 })
    expect(percentileOfLast(rows, (r) => r.recovery)).toBe(53)
  })
})
