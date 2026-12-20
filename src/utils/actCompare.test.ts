import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { compareActivity } from './actCompare'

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
})
