import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { boxOf, cells, homeBox, kindOf, linesOf, missing, toTrack } from './tracks'

const act = (id: string, type = 'Ride', date = '2026-01-01') => ({ id, date, start: `${date}T08:00:00`, type, distanceM: 9000 }) as Activity
const line = (lat: number, lon: number, n = 100): [number, number][] => Array.from({ length: n }, (_, i) => [lat + i * 0.0001, lon])

describe('Landkarte', () => {
  it('gerade Strecke schrumpft auf zwei Punkte, Ecken bleiben', () => {
    expect([...toTrack('a', line(50, 7)).segs[0]]).toEqual([5000000, 700000, 5000990, 700000])
    const bend: [number, number][] = [...line(50, 7), ...line(50, 7).map((_, i) => [50.0099, 7 + i * 0.0001] as [number, number])]
    expect(toTrack('a', bend).segs[0]).toHaveLength(6)
  })
  it('Sprung trennt die Linie, Nullpunkte fallen weg', () => {
    const t = toTrack('a', [...line(50, 7), [0, 0], ...line(50.1, 7)])
    expect(t.segs).toHaveLength(2)
    expect(boxOf(t).s).toBeCloseTo(50, 5)
    expect(toTrack('a', [[0, 0]]).segs).toEqual([])
  })
  it('Zwift und Kraft gehören nicht auf die Karte', () => {
    expect(['VirtualRide', 'WeightTraining', 'Ride', 'GravelRide', 'Walk', 'Run'].map(kindOf)).toEqual([null, null, 'ride', 'ride', 'foot', 'foot'])
  })
  it('lädt nur Fehlendes; ohne GPS die doppelte Aufnahme', () => {
    const acts = [act('a'), act('b', 'VirtualRide'), act('c', 'Run', '2026-01-02')]
    const removed = [{ id: 'a2', date: '2026-01-01', type: 'Ride', load: 1 }, { id: 'c2', date: '2026-01-02', type: 'Run', load: 1 }]
    expect(missing(acts, removed, {})).toEqual(['c', 'a'])
    const have = { a: { id: 'a', segs: [] }, c: toTrack('c', line(50, 7)) }
    expect(missing(acts, removed, have)).toEqual(['a2'])
    expect(linesOf(acts, removed, { ...have, a2: toTrack('a2', line(51, 7)) }).map((l) => [l.id, l.act?.id])).toEqual([['a2', undefined], ['c', 'c']])
  })
  it('Felder: 1 km gerade Strecke, zweimal gefahren zählt einmal', () => {
    const t = toTrack('a', line(50.0005, 7, 101))
    expect(cells([t, t]).size).toBe(cells([t]).size)
    expect(cells([t]).size).toBeGreaterThanOrEqual(2)
    expect(cells([t]).size).toBeLessThanOrEqual(3)
  })
  it('Ausschnitt lässt die Reise in den Süden weg', () => {
    const near = Array.from({ length: 9 }, (_, i) => boxOf(toTrack('n', line(50 + i * 0.01, 7))))
    const b = homeBox([...near, boxOf(toTrack('f', line(39.5, 3)))])!
    expect(b.s).toBeGreaterThan(49.9)
    expect(homeBox([])).toBeNull()
  })
})
