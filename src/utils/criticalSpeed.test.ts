import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { criticalSpeed, fromCurve, line } from './criticalSpeed'

const act = (id: string, date: string, avgHr: number | null) => ({ id, date, avgHr }) as Activity
const curve = (id: string, secs: number[], aid = 'x', distance = [400, 800, 3000, 5000]) => ({ id, distance, secs, activityId: distance.map(() => aid) })

describe('Dauertempo', () => {
  it('Gerade trifft bekannte Werte', () => {
    const [a, b] = line([[100, 440], [200, 740], [1600, 4940]])
    expect(a).toBeCloseTo(140)
    expect(b).toBeCloseTo(3)
  })
  it('eigener Vorrat, wenn er plausibel ist', () => {
    const c = fromCurve(curve('90d', [(400 - 140) / 3, (800 - 140) / 3, 960, (5000 - 140) / 3]), [act('x', '2026-10-01', 160)], 169)!
    expect(c.own).toBe(true)
    expect(c.cs).toBeCloseTo(3)
  })
  it('kurze Strecken nicht ausgereizt: Mittelwert der Studie', () => {
    const c = fromCurve(curve('1y', [106, 241, 934, 1581]), [act('x', '2026-03-29', 152)], 169)!
    expect(c.own).toBe(false)
    expect(1000 / c.cs).toBeCloseTo(325, 0) // 5:25 /km
    expect(c.lo).toBeLessThan(c.cs)
    expect(c.hi).toBeGreaterThan(c.cs)
  })
  it('lockere Läufe und Läufe ohne Puls zählen nicht', () => {
    const l = curve('90d', [150, 320, 1500, 2600])
    expect(fromCurve(l, [act('x', '2026-12-01', 130)], 169)).toBeNull()
    expect(fromCurve(l, [act('x', '2026-12-01', null)], 169)).toBeNull()
    expect(fromCurve(l, [act('x', '2026-12-01', 160)], null)).toBeNull()
  })
  it('3 km reichen, wenn 5 km fehlen; sonst älterer Wert', () => {
    const acts = [act('x', '2026-12-01', 160), act('y', '2026-03-29', 152)]
    const r = criticalSpeed([curve('90d', [100, 220, 900], 'x', [400, 800, 3000]), curve('1y', [106, 241, 934, 1581], 'y')], acts, 169)
    expect(r.now?.distM).toBe(3000)
    expect(r.best?.date).toBe('2026-03-29')
    expect(criticalSpeed([curve('90d', [0, 0, 0, 0])], acts, 169)).toEqual({ now: null, best: null, year: false })
  })
})
