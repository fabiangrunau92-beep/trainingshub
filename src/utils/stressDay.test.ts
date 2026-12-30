import { describe, expect, it } from 'vitest'
import { fitHrv, lastHour, mergeHours, type DayHours } from './dayHours'
import type { EnergyHour } from './energyDay'
import { stressDay, stressLevel, stressText } from './stressDay'
import { hourMeans } from '../native/health'

const hour = (h: number, z: number | null, stressed = false): EnergyHour => ({ t: h * 60, steps: 100, tension: z == null ? null : { hr: 70 + 5 * z, expect: 70, z }, stressed, cost: 1, train: false })

describe('Stress je Stunde', () => {
  it('üblicher Puls ist 1, Skala bleibt bei 0 bis 3', () => {
    const r = stressDay([hour(8, 0), hour(9, 1), hour(10, 9), hour(11, -4), hour(12, null)], {}, '2026-12-30', null)
    expect(r.map((x) => x.v)).toEqual([1, 2, 3, 0, null])
    expect(r.slice(0, 4).map((x) => stressLevel(x.v!))).toEqual(['mittel', 'hoch', 'hoch', 'niedrig'])
  })
  it('eingetippter Stress zählt mindestens als hoch, auch ohne Puls', () => {
    expect(stressDay([hour(8, null, true), hour(9, -1, true)], {}, '2026-12-30', null).map((x) => x.v)).toEqual([2, 2])
  })
  it('niedrige HRV hebt den Wert, auch nach Mitternacht aus dem richtigen Tag', () => {
    const hrv = Array(24).fill(null)
    hrv[1] = Math.round(Math.exp(3.5))
    const r = stressDay([hour(25, 1)], { '2026-12-31': { hr: [], steps: [], hrv } }, '2026-12-30', { mid: 4, sd: 0.25, n: 50 })
    expect(r[0].v).toBeCloseTo(2.5, 0)
  })
  it('Text nennt Stufe, Uhrzeit und Grund', () => {
    const t = stressText(stressDay([hour(8, -0.5), hour(9, -0.5), hour(14, 2)], {}, '2026-12-30', null))
    expect(t).toEqual(['In 2 von 3 Stunden war dein Stress niedrig, eine Stunde lang war er hoch.', 'Am höchsten war er von 14 bis 15 Uhr, denn dein Puls lag mit 80 um 10 Schläge höher, als deine Schritte erklären.'])
    expect(stressText([])).toEqual([])
  })
})

describe('Stundenwerte', () => {
  const d = (hr: number | null, steps: number | null): DayHours => ({ hr: [hr], steps: [steps] })
  it('ein Lesefehler löscht keinen alten Puls', () => {
    expect(mergeHours({ a: d(70, 10) }, { a: d(null, 20), b: d(60, 5) })).toEqual({ a: d(70, 20), b: d(60, 5) })
  })
  it('nennt die letzte Stunde mit Wert', () => {
    const l = { '2026-12-28': { hr: [60, 61, null], steps: [0, 0, 5] }, '2026-12-30': { hr: [null, null, null], steps: [0, 0, 0] } }
    expect([lastHour(l, 'hr'), lastHour(l, 'steps'), lastHour(l, 'hrv')]).toEqual(['28.12., 1 Uhr', '28.12., 2 Uhr', null])
  })
  it('mittelt Einzelwerte je Stunde', () => {
    expect(hourMeans([{ startDate: '2026-12-30T10:05:00Z', value: 60 }, { startDate: '2026-12-30T10:55:00Z', value: 80 }, { startDate: '2026-12-30T11:00:00Z', value: 90 }, { startDate: '2026-12-30T11:01:00Z', value: 0 }]).map((x) => x[1])).toEqual([70, 90])
  })
  it('lernt die HRV am Tag erst ab genug Stunden', () => {
    const day = (): DayHours => ({ hr: Array(24).fill(70), steps: Array(24).fill(0), hrv: Array.from({ length: 24 }, (_, h) => 40 + (h % 5) * 4) })
    const few = { '2026-12-01': day() }
    expect(fitHrv(few, () => 420, () => [])).toBeNull()
    const many = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`2026-12-0${i + 1}`, day()]))
    expect(Math.exp(fitHrv(many, () => 420, () => [])!.mid)).toBeCloseTo(48, 0)
  })
})
