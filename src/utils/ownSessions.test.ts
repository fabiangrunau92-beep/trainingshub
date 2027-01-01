import { describe, expect, it } from 'vitest'
import { activityLoad, type Activity } from './biometricsEngine'
import { isOwn, ownActivity, ownKcal, STABI, withOwn } from './ownSessions'

const d = { date: '2027-01-04', focus: 'base' as const, start: '2027-01-04T18:00:00', sec: 900, span: 960 }
const act = (start: string, sec: number) => ({ id: 'i1', date: start.slice(0, 10), start, type: 'Workout', durationSec: sec, elapsedSec: sec }) as Activity

describe('in der App geübte Einheiten', () => {
  it('rechnet MET mal Gewicht mal Stunden', () => {
    expect(ownKcal('stabi', 80, 900)).toBe(56)
    expect(ownKcal('power', 80, 3600)).toBe(280)
  })
  it('wird zur Einheit mit Dauer, Kalorien und Last', () => {
    const a = ownActivity(d, 80)!
    expect(a).toMatchObject({ type: STABI, name: 'Becken und Fuß', durationSec: 900, elapsedSec: 960, kcal: 56 })
    expect(activityLoad(a)).toBe(6)
    expect(ownActivity({ ...d, focus: 'power' }, 80)!.type).toBe('WeightTraining')
  })
  it('erfindet ohne Gewicht keine Kalorien und zählt Altes und Versehentliches nicht', () => {
    expect(ownActivity(d, null)!.kcal).toBeNull()
    expect(ownActivity({ date: d.date, focus: 'hip' }, 80)).toBeNull()
    expect(ownActivity({ ...d, sec: 60 }, 80)).toBeNull()
  })
  it('zählt nicht doppelt, wenn die Uhr dieselbe Zeit aufnimmt', () => {
    const kg = () => 80
    expect(withOwn([act('2027-01-04T17:58:00', 1100)], [d], kg)).toHaveLength(1)
    const two = withOwn([act('2027-01-04T19:00:00', 1800)], [d], kg)
    expect(two.map(isOwn)).toEqual([true, false])
    const none = [act('2027-01-04T19:00:00', 1800)]
    expect(withOwn(none, [], kg)).toBe(none)
  })
})
