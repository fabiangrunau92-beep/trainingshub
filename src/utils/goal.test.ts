import { describe, expect, it } from 'vitest'
import { planGoal, planVolume, planWeight } from './goal'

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
  it('letzte Woche, Renntag und danach: kein Rat zu mehr Training', () => {
    expect(planGoal('m', '2026-02-01', '2026-01-28', 40, 40).status).toBe('taper')
    expect(planGoal('m', '2026-01-28', '2026-01-28', 40, 40).text).toBe('Heute ist es so weit.')
    expect(planGoal('m', '2026-01-27', '2026-01-28', 40, 40).status).toBe('over')
    expect(planVolume(1000, '2026-01-27', '2026-01-28', 640, 80).text).toBe('Termin vorbei, 640 von 1.000 km geschafft.')
  })
  it('Zielgewicht: unter dem Ziel ist erreicht, nicht „zunehmen“', () => {
    expect(planWeight(78.9, 80, '2026-06-01', '2026-01-28', 85).text).toBe('Zielgewicht erreicht.')
    expect(planWeight(83, 80, '2026-06-01', '2026-01-28', 85).rate).toBeLessThan(0)
    expect(planWeight(83, 80, '2026-01-20', '2026-01-28', 85).text).toBe('Termin vorbei, es fehlen noch 3,0 kg.')
  })
})
