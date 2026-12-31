import { describe, expect, it } from 'vitest'
import type { Activity, WellnessDay } from './biometricsEngine'
import { yearAgo, yearsBefore, yearVerdict } from './yearAgo'

const A = (date: string, sec: number, km = 10) => ({ id: date + sec, date, start: date + 'T10:00', type: 'Run', name: '', durationSec: sec, distanceM: km * 1000 }) as Activity
const W = (date: string, ctl: number, eftp?: number) => ({ date, ctl, eftp: eftp ?? null }) as WellnessDay

describe('Heute vor einem Jahr', () => {
  it('Schalttag', () => {
    expect(yearsBefore('2028-02-29', 1)).toBe('2027-02-28')
    expect(yearsBefore('2028-02-29', 4)).toBe('2024-02-29')
  })
  const acts = [A('2022-12-26', 100), A('2023-12-26', 1000), A('2023-12-26', 3000), A('2025-01-02', 60, 5), A('2025-12-20', 3600), A('2025-12-26', 1800), A('2026-12-19', 999), A('2026-12-25', 600, 3)]
  const y = yearAgo(acts, [W('2025-10-01', 1, 250), W('2025-12-25', 40), W('2026-12-26', 28, 210)], '2026-12-26')!
  it('Tag, Woche, Jahr', () => {
    expect(y.acts).toHaveLength(1)
    expect(y.then).toEqual({ ctl: 40, eftp: null, sec: 5400, km: 25 })
    expect(y.now).toEqual({ ctl: 28, eftp: 210, sec: 600, km: 13 })
  })
  it('frühere Jahre: neueste zuerst, längste Einheit', () => expect(y.earlier.map((a) => a.id)).toEqual(['2023-12-263000', '2022-12-26100']))
  it('Urteil', () => {
    expect(yearVerdict(y)).toContain('weniger')
    expect(yearVerdict({ ...y, now: { ...y.now, ctl: 42 } })).toContain('ungefähr')
  })
  it('keine Daten von damals', () => expect(yearAgo([A('2026-01-05', 60)], [], '2026-12-26')).toBeNull())
})
