import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { addDaysIso } from './biometricsEngine'
import { patterns } from './patterns'
import { CHALLENGES, evalChallenge } from './challenges'

const row = (i: number, p: Partial<DailyRow>): DailyRow => ({ date: addDaysIso('2026-01-05', i), recovery: 60, hrv: 50, rhr: 50, sleepH: 7.5, sleepPct: null, sleepScore: null, strain: 0, load: 0, steps: null, weight: null, ctl: null, atl: null, tsb: null, ...p })

describe('patterns', () => {
  it('kurze Nächte senken Erholung', () => {
    const rows = Array.from({ length: 60 }, (_, i) => (i % 2 ? row(i, { sleepH: 6, recovery: 45 }) : row(i, { sleepH: 8, recovery: 70 })))
    expect(patterns(rows, []).some((p) => p.key === 'sleep')).toBe(true)
  })
})
describe('challenges', () => {
  it('Schlaf-Challenge zählt Nächte', () => {
    const rows = Array.from({ length: 10 }, (_, i) => row(i, { sleepH: i < 6 ? 8 : 6 }))
    const s = evalChallenge(CHALLENGES[0], '2026-01-05', addDaysIso('2026-01-05', 9), rows, [], 8)
    expect(s.value).toBe(6)
    expect(s.daysLeft).toBe(20)
  })
})
