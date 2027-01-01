import { describe, expect, it } from 'vitest'
import { stepKm, stepStats } from './stepStats'

const days = (v: (number | null)[]) => v.map((x, i) => ({ date: `2026-03-${String(i + 1).padStart(2, '0')}`, v: x }))

describe('stepStats', () => {
  it('der laufende Tag drückt weder Schnitt noch Zielquote noch Serie', () => {
    const r = stepStats(days([5000, 10000, 12000, 800]), 10000, true, '2026-03-02')
    expect(r.avg7).toBe(9000)
    expect(r.hitN).toBe(2)
    expect(r.n30).toBe(3)
    expect(r.streak).toBe(2)
    expect(r.sums).toEqual({ week: 22800, month: 27800, year: 27800 })
  })
  it('zählt den laufenden Tag in der Serie, sobald das Ziel erreicht ist; ein verpasster Tag beendet sie', () => {
    expect(stepStats(days([10000, 11000]), 10000, true, '2026-03-02').streak).toBe(2)
    expect(stepStats(days([10000, 9000]), 10000, false, '2026-03-02').streak).toBe(0)
    expect(stepStats(days([10000, null, 11000]), 10000, false, '2026-03-02').streak).toBe(1)
  })
  it('ohne Werte keine erfundenen Zahlen', () => {
    const r = stepStats(days([null, null]), 10000, false, '2026-03-02')
    expect([r.avg7, r.avg30, r.hit, r.best]).toEqual([null, null, null, null])
    expect(stepKm(1000, null)).toBeNull()
    expect(stepKm(10000, 180)).toBeCloseTo(7.45, 2)
  })
})
