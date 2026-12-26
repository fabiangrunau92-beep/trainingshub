import { describe, expect, it } from 'vitest'
import type { Activity, WellnessDay } from './biometricsEngine'
import { distKm, homePlace, legOf, ROUTE, smooth, stopsFrom, yearKm, yearsOf } from './journey'

const act = (start: string, km: number, type = 'Ride', name = 'Fahrt') => ({ id: start, date: start.slice(0, 10), start, type, name, distanceM: km * 1000, durationSec: km * 150 }) as Activity
const HOME = { n: 'Heim', lat: 51.2, lon: 7 }

describe('Weg des Jahres', () => {
  it('Stationen: Kilometer steigen bis Kapstadt', () => {
    expect(distKm(50.941, 6.958, 48.208, 16.373)).toBeCloseTo(743, -1)
    const s = stopsFrom(HOME)
    expect(s[0].km).toBe(0)
    expect(s.every((x, i) => !i || x.km > s[i - 1].km)).toBe(true)
    expect(s.at(-1)!.n).toBe('Kapstadt')
    // Wer in Köln wohnt, startet nicht mit der Station Köln
    expect(stopsFrom(ROUTE[0])[1].n).toBe('Bonn')
  })
  it('letzte und nächste Station, am Ende kein Ziel mehr', () => {
    const s = stopsFrom(HOME)
    const l = legOf(s, (s[2].km + s[3].km) / 2)
    expect([l.last.n, l.next?.n]).toEqual(['Bonn', 'Koblenz'])
    expect(l.here.lat).toBeCloseTo((s[2].lat + s[3].lat) / 2, 5)
    expect(l.done).toHaveLength(4)
    expect([legOf(s, 0).last.n, legOf(s, 0).next?.n]).toEqual(['Heim', 'Köln'])
    expect(legOf(s, 99999).next).toBeNull()
  })
  it('runder Weg geht durch jeden Punkt', () => {
    const p: [number, number][] = [[0, 0], [1, 3], [4, 4]]
    const s = smooth(p, 10)
    expect([s[0], s[10], s[20], s.length]).toEqual([p[0], p[1], p[2], 21])
  })
  it('nur dieses Jahr, Rolle getrennt, Spaziergang zählt nicht doppelt zu Schritten', () => {
    const data = {
      activities: [act('2025-12-31T08:00', 50), act('2026-01-01T08:00', 20), act('2026-01-02T08:00', 30, 'VirtualRide'), act('2026-01-02T18:00', 5, 'Walk'), act('2026-01-03T08:00', 4, 'Walk'), act('2026-01-04T08:00', 6, 'Run'), act('2026-01-09T08:00', 9)],
      wellness: [{ date: '2025-12-31', steps: 9000 }, { date: '2026-01-03', steps: 10000 }] as WellnessDay[],
    }
    const y = yearKm(data, { '2026-01-03': { steps: 500 }, '2026-01-04': { steps: 2000 } }, '2026-01-05')
    expect(y).toEqual({ ride: 50, rideSec: 7500, run: 6, runSec: 900, indoor: 30, steps: 12000, stepsFrom: '2026-01-03', walked: 5, foot: 14 })
  })
  it('Jahre mit Einheiten, das laufende auch ohne', () => {
    expect(yearsOf([act('2025-03-01T08:00', 5), act('2024-03-01T08:00', 0, 'WeightTraining')], '2027-01-01')).toEqual(['2025', '2027'])
  })
  it('Heimatort: Beginn des Tages, nicht der Rückweg', () => {
    const places = [{ n: 'Aheim', lat: 1, lon: 1 }, { n: 'Bad Bstadt', lat: 2, lon: 2 }]
    const acts = [1, 2, 3].flatMap((d) => [act(`2026-01-0${d}T05:30`, 20, 'Ride', 'Aheim (Rheinland) Radfahren'), act(`2026-01-0${d}T15:30`, 20, 'Ride', 'Bad Bstadt Radfahren')])
    expect(homePlace(acts, places)?.n).toBe('Aheim')
    expect(homePlace(acts.slice(0, 2), places)).toBeNull()
  })
})
