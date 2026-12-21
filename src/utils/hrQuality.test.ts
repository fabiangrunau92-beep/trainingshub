import { describe, expect, it } from 'vitest'
import { markHrIssues } from './hrQuality'
import type { Activity } from './biometricsEngine'

const ride = (id: string, w: number, hr: number, z1 = 0.2, intensity = 70): Activity => ({
  id, date: '2026-12-01', start: '2026-12-01T17:00:00', type: 'VirtualRide', name: '', durationSec: 2700, distanceM: null, load: 50,
  hrZoneSecs: [2700 * z1, 2700 * (1 - z1)], hrZones: null, powerZoneSecs: null, powerZones: null, ftp: 250, avgHr: hr, maxHr: 175, kcal: null,
  np: w, avgWatts: w, intensity, ef: w / hr, trimp: 60,
})

describe('Puls-Ausreißer', () => {
  const normal = Array.from({ length: 10 }, (_, i) => ride(`n${i}`, 150 + i, 145 + i))
  it('erkennt abgebrochenes Pulssignal (184 W bei 93 bpm) und behält Watt/Load', () => {
    const out = markHrIssues([...normal, ride('x', 184, 93, 0.95)])
    const x = out.find((a) => a.id === 'x')!
    expect(x.hrIssue).toBeTruthy()
    expect(x.avgHr).toBeNull()
    expect(x.ef).toBeNull()
    expect(x.hrZoneSecs).toBeNull()
    expect(x.np).toBe(184)
    expect(x.load).toBe(50)
    expect(x.hrRaw?.avgHr).toBe(93)
  })
  it('lässt normale Einheiten unverändert', () => {
    const out = markHrIssues(normal)
    expect(out.every((a) => !a.hrIssue)).toBe(true)
  })
  it('ohne Watt keine Bewertung', () => {
    const r = { ...ride('r', 0, 90, 0.95), np: null, avgWatts: null, ef: null, type: 'Run' }
    expect(markHrIssues([r])[0].hrIssue).toBeUndefined()
  })
})
