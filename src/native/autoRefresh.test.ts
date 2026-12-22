import { describe, expect, it } from 'vitest'
import { mergeSnap, type IntervalsData } from '../api/intervals'
import { nextRefreshMs } from './autoRefresh'

const base: IntervalsData = { wellness: [{ date: '2026-12-20', sleepSecs: 3600 } as never, { date: '2026-12-21', sleepSecs: null } as never], activities: [], fetchedAt: 1 }

describe('Hintergrund-Daten', () => {
  it('neue Tage ersetzen den Cache, ältere bleiben', () => {
    const d = mergeSnap(base, [{ id: '2026-12-21', sleepSecs: 7000 }, { id: '2026-12-22', sleepSecs: 26100 }], [], 99)
    expect(d.wellness.map((w) => [w.date, w.sleepSecs])).toEqual([['2026-12-20', 3600], ['2026-12-21', 7000], ['2026-12-22', 26100]])
    expect(d.fetchedAt).toBe(99)
  })
  it('morgens ohne Schlaf öfter, sonst halbstündlich', () => {
    const at9 = new Date(2026, 11, 22, 9)
    expect(nextRefreshMs(base, at9)).toBe(600000)
    const withSleep = { ...base, wellness: [...base.wellness, { date: '2026-12-22', sleepSecs: 1 } as never] }
    expect(nextRefreshMs(withSleep, at9)).toBe(1800000)
    expect(nextRefreshMs(base, new Date(2026, 11, 22, 18))).toBe(1800000)
  })
})
