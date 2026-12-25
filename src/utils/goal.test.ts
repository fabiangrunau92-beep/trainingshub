import { describe, expect, it } from 'vitest'
import { planGoal } from './goal'

describe('planGoal', () => {
  it('im Plan', () => {
    const p = planGoal('hm', '2026-04-20', '2026-01-26', 30, 26)
    expect(p.weeks).toBeCloseTo(12, 0)
    expect(p.status).toBe('ok')
  })
  it('zu steil', () => expect(planGoal('m', '2026-02-09', '2026-01-26', 30, 30).status).toBe('steep'))
  it('erreicht', () => expect(planGoal('5k', '2026-03-01', '2026-01-26', 35, 33).status).toBe('done'))
  it('„Fitness +10“ bleibt am Start verankert', () => {
    expect(planGoal('fitness', '2026-06-01', '2026-01-26', 36, 33, undefined, 30).target).toBe(40)
  })
})
