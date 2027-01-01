import { describe, expect, it } from 'vitest'
import type { Activity } from './biometricsEngine'
import { figure, phase } from './figure'
import { EXERCISES, mainFocus, powerSteps, routine, STEP, stepsSec, type Focus } from './stabi'

const F: Focus[] = ['knee', 'hip', 'shoulder']
const ALL: Focus[] = [...F, 'base']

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
  it('Becken und Fuß: immer 15 Minuten, jedes Mal Fuß und seitliche Hüfte, zwölf verschiedene Abläufe', () => {
    for (let seed = 0; seed < 24; seed++) {
      const r = routine('base', seed), ids = r.steps.map((s) => s.ex.id)
      expect(stepsSec(r.steps)).toBe(900)
      expect(r.foot.some((e) => e.sided)).toBe(true)
      expect(ids.some((i) => ['abduct', 'hitch', 'side'].includes(i))).toBe(true)
      expect(r.steps.filter((s) => s.round === 1).map((s) => s.ex.id)).toEqual(r.steps.filter((s) => s.round === 2).map((s) => s.ex.id))
    }
    expect(new Set(Array.from({ length: 12 }, (_, s) => routine('base', s).steps.map((x) => x.ex.id).join())).size).toBe(12)
  })
  it('Kraft: 5 min aufwärmen und zwei Minuten je Satz, auch mit zwei Seiten', () => {
    expect(stepsSec(powerSteps(['squat', 'lunge'], 3))).toBe(300 + 2 * 3 * 120)
  })
  it('Figur: in jeder Haltung gleich viele Formen, keine ungültigen Zahlen, nichts unter dem Boden', () => {
    for (const e of EXERCISES) for (const kit of [null, e.kit?.k ?? null]) {
      const at = [0, 0.3, 0.7, 1].flatMap((t) => [false, true].map((swap) => figure(e, t, { kit, swap })))
      for (const f of at) {
        expect(f.map((x) => x.c), e.id).toEqual(at[0].map((x) => x.c))
        for (const x of f) expect(x.d, e.id).not.toMatch(/NaN|undefined|Infinity/)
      }
    }
    expect([phase(0).t, phase(1.8).t, phase(4).t, phase(4.2).swap]).toEqual([0, 1, 0, true])
  })
  it('gleiche Nummer = gleiche Routine, andere Nummern bringen Abwechslung', () => {
    for (const f of ALL) {
      expect(routine(f, 3)).toEqual(routine(f, 3))
      expect(new Set(Array.from({ length: 10 }, (_, s) => routine(f, s).steps.map((x) => x.ex.id).join())).size).toBeGreaterThan(4)
    }
  })
  it('beide Seiten folgen direkt aufeinander', () => {
    const s = routine('hip', 1).steps
    s.forEach((x, i) => x.side === 'links' && expect(s[i + 1]).toMatchObject({ side: 'rechts', ex: { id: x.ex.id } }))
  })
  it('Schwerpunkt = Sportart mit der meisten Zeit in 28 Tagen', () => {
    const a = (type: string, date: string, durationSec: number) => ({ type, date, durationSec }) as Activity
    expect(mainFocus([a('VirtualRide', '2026-12-20', 3600), a('Run', '2026-12-21', 1800), a('Run', '2026-10-01', 9000)], '2026-12-26')).toBe('hip')
    expect(mainFocus([a('OpenWaterSwim', '2026-12-20', 3600)], '2026-12-26')).toBe('shoulder')
    expect(mainFocus([a('WeightTraining', '2026-12-20', 3600)], '2026-12-26')).toBeNull()
  })
})
