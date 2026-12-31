import { describe, expect, it } from 'vitest'
import { workoutStory } from './workoutStory'
import type { Activity } from './biometricsEngine'

const run = (i: number, p: Partial<Activity> = {}): Activity => ({ id: 'r' + i, date: `2026-12-${String(i).padStart(2, '0')}`, start: `2026-12-${String(i).padStart(2, '0')}T17:00:00`, type: 'Run', name: 'Lauf', durationSec: 1800, distanceM: 6000, load: 40, hrZoneSecs: [600, 1000, 150, 50, 0], hrZones: null, powerZoneSecs: null, powerZones: null, ftp: null, avgHr: 145, maxHr: 170, kcal: 400, avgSpeed: 3.3, ef: 1.4, ...p }) as Activity

describe('Trainingsanalyse-Text', () => {
  it('beurteilt Krafttraining nicht nach Pulszonen', () => {
    const l = [1, 2, 3, 4].map((i) => run(i, { type: 'WeightTraining', hrZoneSecs: [3000, 0, 0, 0, 0], decoupling: 2, durationSec: 3600 }))
    const s = workoutStory(l[3], l)!
    expect(s.title).toMatch(/^Krafttraining/)
    expect(s.lines.join(' ')).not.toMatch(/Grundlage|Ausdauer|Tempo/)
  })
  it('vergleicht mit früheren Läufen und erkennt Grundlage', () => {
    const prev = [1, 2, 3, 4, 5, 6].map((i) => run(i))
    const a = run(10, { avgSpeed: 3.6, ef: 1.5, durationSec: 3000, decoupling: 3.2 })
    const s = workoutStory(a, [...prev, a])!
    expect(s.title).toMatch(/^Ruhige Grundlage/)
    expect(s.lines.join(' ')).toMatch(/letzten 6 Läufe/)
    expect(s.lines.join(' ')).toMatch(/schneller als dein Schnitt/)
    expect(s.tone).toBe('good')
  })
  it('ohne Vorgeschichte ehrlich', () => {
    const a = run(10)
    expect(workoutStory(a, [a])!.lines.join(' ')).toMatch(/keine frühere/)
  })
})
