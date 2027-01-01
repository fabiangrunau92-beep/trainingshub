import { describe, expect, it } from 'vitest'
import type { StabiDone } from '../store/stabiStore'
import { addDaysIso } from '../utils/biometricsEngine'
import { planStab, stabWeek } from './stability'
import type { PlanDay } from './weekPlan'

const DAY = '2027-01-04' // Montag
const days = (o: Record<number, Partial<PlanDay>> = {}) => Array.from({ length: 7 }, (_, k) => ({ date: addDaysIso(DAY, k), kind: 'easy', why: 'easy', shift: null, ...o[k] }) as unknown as PlanDay)
const base = { day: DAY, done: [] as StabiDone[], per: 3, phase: null, main: 'hip' as const }
const at = (s: { days: { date: string }[] }) => s.days.map((d) => d.date.slice(8))

describe('Stabi im Wochenplan', () => {
  it('verteilt die gewünschte Zahl mit einem Tag Abstand', () => {
    for (const per of [2, 3, 4]) {
      const s = planStab({ ...base, per, days: days() })
      expect(s.days).toHaveLength(per)
      s.days.slice(1).forEach((d, i) => expect(Date.parse(d.date) - Date.parse(s.days[i].date)).toBeGreaterThanOrEqual(2 * 864e5))
    }
  })
  it('meidet den Tag vor einer harten Einheit und den nach der Dienstnacht', () => {
    expect(at(planStab({ ...base, per: 2, days: days({ 1: { kind: 'intervals' }, 3: { why: 'afternight' } }) }))).not.toContain('04')
    expect(at(planStab({ ...base, per: 2, days: days({ 1: { kind: 'intervals' }, 3: { why: 'afternight' } }) }))).not.toContain('07')
  })
  it('zählt Gemachtes mit, Abgebrochenes und Kraft nicht', () => {
    const done: StabiDone[] = [{ date: DAY, focus: 'base' }, { date: '2027-01-05', focus: 'base', part: true }, { date: '2027-01-05', focus: 'power' }]
    const s = planStab({ ...base, day: '2027-01-05', done, days: days().slice(1) })
    expect(stabWeek(s, DAY)).toBe(1)
    expect(s.days[0].date >= '2027-01-06').toBe(true)
    expect(s.days.filter((d) => d.date < '2027-01-11')).toHaveLength(2)
  })
  it('nach zweimal Becken und Fuß kommt die übrige Stabi-Routine', () => {
    expect(planStab({ ...base, days: days() }).days.map((d) => d.focus)).toEqual(['base', 'base', 'hip'])
    const s = planStab({ ...base, done: [{ date: '2026-12-30', focus: 'base' }, { date: '2027-01-02', focus: 'base' }], days: days() })
    expect(s.days.map((d) => [d.focus, d.seed])).toEqual([['hip', 0], ['base', 2], ['base', 3]])
  })
  it('plant nichts bei Krankheit und Verletzung', () => {
    for (const phase of ['sick', 'injured'] as const) expect(planStab({ ...base, phase, days: days() })).toMatchObject({ days: [], off: phase })
    for (const o of [{ ill: true }, { late: true }]) expect(at(planStab({ ...base, ...o, days: days() }))).not.toContain('04')
  })
})
