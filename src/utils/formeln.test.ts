import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { withRunEf } from './hrQuality'
import { clockS, paceS } from './predict'
import { clock } from './records'
import { autoRest, closedDays, ewmaAcwr } from './science'
import { suggest } from './suggest'

describe('Formelprüfung 25.12.', () => {
  it('Zeiten runden nie auf :60', () => {
    expect(paceS(299.7)).toBe('5:00')
    expect(clockS(3599.6)).toBe('1:00:00')
    expect(clock(119.8)).toBe('2:00')
  })
  it('laufender Tag ohne Last senkt die Quote nicht', () => {
    const past = Array.from({ length: 40 }, (_, i) => ({ date: `d${i}`, load: i > 34 ? 60 : 10 }))
    const morning = [...past, { date: 'heute', load: 0 }]
    expect(ewmaAcwr(closedDays(morning, 'heute'))).toEqual(ewmaAcwr(past.map((x) => x.load)))
    expect(closedDays(morning, 'morgen')).toHaveLength(41)
    expect(closedDays([...past, { date: 'heute', load: 5 }], 'heute')).toHaveLength(41)
  })
  it('kurze Fußwege sind keine Trainingstage', () => {
    const o = { zone: 'sweet' as const, tsb: 0, readiness: 70 }
    expect(autoRest({ ...o, daily: [50, 50, 50, 5, 50, 50, 50, 0] })).toMatchObject({ rest: false, streak: 3 })
  })
  it('Lauf-Effizienz = Meter pro Herzschlag', () => {
    const a = (o: Partial<Activity>) => ({ type: 'Run', avgSpeed: 3, avgHr: 150, ef: null, hrIssue: null, ...o }) as Activity
    expect(withRunEf([a({})])[0].ef).toBeCloseTo(1.2)
    expect(withRunEf([a({ avgHr: null })])[0].ef).toBeNull()
    expect(withRunEf([a({ type: 'Ride', ef: 1.5 })])[0].ef).toBe(1.5)
  })
  it('Vorschlag nie kürzer als seine Bausteine', () => {
    for (const sport of ['run', 'ride'] as const)
      for (const level of ['high', 'normal'] as const) {
        const s = suggest({ level, score: 80, tsb: 0, ctl: 10, sport, hardDaysAgo: null })
        let sum = 0
        let rep = 1
        for (const l of s.steps.split('\n')) {
          const x = l.match(/^(\d+)x$/)
          if (x) rep = +x[1]
          else if (!l) rep = 1
          else sum += rep * +l.match(/- (\d+)m/)![1]
        }
        expect(s.minutes).toBe(sum)
      }
  })
})
