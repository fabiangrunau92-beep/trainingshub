import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { ftpFitter } from './ftp'
import { bestVdot, runParts } from './leagues'
import { markHrIssues } from './hrQuality'
import { hiddenStrava } from './unique'
import { ewmaAcwr, underload } from './science'

const act = (date: string, o: Partial<Activity>): Activity => ({
  id: date, date, start: date + 'T10:00:00', type: 'VirtualRide', name: '', durationSec: 1800, distanceM: null, load: 30,
  hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: null, avgHr: 150, maxHr: 170, kcal: null, ...o,
})
const hard = [600, 300, 0, 0, 500, 300, 0]

describe('Schwelle zur heutigen Form', () => {
  const rides = [act('2026-03-05', { pmFtp: 200 }), act('2026-03-12', { pmFtp: 240 }), act('2026-03-18', { pmFtp: 230, hrZoneSecs: hard })]
  it('nimmt den besten Wert der letzten 42 Tage, wenn eine Fahrt nachweislich hart war', () => {
    expect(ftpFitter(rides)('2026-03-25', 280)).toBe(240)
  })
  it('ohne harte Fahrt, bei kleinem Abstand oder nach 42 Tagen bleibt die Schätzung', () => {
    expect(ftpFitter(rides.slice(0, 2))('2026-03-25', 280)).toBe(280)
    expect(ftpFitter(rides)('2026-03-25', 250)).toBe(250)
    expect(ftpFitter(rides)('2026-06-01', 270)).toBe(270)
    expect(ftpFitter(rides)('2026-03-17', 280)).toBe(280)
  })
})

describe('Laufleistung nur aus harten Läufen', () => {
  const run = (hr: number | null) => [act('2026-03-10', { type: 'Run', distanceM: 5000, durationSec: 1500, avgHr: hr })]
  it('zählt erst ab 88 % der Pulsschwelle', () => {
    expect(bestVdot(run(160), '2026-03-25', 170)!.v).toBeCloseTo(38.3, 0)
    expect(bestVdot(run(137), '2026-03-25', 170)).toBeNull()
    expect(bestVdot(run(null), '2026-03-25', 170)).toBeNull()
    expect(runParts(run(137), '2026-03-25', 170)).toEqual([])
    expect(runParts(run(160), '2026-03-25', 170)).toHaveLength(3)
  })
})

it('Effizienz ohne gültigen Puls zählt nicht', () => {
  const [a] = markHrIssues([act('2026-03-12', { avgHr: null, ef: 2.2, decoupling: 3, np: 220 })])
  expect(a.ef).toBeNull()
  expect(a.decoupling).toBeNull()
  expect(a.np).toBe(220)
})

it('„weniger als gewohnt“ nur, wenn auch die Woche unter dem Schnitt liegt', () => {
  const base = Array(53).fill(20)
  const front = ewmaAcwr([...base, 100, 40, 0, 0, 0, 0, 0])!
  expect(front.weekRel).toBeCloseTo(0)
  expect(front.zone).toBe('low')
  expect(underload(front)).toBe(false)
  expect(underload(ewmaAcwr([...base, 20, 0, 0, 0, 0, 0, 0]))).toBe(true)
})

it('gesperrte Strava-Einträge zählen nur, wenn keine andere Aufnahme derselben Zeit da ist', () => {
  const kept = [act('2026-03-10', {})]
  const stub = (start: string) => ({ ...act(start.slice(0, 10), { type: '', source: 'STRAVA', durationSec: null }), start })
  expect(hiddenStrava([...kept, stub('2026-03-10T09:55:00'), stub('2026-03-10T18:00:00')], kept)).toEqual(['2026-03-10T18:00:00'])
})
