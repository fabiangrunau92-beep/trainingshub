import { describe, expect, it } from 'vitest'
import type { Activity } from '../utils/biometricsEngine'
import { calDays, calSum, monthOf, monthStart, weekOf } from './calendar'
import type { PlanDay, Planned } from './weekPlan'

const act = (date: string, type = 'Ride', min = 60) => ({ id: date + type, date, type, durationSec: min * 60, distanceM: 20000 }) as Activity
const plan = (date: string, kind: PlanDay['kind'], minutes = 45) => ({ date, kind, sport: kind === 'rest' ? null : 'ride', minutes }) as PlanDay
const was = (kind: Planned['kind']): Planned => ({ kind, sport: kind === 'rest' ? null : 'run', minutes: 30, title: '', load: 20 })

describe('Trainingskalender', () => {
  it('Woche beginnt am Montag, auch über den Jahreswechsel', () => {
    expect(weekOf('2027-01-01')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
    expect(weekOf('2027-01-03')[0]).toBe('2026-12-28')
    expect(monthOf('2028-02-10')).toHaveLength(29)
    expect([monthStart('2027-01-31', 1), monthStart('2027-01-05', -1)]).toEqual(['2027-02-01', '2026-12-01'])
  })
  it('unterscheidet erledigt, ausgefallen, verschoben, frei, geplant und offen', () => {
    const d = calDays(weekOf('2027-01-01'), {
      day: '2027-01-01',
      acts: [act('2026-12-28'), act('2026-12-28', 'WeightTraining', 20)],
      plan: [plan('2027-01-01', 'easy'), plan('2027-01-02', 'rest')],
      planned: { '2026-12-28': was('easy'), '2026-12-29': was('easy'), '2026-12-30': was('easy'), '2026-12-31': was('rest') },
      edits: [{ day: '2026-12-30', a: 'move', to: '2027-01-01', at: 1, sport: 'run' }],
    })
    expect(d.map((x) => x.state)).toEqual(['done', 'missed', 'moved', 'rest', 'planned', 'rest', 'open'])
    expect(d[0]).toMatchObject({ sport: 'ride', minutes: 80 })
    expect(calSum(d)).toMatchObject({ done: 2, planned: 1, doneMin: 80, planMin: 45, pct: 64, rideKm: 20, runKm: 0 })
  })
  it('Stabi steht in der Liste, hakt aber keine Einheit ab', () => {
    const [d] = calDays(['2026-12-29'], { day: '2027-01-01', acts: [act('2026-12-29', 'Stability', 15)], plan: [], planned: { '2026-12-29': was('easy') }, edits: [] })
    expect(d).toMatchObject({ state: 'missed', minutes: 30 })
    expect(d.acts).toHaveLength(1)
  })
  it('krank und Urlaub stehen im Kalender und gelten nicht als ausgefallen', () => {
    const base = { day: '2027-01-01', acts: [], plan: [{ ...plan('2027-01-01', 'rest'), why: 'sick' } as PlanDay], planned: { '2026-12-31': was('easy'), '2026-12-29': was('easy') }, edits: [] }
    const d = calDays(weekOf('2027-01-01'), { ...base, phase: { kind: 'sick', since: '2026-12-30' } as never })
    expect(d.map((x) => [x.state, x.off])).toEqual([['none', null], ['missed', null], ['rest', 'sick'], ['rest', 'sick'], ['rest', 'sick'], ['open', null], ['open', null]])
    const after = calDays(['2026-12-29', '2026-12-30', '2026-12-31'], { ...base, plan: [], sick: { end: '2026-12-31', days: 2 } })
    expect(after.map((x) => x.off)).toEqual(['sick', 'sick', null])
  })
  it('ohne gespeicherten Plan gilt ein leerer Tag nicht als ausgefallen', () => {
    expect(calDays(['2026-12-20'], { day: '2027-01-01', acts: [], plan: [], planned: {}, edits: [] })[0].state).toBe('none')
    expect(calSum([]).pct).toBeNull()
  })
  it('zeigt jede Einheit von selbst, auch kurze und andere Sportarten, aber keine Arbeitswege', () => {
    const one = (acts: Activity[], p: PlanDay[] = []) => calDays(['2027-01-01'], { day: '2027-01-01', acts, plan: p, planned: {}, edits: [] })[0]
    expect(one([act('2027-01-01', 'Run', 12)])).toMatchObject({ state: 'done', sport: 'run', minutes: 12 })
    expect(one([act('2027-01-01', 'Swim', 40)])).toMatchObject({ state: 'done', sport: 'other', minutes: 40 })
    expect(one([{ ...act('2027-01-01', 'Walk', 40), commute: true }]).state).toBe('open')
    // steht heute noch etwas an, erledigt es kein Spaziergang, ein Training schon
    expect(one([act('2027-01-01', 'Walk', 40)], [plan('2027-01-01', 'easy')]).state).toBe('planned')
    expect(one([act('2027-01-01', 'Run', 30)], [plan('2027-01-01', 'easy')]).state).toBe('done')
  })
  it('schätzt die Härte bei Kraft aus der Last, aber nie ohne Vergleich oder bei Pulsausfall', () => {
    const str = (d: string, load: number, o = {}) => ({ ...act(d, 'WeightTraining', 45), load, ...o }) as Activity
    const past = [1, 5, 9, 13, 17].map((n) => str(`2026-12-${String(n).padStart(2, '0')}`, 30))
    const lv = (a: Activity, l = past) => calDays([a.date], { day: '2027-01-01', acts: [...l, a], plan: [], planned: {}, edits: [] })[0].level
    expect([lv(str('2026-12-30', 45)), lv(str('2026-12-30', 30)), lv(str('2026-12-30', 20))]).toEqual(['hard', 'mid', 'easy'])
    expect(lv(str('2026-12-30', 45), past.slice(2))).toBeNull()
    expect(lv(str('2026-12-30', 45, { hrIssue: 'Puls ausgefallen' }))).toBeNull()
  })
})
