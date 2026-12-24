import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { compareActivity, similarActivities } from './actCompare'

const act = (i: number, speed: number, ef: number): Activity => ({ id: 'a' + i, date: `2026-01-${String(i + 1).padStart(2, '0')}`, start: `2026-01-${String(i + 1).padStart(2, '0')}T08:00`, type: 'Run', name: '', durationSec: 1800, distanceM: speed * 1800, load: 40, hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: null, avgHr: 150, maxHr: null, kcal: null, avgSpeed: speed, ef })

describe('compareActivity', () => {
  it('vergleicht mit vorherigen Einheiten', () => {
    const all = [0, 1, 2, 3].map((i) => act(i, 3, 1.2)).concat(act(4, 3.3, 1.32))
    const r = compareActivity(all[4], all)
    expect(r.n).toBe(4)
    expect(r.items.find((x) => x.k === 'speed')!.rel).toBeCloseTo(0.1)
    expect(r.headline).toContain('Effizienter')
  })
  it('zu wenig Vorläufer', () => {
    const all = [act(0, 3, 1), act(1, 3, 1)]
    expect(compareActivity(all[1], all).headline).toBeNull()
  })
  it('gleiche Strecke zuerst, automatische Titel zählen nicht als Strecke', () => {
    const r = (i: number, name: string, dur = 1800) => ({ ...act(i, 3, 1.2), name, durationSec: dur })
    const all = [r(0, 'Hausrunde Kanal'), r(1, 'Hausrunde Kanal', 900), r(2, 'Hausrunde Kanal', 3600), r(3, 'Morning Run'), r(4, 'Hausrunde Kanal')]
    const s = similarActivities(all[4], all)
    expect(s.by).toBe('route')
    expect(s.list).toHaveLength(3)
    expect(similarActivities({ ...all[3], id: 'x', date: '2026-02-01', start: '2026-02-01T08:00' }, all).by).toBe('shape')
  })
})
