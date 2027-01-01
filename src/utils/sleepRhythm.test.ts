import { describe, expect, it } from 'vitest'
import type { SleepSession } from '../store/healthStore'
import type { Activity, WellnessDay } from './biometricsEngine'
import { addDaysIso } from './biometricsEngine'
import { bankMonth, sleepBank } from './sleepBank'
import { perfVerdict, sleepPerf } from './sleepPerf'
import { blocksOf, freeShift, regularity, rhythmRows } from './sleepRhythm'
import type { Shift } from './shifts'
import { sleepBefore } from './sleepOrder'

const END = '2026-12-26'
const s = (i: number, a: number, b: number, naps?: [number, number][]): SleepSession => ({ date: addDaysIso(END, -i), startMin: a, endMin: b, min: (b - a + 1440) % 1440, naps })

describe('Schlafrhythmus', () => {
  it('gleiche Zeiten = 100', () => {
    expect(regularity([0, 1, 2, 3, 4, 5].map((i) => s(i, 1380, 420)), END)).toEqual({ score: 100, pairs: 5, tone: 'good' })
  })
  it('jeden Tag um 2 h verschoben: 4 h von 24 verschieden', () => {
    const r = regularity([0, 1, 2, 3, 4, 5].map((i) => (i % 2 ? s(i, 1380, 420) : s(i, 60, 540))), END)!
    expect(r.score).toBe(67) // 100 − 200 · 4/24
    expect(r.tone).toBe('warn')
  })
  it('Lücken werden nicht verglichen', () => {
    expect(regularity([0, 2, 4, 6, 8, 10].map((i) => s(i, 1380, 420)), END)).toBeNull()
  })
  it('Tagschlaf und Nickerchen liegen im richtigen Tag', () => {
    expect(blocksOf(s(0, 420, 840, [[960, 1020]]))).toEqual([[780, 1200], [1320, 1380]])
  })
  it('Schlaf über 18 Uhr hinaus bleibt ganz, Mitte um 18 Uhr kippt nicht', () => {
    const l = [1, 2, 3, 4].map((i) => (i % 2 ? s(i, 17 * 60, 23 * 60) : s(i, 18 * 60 + 20, 20)))
    const r = rhythmRows(l, [{ day: addDaysIso(END, -20), kind: 'frueh', title: '', start: 0, end: 0 }] as Shift[], END, null).find((x) => x.group === 'frei')!
    expect([r.bedMin, r.wakeMin]).toEqual([17 * 60 + 40, 23 * 60 + 40])
  })
  it('Zeiten je Dienst und Verschiebung an freien Tagen', () => {
    const shifts: Shift[] = [1, 3, 5].map((i) => { const day = addDaysIso(END, -i); const start = new Date(day + 'T08:00:00').getTime(); return { day, kind: 'frueh' as const, title: 'Frühdienst', start, end: start + 7.5 * 3600000 } }).reverse()
    const sl = [0, 1, 2, 3, 4, 5].map((i) => (i % 2 ? s(i, 1380, 420) : s(i, 30, 570)))
    const rows = rhythmRows([...sl, s(6, 0, 1)], shifts, END, END)
    expect(rows.map((r) => [r.group, r.n, r.bedMin, r.wakeMin])).toEqual([['frueh', 3, 1380, 420], ['frei', 3, 30, 570]])
    expect(freeShift(rows)).toEqual({ min: 120, group: 'frueh' })
  })
})

const well = (i: number, h: number | null) => ({ date: addDaysIso(END, -i), sleepSecs: h == null ? null : h * 3600 }) as WellnessDay

describe('Schlafkonto 30 Nächte', () => {
  const days = Array.from({ length: 14 }, (_, i) => well(i, 7))
  it('summiert nur gemessene Nächte, letzter Verlaufswert = 7-Nächte-Konto', () => {
    const m = bankMonth(days, [], END)!
    expect(m).toMatchObject({ sumH: -14, measured: 14, ok: 0, avgSleepH: 7, avgNeedH: 8 })
    expect(m.trend.at(-1)!.v).toBe(sleepBank(days, [], END).balanceH)
    expect(m.trend).toHaveLength(30)
    expect(m.trend.filter((t) => t.v != null)).toHaveLength(10)
  })
  it('ohne Messung kein Konto', () => expect(bankMonth([well(0, null)], [], END)).toBeNull())
})

describe('Schlaf und Leistung', () => {
  const nights = (n: number) => Array.from({ length: n }, (_, i) => well(i, i % 4 === 0 ? 6 : 7.5)).reverse()
  const acts = (short: number, n: number) => Array.from({ length: n }, (_, k) => ({ date: addDaysIso(END, -2 * k), type: 'Ride', durationSec: 3600, ef: (k % 2 === 0 ? short : 1.5) + 0.01 * (k % 3) }) as Activity).reverse()
  it('schwache Heimfahrt vor dem kurzen Tagschlaf ist keine Folge dieses Schlafs', () => {
    const day = (i: number) => i % 4 === 3
    const w = Array.from({ length: 200 }, (_, i) => well(i, day(i) ? 5 : 8)).reverse()
    const a = Array.from({ length: 200 }, (_, i) => ({ date: addDaysIso(END, -i), start: `${addDaysIso(END, -i)}T07:00:00`, type: 'Ride', durationSec: 2400, ef: (day(i) ? 1.44 : 1.5) + 0.01 * (i % 3) }) as Activity).reverse()
    const sl = Array.from({ length: 200 }, (_, i) => ({ date: addDaysIso(END, -i), endMin: day(i) ? 14 * 60 : 6 * 60 }))
    const eras = [addDaysIso(END, -199)]
    expect(sleepPerf(w, a, eras, END)[0].sure).toBe(true) // nur nach Datum: falscher Zusammenhang
    expect(sleepPerf(w, a, eras, END, sleepBefore(sl, []))[0].diff ?? 0).toBeGreaterThanOrEqual(0)
  })
  it('erkennt schwächere Tage nach kurzen Nächten', () => {
    const r = sleepPerf(nights(120), acts(1.42, 45), [addDaysIso(END, -119)], END)
    expect(r[0].sure).toBe(true)
    expect(r[0].diff!).toBeLessThan(-0.03)
    expect(perfVerdict(r)).toContain('weniger')
  })
  it('zu wenig Tage: keine Aussage', () => {
    const r = sleepPerf(nights(120), acts(1.42, 9), [addDaysIso(END, -119)], END)
    expect(r[0].diff).toBeNull()
    expect(perfVerdict(r)).toContain('braucht')
  })
  it('Nächte einer anderen Uhr zählen nicht als Vergleich', () => {
    const r = sleepPerf(nights(120), acts(1.42, 45), [addDaysIso(END, -119), addDaysIso(END, -5)], END)
    const all = sleepPerf(nights(120), acts(1.42, 45), [addDaysIso(END, -119)], END)
    expect(r[0].short.n + r[0].rest.n).toBeLessThan(all[0].short.n + all[0].rest.n)
  })
})
