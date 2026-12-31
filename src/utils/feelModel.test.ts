import { describe, expect, it } from 'vitest'
import type { DayMetrics } from './biometricsEngine'
import { addDaysIso } from './biometricsEngine'
import { causes, dayCourse, estimate, feelTips, idOfValue, learn, profiles, score, situation, type FeelCtx, type FeelId, type Tap } from './feelModel'
import type { Shift } from './shifts'

const D0 = '2026-03-01'
const day = (i: number) => addDaysIso(D0, i)
const at = (d: string, h: number, m = 0) => { const [y, mo, da] = d.split('-').map(Number); return new Date(y, mo - 1, da, h, m).getTime() }
const M = (p: Partial<DayMetrics> = {}) => ({ hrvZ: 0, rhrZ: 0, sleepPct: 90, sleepSecs: 7.5 * 3600, need: { baseH: 8, strainH: 0, debtH: 0, totalH: 8 }, ...p }) as DayMetrics
const ctx = (p: Partial<FeelCtx> = {}): FeelCtx => ({ metrics: () => M(), tsb: () => 0, acts: new Map(), shifts: [], covered: () => true, sleeps: new Map(), usualWake: 420, ...p })
const run = (c: FeelCtx, taps: Tap[]) => taps.map((tap) => ({ tap, s: situation(c, tap.t, tap.s) }))
const night = (d: string): Shift => ({ day: d, kind: 'nacht', title: 'Nachtdienst', start: at(d, 21), end: at(addDaysIso(d, 1), 7) })

describe('Situation', () => {
  it('Wachzeit aus gemessenem Schlaf', () => {
    const s = situation(ctx({ sleeps: new Map([[day(3), { startMin: 1380, endMin: 390 }]]) }), at(day(3), 12, 30))
    expect(s).toMatchObject({ day: day(3), awakeH: 6, measured: true })
  })
  it('nachts um 2 zählt noch der Vortag', () => {
    const s = situation(ctx(), at(day(4), 2))
    expect(s).toMatchObject({ day: day(3), awakeH: 19, measured: false })
  })
  it('kurz vor der üblichen Zeit wach: neuer Tag, nicht 23 Stunden wach', () => expect(situation(ctx(), at(day(4), 5, 30))).toMatchObject({ day: day(4), awakeH: 0 }))
  it('Morgen nach dem Nachtdienst: noch nicht geschlafen', () => {
    const c = ctx({ shifts: [night(day(3))], sleeps: new Map([[day(3), { startMin: 1380, endMin: 420 }], [day(4), { startMin: 480, endMin: 840 }]]) })
    expect(situation(c, at(day(4), 7, 30))).toMatchObject({ day: day(3), duty: 'nacht', awakeH: 24.5 })
    expect(situation(c, at(day(4), 16))).toMatchObject({ day: day(4), duty: 'nach', awakeH: 2 })
  })
  it('Training zählt erst nach dem Ende', () => {
    const c = ctx({ acts: new Map([[day(3), [{ end: at(day(3), 18), load: 60 }]]]) })
    expect(situation(c, at(day(3), 17)).loadToday).toBe(0)
    expect(situation(c, at(day(3), 19)).loadToday).toBe(60)
  })
})

describe('Lernen', () => {
  it('ohne Eingaben: Startregeln in der erwarteten Richtung', () => {
    const m = learn([])
    const good = estimate(m, situation(ctx({ metrics: () => M({ hrvZ: 1, rhrZ: 1, sleepPct: 100 }) }), at(day(1), 11)))
    const bad = estimate(m, situation(ctx({ metrics: () => M({ hrvZ: -2, rhrZ: -2, sleepPct: 50 }) }), at(day(1), 23)))
    expect(good.value).toBeGreaterThan(3.5)
    expect(bad.value).toBeLessThan(2)
    expect(bad.parts[0]).toMatchObject({ key: 'sleep' })
    expect(bad.parts.every((p) => p.v < 0)).toBe(true)
  })
  // Person, die nur am Schlaf hängt
  const c = ctx({ metrics: (d) => M({ sleepPct: +d.slice(8) % 2 ? 100 : 60, hrvZ: Math.sin(+d.slice(8)) }) })
  const taps: Tap[] = Array.from({ length: 40 }, (_, i) => ({ t: at(day(i), 11), k: +day(i).slice(8) % 2 ? 'power' : 'exhausted' }))
  it('lernt den Zusammenhang und trifft neue Tage', () => {
    const m = learn(run(c, taps))
    expect(m).toMatchObject({ taps: 40, days: 40 })
    for (const i of [45, 46]) expect(estimate(m, situation(c, at(day(i), 11))).id).toBe(+day(i).slice(8) % 2 ? 'power' : 'exhausted')
  })
  it('100 Eingaben an einem Tag überstimmen die anderen Tage nicht', () => {
    const spam: Tap[] = Array.from({ length: 100 }, (_, i) => ({ t: at(day(41), 8) + i * 5 * 60000, k: 'exhausted' }))
    const a = estimate(learn(run(c, taps)), situation(c, at(day(45), 11))).value
    const b = estimate(learn(run(c, [...taps, ...spam])), situation(c, at(day(45), 11))).value
    expect(Math.abs(a - b)).toBeLessThan(0.4)
  })
  it('unplausible Richtung wird nicht gelernt', () => {
    const inv = taps.map((x) => ({ ...x, k: (x.k === 'power' ? 'exhausted' : 'power') as FeelId }))
    expect(learn(run(c, inv)).w[1]).toBe(0)
  })
  it('gestresst wird getrennt gelernt und verschiebt die Stufe nicht', () => {
    const c2 = ctx({ shifts: Array.from({ length: 20 }, (_, i) => ({ day: day(i * 2), kind: 'spaet' as const, title: 'Spätdienst', start: at(day(i * 2), 13), end: at(day(i * 2), 21) })) })
    const l: Tap[] = Array.from({ length: 40 }, (_, i) => ({ t: at(day(i), 15), k: i % 2 ? 'good' : 'stressed' }))
    const m = learn(run(c2, l))
    expect(estimate(m, situation(c2, at(day(38), 15))).id).toBe('stressed')
    expect(estimate(m, situation(c2, at(day(39), 15))).id).toBe('good')
  })
  it('Stufen', () => expect([0, 1.4, 2.5, 4.6, 9].map(idOfValue)).toEqual(['exhausted', 'exhausted', 'normal', 'power', 'power']))
})

