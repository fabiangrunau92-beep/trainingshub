import { describe, expect, it } from 'vitest'
import { areaUnder, curve, type Pt } from './curve'

const nums = (d: string) => [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [+m[1], +m[2]])

describe('curve', () => {
  const p: Pt[] = [[0, 10], [10, 40], [20, 38], [30, 38], [40, 5]]
  it('geht durch jeden Messwert', () => {
    const all = nums(curve(p))
    expect([all[0], ...all.slice(1).filter((_, i) => i % 3 === 2)]).toEqual(p.map((q) => [...q]))
  })
  it('schießt nie über die Nachbarwerte hinaus', () => {
    const all = nums(curve(p)).slice(1)
    p.slice(1).forEach((q, i) => {
      const lo = Math.min(p[i][1], q[1]), hi = Math.max(p[i][1], q[1])
      for (const [, y] of all.slice(i * 3, i * 3 + 3)) {
        expect(y).toBeGreaterThanOrEqual(lo - 0.02)
        expect(y).toBeLessThanOrEqual(hi + 0.02)
      }
    })
  })
  it('kommt mit wenigen Punkten zurecht', () => {
    expect(curve([])).toBe('')
    expect(curve([[1, 2]])).toBe('M1,2')
    expect(curve([[1, 2], [3, 4]])).toBe('M1,2L3,4')
    expect(areaUnder([[1, 2]], 10)).toBe('')
  })
})
