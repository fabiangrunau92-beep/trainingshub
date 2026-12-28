import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { addDaysIso } from './biometricsEngine'
import { dayLimits, limitWarning, sportLimit } from './limits'

const DAY = '2026-06-30'
const act = (ago: number, type: string, km: number, min: number) => ({ id: `${type}${ago}`, date: addDaysIso(DAY, -ago), start: '', type, name: '', distanceM: km * 1000, durationSec: min * 60 }) as Activity
const ok = { pause: null }

describe('Tageslimit', () => {
  it('höchstens 10 % über dem längsten Lauf der letzten 30 Tage', () => {
    const l = sportLimit([act(10, 'Run', 5, 40), act(20, 'Run', 4, 32), act(40, 'Run', 12, 90)], DAY, 'run', ok)!
    expect(l.max).toBe(5.5)
    expect(l.maxMin).toBe(42)
    expect(l.state).toBe('ok')
  })
  it('nach langer Pause die Hälfte, ohne Läufe in 90 Tagen 2 km', () => {
    expect(sportLimit([act(45, 'Run', 5.5, 50)], DAY, 'run', ok)!.max).toBe(2.5)
    expect(sportLimit([act(120, 'Run', 10, 60)], DAY, 'run', ok)!.max).toBe(2)
  })
  it('nie gelaufen → kein Limit', () => expect(sportLimit([act(3, 'Ride', 20, 40)], DAY, 'run', ok)).toBeNull())
  it('Woche begrenzt, auch wenn die Einzelstrecke erlaubt wäre', () => {
    const l = sportLimit([act(1, 'Run', 5, 40), act(3, 'Run', 5, 40), act(5, 'Run', 5, 40)], DAY, 'run', ok)!
    expect(l.weekMax).toBeCloseTo(16.5)
    expect(l.max).toBe(1.5)
    expect(l.state).toBe('near')
    expect(limitWarning(l)).toContain('In 7 Tagen waren es')
  })
  it('warnt ab 80 % und darüber', () => {
    const p = [act(10, 'Run', 5, 40)]
    expect(sportLimit([...p, act(0, 'Run', 4.5, 36)], DAY, 'run', ok)!.state).toBe('near')
    const o = sportLimit([...p, act(0, 'Run', 7, 56)], DAY, 'run', ok)!
    expect(o.state).toBe('over')
    expect(limitWarning(o)).toContain('über deinem Limit von 5,5 km')
  })
  it('genau erreicht ist weder fast erreicht noch darüber', () => {
    const p = [act(10, 'Ride', 20, 60), act(10, 'Run', 5, 40)]
    const st = (type: 'Ride' | 'Run', km: number, min: number) => sportLimit([...p, act(0, type, km, min)], DAY, type === 'Run' ? 'run' : 'ride', ok)!
    expect(st('Ride', 20, 65).max).toBe(65)
    expect([64.4, 64.6, 65, 66, 67].map((m) => st('Ride', 20, m).state)).toEqual(['near', 'done', 'done', 'done', 'over'])
    expect([5.4, 5.47, 5.54, 5.7].map((k) => st('Run', k, 40).state)).toEqual(['near', 'done', 'done', 'over'])
    expect(limitWarning(st('Ride', 20, 65))).toBeNull()
  })
  it('die heutige Einheit hebt ihr eigenes Limit nicht an', () => expect(sportLimit([act(10, 'Run', 5, 40), act(0, 'Run', 15, 120)], DAY, 'run', ok)!.max).toBe(5.5))
  it('eine Sportart über dem Limit → die andere pausiert', () => {
    const l = dayLimits([act(10, 'Run', 5, 40), act(10, 'Ride', 20, 60), act(0, 'Run', 7, 56)], DAY, ok)
    expect(l.map((x) => x.state)).toEqual(['over', 'pause'])
  })
  it('Dienst senkt das Limit, aber nicht zusätzlich zu mäßiger Erholung', () => {
    const a = [act(10, 'Run', 10, 80)]
    const duty = { factor: 0.8, why: '6. Dienst in Folge' }
    expect(sportLimit(a, DAY, 'run', { pause: null, duty })).toMatchObject({ max: 8.5, why: '6. Dienst in Folge' })
    expect(sportLimit(a, DAY, 'run', { pause: null, duty, reduced: true })!.max).toBe(7.5)
  })
  it('Pause, Verletzung und mäßige Erholung', () => {
    const a = [act(10, 'Run', 5, 40), act(10, 'VirtualRide', 20, 60)]
    expect(sportLimit(a, DAY, 'ride', { pause: 'krank' })!.state).toBe('pause')
    expect(sportLimit(a, DAY, 'run', { pause: null, injured: true })!.max).toBe(0)
    expect(sportLimit(a, DAY, 'ride', { pause: null, injured: true })!.max).toBe(65)
    expect(sportLimit(a, DAY, 'ride', { pause: null, reduced: true })!.max).toBe(45)
  })
})
