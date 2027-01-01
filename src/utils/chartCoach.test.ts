import { describe, expect, it } from 'vitest'
import type { PowerCurve } from '../api/intervals'
import { addDaysIso, type Activity } from './biometricsEngine'
import { coast, curveAt, fitnessTake, formOf, formZone, powerTake, zonesTake, type FitPoint } from './chartCoach'
import { distribution, zonesOf } from './load'

const say = (t: { chip: string; text: string[]; tip: string | null } | null) => import.meta.env.VITE_SHOW && console.log(t ? `[${t.chip}] ${t.text.join(' ')} >> ${t.tip}` : 'null')
const END = '2026-12-31'
const pts = (n: number, f: (i: number) => [number, number]): FitPoint[] => Array.from({ length: n }, (_, i) => ({ date: addDaysIso(END, i - n + 1), ctl: f(i)[0], atl: f(i)[1] }))
const act = (type: string, p: Partial<Activity>): Activity => ({ id: type + Math.random(), date: END, start: END, type, name: '', durationSec: 3600, distanceM: 0, load: 50, hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: null, avgHr: null, maxHr: null, kcal: null, ...p })

describe('Fitness und Form', () => {
  it('Form und Bereiche wie Intervals', () => {
    expect(formOf({ ctl: 13.4, atl: 5.6 })).toBe(7)
    expect([21, 20, 7, 5, 0, -10, -11, -30, -31].map((f) => formZone(f).id)).toEqual(['rest', 'rest', 'fresh', 'fresh', 'hold', 'hold', 'build', 'build', 'risk'])
  })
  it('Vorausschau klingt nach der CTL-Formel ab (Intervals zeigt für den 7. Januar rund 11 und 2)', () => {
    const c = coast({ date: END, ctl: 13, atl: 6 }, 7, addDaysIso)
    expect(c).toHaveLength(7)
    expect(c[6].date).toBe('2027-01-07')
    expect(Math.round(c[6].ctl!)).toBe(11)
    expect(Math.round(c[6].atl!)).toBe(2)
  })
  it('Sätze passen zur Lage', () => {
    const drop = fitnessTake(pts(180, (i) => (i < 90 ? [35 + i / 3.6, 60] : [60 - (i - 90) * 0.53, 6])), 37, 45, true)!
    expect(drop.chip).toBe('Fitness sinkt')
    expect(drop.text[1]).toContain('wenig trainiert')
    const up = fitnessTake(pts(90, (i) => [30 + i / 3, 45 + i / 3]), 500, 50, true)!
    expect(up.chip).toBe('Im Aufbau')
    const risk = fitnessTake(pts(90, (i) => [30 + i / 4, 60 + i / 2]), 900, 50, true)!
    expect(risk.tone).toBe('bad')
    const flat = fitnessTake(pts(90, () => [40, 38]), 280, null, false)!
    expect(flat.chip).toBe('Stabil')
    expect(flat.tip).toBeNull()
    expect(fitnessTake(pts(5, () => [1, 1]), 0, null, true)).toBeNull()
    ;[drop, up, risk, flat, fitnessTake(pts(90, () => [40, 15]), 280, 50, true), fitnessTake(pts(90, (i) => [45 - i / 9 + (i > 75 ? (i - 75) / 3 : 0), 30]), 300, 50, true)].forEach(say)
    for (const t of [drop, up, risk, flat]) expect(t.text.length).toBeLessThanOrEqual(3)
  })
})

describe('Zeit in Zonen', () => {
  it('Leistung vor Puls, Kraft zählt nicht', () => {
    expect(zonesOf(act('Ride', { powerZoneSecs: [10, 5], hrZoneSecs: [1, 1] }))).toEqual([10, 5])
    expect(zonesOf(act('Run', { powerZoneSecs: [0, 0], hrZoneSecs: [1, 1] }))).toEqual([1, 1])
    expect(zonesOf(act('WeightTraining', { hrZoneSecs: [1, 1] }))).toBeNull()
  })
  it('Zahlen aus Intervals 2026: 79,5 / 15,0 / 5,6 % und Index 1,47', () => {
    const m = [186 * 60 + 59, 69 * 60 + 12, 31 * 60 + 21, 16 * 60 + 50, 7 * 60 + 18, 6 * 60 + 26, 4 * 60 + 11].map((x) => x * 60)
    const d = distribution([act('Ride', { powerZoneSecs: m })])
    expect(d.low * 100).toBeCloseTo(79.5, 1)
    expect(d.mid * 100).toBeCloseTo(15.0, 1)
    expect(d.high * 100).toBeCloseTo(5.6, 1)
    expect(Math.log10((d.low / d.mid) * d.high * 100)).toBeCloseTo(1.47, 2)
  })
  it('Sätze passen zur Verteilung', () => {
    const D = (l: number, m: number, h: number, hours: number) => distribution([act('Ride', { powerZoneSecs: [l, 0, m, 0, h, 0, 0].map((x) => (x / 100) * hours * 3600) })])
    const none = distribution([])
    const l = [zonesTake(D(92, 6, 2, 30), D(70, 24, 6, 6), D(80, 15, 5, 6), 28, true), zonesTake(D(80, 14, 6, 20), D(80, 14, 6, 20), none, 28, true), zonesTake(D(82, 16, 2, 20), D(82, 16, 2, 20), D(60, 30, 10, 20), 28, true), zonesTake(D(50, 40, 10, 20), D(50, 40, 10, 20), none, 28, true), zonesTake(D(100, 0, 0, 10), none, none, 28, true)]
    l.forEach(say)
    expect(l.map((t) => t!.chip)).toEqual(['Etwas viel Mitte', 'Gut gemischt', 'Fast nur locker', 'Viel Mitte', 'Kaum Training'])
    expect(l[0]!.text[0]).toContain('24 h')
    expect(zonesTake(none, none, none, 28, true)).toBeNull()
  })
})

describe('Leistungskurve', () => {
  const S = [5, 60, 300, 1200, 2640, 3600]
  const C = (id: string, watts: number[], ftp: number): PowerCurve => ({ id, label: id, secs: S.slice(0, watts.length), watts, activityId: watts.map(() => 'a'), cp: null, wPrime: null, ftp })
  const now = C('42d', [648, 302, 206, 191, 185], 184)
  const y = C('s0', [881, 350, 287, 208, 198, 180], 232)
  const old = C('s1', [945, 328, 240, 158, 141, 140], 198)
  it('nimmt nur Werte nahe der Dauer', () => {
    expect(curveAt(now, 1200)!.v).toBe(191)
    expect(curveAt(now, 3600)).toBeNull()
    expect(curveAt(now, 300, true)).toBeNull()
  })
  it('vergleicht mit dieser, am Jahresanfang mit der letzten Saison', () => {
    const t = powerTake(now, y, old, true)!
    say(t)
    expect(t.text[0]).toContain('79 %')
    expect(t.text[1]).toContain('20 Minuten (92 %)')
    expect(t.text[2]).toContain('33 W')
    const jan = powerTake(now, C('s0', [300, 150], 120), old, false)!
    say(jan)
    expect(jan.text[0]).toContain('der letzten Saison')
    expect(jan.tip).toBeNull()
    expect(powerTake(now, undefined, undefined, true)).toBeNull()
  })
})
