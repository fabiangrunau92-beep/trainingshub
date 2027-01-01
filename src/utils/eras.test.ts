import { describe, expect, it } from 'vitest'
import type { WellnessDay } from './biometricsEngine'
import { alignEras, eraOf, eraStarts, mixed } from './eras'

const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
const days = (from: number, n: number, p: object) => Array.from({ length: n }, (_, i) => ({ date: day(from + i), sleepSecs: 25000, ...p }) as WellnessDay)

describe('Messreihen je Uhr', () => {
  const l = [...days(0, 30, {}), ...days(30, 30, { readiness: 60, sleepScore: 80 }), ...days(60, 20, {}), ...days(110, 12, { sleepScore: 75 })]
  it('Wechsel der gelieferten Werte und lange Lücke trennen', () => {
    expect(eraStarts(l)).toEqual([day(0), day(30), day(60), day(110)])
  })
  it('einzelner Tag ohne Schlafscore trennt nicht', () => {
    const x = days(0, 20, { sleepScore: 70 })
    x[9] = { ...x[9], sleepScore: null }
    expect(eraStarts(x)).toEqual([day(0)])
  })
  it('Nummer am Tag, gemischte Werte, Angleich', () => {
    const s = eraStarts(l)
    expect(eraOf(s, day(45))).toBe(1)
    const rows = Array.from({ length: 20 }, (_, i) => ({ era: i < 10 ? 0 : 1, v: (i < 10 ? 50 : 70) + (i % 2) }))
    expect(mixed(rows, (r) => r.v)).toBe(true)
    expect(alignEras(rows, ['v']).map((r) => r.v)).toEqual(rows.map((_, i) => 70 + (i % 2)))
  })
  it('Sprung in HRV und Ruhepuls trennt, kurze Krankheit und Training nicht', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const g = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd())
    const mk = (n: number, lvl: (i: number) => [number, number]) => Array.from({ length: n }, (_, i) => { const [h, r] = lvl(i); return { date: day(i), sleepSecs: 25000, hrv: Math.exp(Math.log(h) + 0.12 * g()), restingHR: r + 1.5 * g() } as WellnessDay })
    const sw = eraStarts(mk(70, (i) => (i < 40 ? [40, 57] : [66, 50])))
    expect(sw).toHaveLength(2)
    expect(Math.abs((Date.parse(sw[1]) - Date.parse(day(40))) / 864e5)).toBeLessThanOrEqual(1)
    // eine Woche krank
    expect(eraStarts(mk(70, (i) => (i >= 40 && i < 47 ? [25, 66] : [40, 57])))).toHaveLength(1)
    // langsam fitter über acht Wochen
    expect(eraStarts(mk(120, (i) => [40 + Math.min(15, Math.max(0, i - 40) / 4), 57 - Math.min(5, Math.max(0, i - 40) / 12)]))).toHaveLength(1)
    // zehn Jahre ohne Wechsel
    expect(eraStarts(mk(3650, () => [40, 57]))).toHaveLength(1)
  })
})
