import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { EXERCISES, mainFocus, routine, skeleton, STEP, type Focus } from './stabi'

const F: Focus[] = ['knee', 'hip', 'shoulder']

describe('Stabi-Routinen', () => {
  it('dauern immer genau 15 Minuten, ohne doppelte Übung und mit den Pflichtübungen', () => {
    for (const f of F)
      for (let seed = 0; seed < 60; seed++) {
        const r = routine(f, seed)
        expect(r.steps.length * STEP).toBe(900)
        const ids = [...r.mob, ...r.str, ...r.flex].map((e) => e.id)
        expect(new Set(ids).size).toBe(ids.length)
        for (const m of EXERCISES.filter((e) => e.must === f)) expect(ids).toContain(m.id)
        expect(r.str.length).toBeLessThanOrEqual(5)
      }
  })
  it('gleiche Nummer = gleiche Routine, andere Nummern bringen Abwechslung', () => {
    for (const f of F) {
      expect(routine(f, 3)).toEqual(routine(f, 3))
      expect(new Set(Array.from({ length: 10 }, (_, s) => routine(f, s).steps.map((x) => x.ex.id).join())).size).toBeGreaterThan(4)
    }
  })
  it('beide Seiten folgen direkt aufeinander', () => {
    const s = routine('hip', 1).steps
    s.forEach((x, i) => x.side === 'links' && expect(s[i + 1]).toMatchObject({ side: 'rechts', ex: { id: x.ex.id } }))
  })
  it('Figuren bleiben über dem Boden', () => {
    for (const e of EXERCISES) for (const p of [e.a, e.b]) for (const l of skeleton(p).lines) for (const [, y] of l) expect(y, e.id).toBeLessThan(77)
  })
  it('Schwerpunkt = Sportart mit der meisten Zeit in 28 Tagen', () => {
    const a = (type: string, date: string, durationSec: number) => ({ type, date, durationSec }) as Activity
    expect(mainFocus([a('VirtualRide', '2026-12-20', 3600), a('Run', '2026-12-21', 1800), a('Run', '2026-10-01', 9000)], '2026-12-26')).toBe('hip')
    expect(mainFocus([a('OpenWaterSwim', '2026-12-20', 3600)], '2026-12-26')).toBe('shoulder')
    expect(mainFocus([a('WeightTraining', '2026-12-20', 3600)], '2026-12-26')).toBeNull()
  })
})