describe('Trefferquote', () => {
  it('je drei Stunden zählt nur die erste Eingabe', () => {
    const s = score([{ t: at(day(1), 9), k: 'tired', g: 'tired' }, { t: at(day(1), 10), k: 'tired', g: 'tired' }, { t: at(day(1), 13), k: 'good', g: 'normal', b: 1 }, { t: at(day(1), 17), k: 'good' }])
    expect(s).toMatchObject({ n: 2, hit: 1, near: 2, nearN: 2, blindN: 1, blindHit: 0, proven: false })
  })
  it('immer dasselbe Gefühl beweist nichts', () => expect(score(Array.from({ length: 40 }, (_, i) => ({ t: at(day(i), 9), k: 'good' as const, g: 'good' as const })))).toMatchObject({ hit: 40, base: 40, proven: false }))
  it('besser als Raten', () => expect(score(Array.from({ length: 40 }, (_, i) => { const k = i % 2 ? ('good' as const) : ('tired' as const); return { t: at(day(i), 9), k, g: k } }))).toMatchObject({ hit: 40, base: 20, proven: true }))
})

describe('Muster', () => {
  const c = ctx({ metrics: (d) => M({ sleepPct: +d.slice(8) % 2 ? 100 : 60 }) })
  const taps: Tap[] = Array.from({ length: 24 }, (_, i) => i).flatMap((i) => { const odd = +day(i).slice(8) % 2; return [{ t: at(day(i), 10), k: odd ? 'power' : 'normal' }, { t: at(day(i), 20), k: odd ? 'normal' : 'exhausted' }] as Tap[] })
  it('Schlaf als klare Ursache, HRV ohne Unterschied nicht', () => {
    const l = causes(run(c, taps))
    expect(l.find((x) => x.key === 'sleep')).toMatchObject({ a: 4, b: 2, clear: true })
    expect(l.find((x) => x.key === 'hrv')).toBeUndefined()
  })
  it('zu wenige Tage: keine Aussage', () => expect(causes(run(c, taps.slice(0, 8)))).toEqual([]))
  it('Tief am Abend', () => {
    const d = dayCourse(run(c, taps))
    expect(d.rows[1]).toMatchObject({ v: 4, n: 24 })
    expect(d.text).toBe('Am besten geht es dir am Vormittag, das Tief kommt meist am Abend.')
  })
  it('Profil je Gefühl', () => expect(profiles(run(c, taps)).map((p) => p.id)).toEqual(['power', 'normal', 'exhausted']))
})

describe('Ratschläge', () => {
  const tips = (c: FeelCtx, t: number, k: FeelId | null, low = 0) => feelTips(estimate(learn([]), situation(c, t)), k, low).map((x) => x.key)
  it('lange wach', () => expect(tips(ctx(), at(day(4), 2), 'tired')).toContain('awake'))
  it('kurze Nacht', () => expect(tips(ctx({ metrics: () => M({ sleepPct: 60 }) }), at(day(4), 14), 'tired')).toContain('sleep'))
  it('gut trotz wenig Schlaf', () => expect(tips(ctx({ metrics: () => M({ sleepPct: 60 }) }), at(day(4), 14), 'power')).toEqual(['fooled']))
  it('müde ohne Grund in den Daten', () => expect(tips(ctx(), at(day(4), 10), 'exhausted')).toEqual(['gap']))
  it('viele schlechte Tage', () => expect(tips(ctx(), at(day(4), 10), 'normal', 5)).toEqual(['days']))
  it('alles gut', () => expect(tips(ctx(), at(day(4), 10), 'good')).toEqual(['ok']))
})
