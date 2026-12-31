import { describe, expect, it } from 'vitest'
import { addDaysIso, type Activity, type WellnessDay } from './biometricsEngine'
import { jump, lastAt, project, WEEKS, whatIfBase } from './whatIf'

const T = '2026-12-28'
const act = (i: number, o: Partial<Activity> = {}) => ({ id: `${i}`, date: addDaysIso(T, -i), type: 'Ride', durationSec: 3600, load: 50, ...o }) as Activity
const day = (i: number, ctl: number | null) => ({ date: addDaysIso(T, -i), ctl }) as WellnessDay
const days = Array.from({ length: 80 }, (_, i) => day(i, i > 60 ? 40 : 20))

describe('was wäre, wenn', () => {
  const b = whatIfBase([...[1, 5, 9, 13, 17, 21, 25, 27, 60].map((i) => act(i)), act(2, { type: 'WeightTraining', load: 90 })], days, T)!
  it('nimmt Stunden und Last aus den eigenen Einheiten, ohne Kraft', () => {
    expect(b).toMatchObject({ ctl: 20, hours: 2, perHour: 50 })
    expect(b.hold).toBeCloseTo(2.8)
    expect(b.past).toHaveLength(9)
  })
  it('Haltemenge hält, mehr hebt, nichts senkt um e^(−84/42)', () => {
    expect(project(b, b.hold)[WEEKS]).toBeCloseTo(20)
    expect(project(b, 0)[WEEKS]).toBeCloseTo(20 * Math.exp(-2))
    // 7 h · 50 / 7 = 50 je Tag
    expect(project(b, 7)[WEEKS]).toBeCloseTo(50 - 30 * Math.exp(-2))
    expect(project(b, 7)).toHaveLength(WEEKS + 1)
  })
  it('letzter Tag mit so viel Fitness und Hinweis bei großem Sprung', () => {
    expect(lastAt(days, 35, T)).toBe(addDaysIso(T, -61))
    expect(lastAt(days, 60, T)).toBeNull()
    expect(jump(b, 2.5)).toBeNull()
    expect(jump(b, 4)).toBe(100)
  })
  it('rechnet nicht mit zu wenig Einheiten', () => expect(whatIfBase([act(1)], days, T)).toBeNull())
})
