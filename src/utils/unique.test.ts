import { describe, expect, it } from 'vitest'
import type { Activity, WellnessDay } from './biometricsEngine'
import { cleanFitness, sameSession, uniqueActivities, uniqueDays } from './unique'

const act = (id: string, start: string, sec: number, p: Partial<Activity> = {}) => ({ id, date: start.slice(0, 10), start, type: 'Ride', durationSec: sec, distanceM: sec * 7, load: 20, source: 'UPLOAD', ...p }) as Activity

/** fester Zufall, damit der Test immer gleich läuft */
const rnd = (seed: number) => () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)

describe('Sperre gegen doppelte Einheiten', () => {
  it('zufällige Listen: danach nie ein doppeltes Paar, Reihenfolge egal, zweimal = einmal', () => {
    for (let seed = 1; seed <= 150; seed++) {
      const r = rnd(seed)
      const l = Array.from({ length: 40 }, () => {
        const start = new Date(Date.UTC(2026, 7, 1) + Math.floor(r() * 5 * 24 * 60) * 60000).toISOString().slice(0, 19)
        return act(String(Math.floor(r() * 35)), start, 300 + Math.floor(r() * 9000), { load: Math.floor(r() * 80), type: r() < 0.3 ? 'Walk' : 'Ride', source: r() < 0.5 ? 'UPLOAD' : 'GARMIN_CONNECT' })
      })
      // gleiche Kennung = gleicher Eintrag
      const list = [...new Map(l.map((a) => [a.id, a])).values()]
      const { kept, removed } = uniqueActivities([...list, ...list])
      for (let i = 0; i < kept.length; i++) for (let j = i + 1; j < kept.length; j++) expect(sameSession(kept[i], kept[j])).toBe(false)
      expect(kept.length + removed.length).toBe(list.length)
      expect(uniqueActivities(kept).kept).toEqual(kept)
      expect(uniqueActivities([...list].reverse()).kept).toEqual(kept)
    }
  })
  it('über Mitternacht und um Stunden verschobene Kopien', () => {
    expect(uniqueActivities([act('1', '2026-08-20T23:40:00', 3600), act('2', '2026-08-21T00:05:00', 1800)]).kept).toHaveLength(1)
    const a = act('1', '2026-08-20T08:00:00', 3600, { avgHr: 140 })
    expect(uniqueActivities([a, act('2', '2026-08-20T10:00:00', 3610, { avgHr: 140, source: 'GARMIN_CONNECT' })]).kept).toHaveLength(1)
    expect(uniqueActivities([a, act('3', '2026-08-20T10:00:00', 2000, { avgHr: 140, source: 'GARMIN_CONNECT' })]).kept).toHaveLength(2)
  })
  it('andere Sportart in der Pause einer langen Aufnahme bleibt eine eigene Einheit', () => {
    const ride = act('r', '2026-06-01T08:00:00', 3600, { elapsedSec: 4 * 3600 })
    const hike = act('h', '2026-06-01T10:00:00', 3600, { type: 'Hike', distanceM: 4000 })
    expect(sameSession(ride, hike)).toBe(false)
    expect(sameSession({ ...ride, durationSec: 3.5 * 3600 }, hike)).toBe(true)
  })
  it('Fahrt als Spaziergang abgelegt verliert gegen die Radaufnahme', () => {
    const r = uniqueActivities([act('w', '2026-08-20T08:00:00', 3600, { type: 'Walk', load: 90 }), act('r', '2026-08-20T08:00:10', 3590)])
    expect(r.kept.map((a) => a.id)).toEqual(['r'])
    expect(r.removed).toEqual([{ id: 'w', date: '2026-08-20', type: 'Walk', load: 90 }])
  })
  it('je Datum eine Zeile, Lücken aus der anderen gefüllt', () => {
    expect(uniqueDays([{ date: '2026-08-02', hrv: 40 }, { date: '2026-08-01' }, { date: '2026-08-02', hrv: null, steps: 9 }] as WellnessDay[])).toEqual([{ date: '2026-08-01' }, { date: '2026-08-02', hrv: 40, steps: 9 }])
  })
})

describe('Fitness ohne Doppelte', () => {
  it('Abziehen ergibt dasselbe wie von Anfang an ohne Doppelte gerechnet', () => {
    const r = rnd(7)
    const day = (i: number) => new Date(Date.UTC(2026, 5, 1 + i)).toISOString().slice(0, 10)
    const real = Array.from({ length: 120 }, () => (r() < 0.5 ? Math.floor(r() * 100) : 0))
    const dup = real.map((x, i) => (i > 20 && i < 90 && r() < 0.5 ? x : 0))
    const ewma = (l: number[], t: number) => { let v = 0; return l.map((x) => (v += (x - v) * (1 - Math.exp(-1 / t)))) }
    const all = real.map((x, i) => x + dup[i])
    const [c, a, c0, a0] = [ewma(all, 42), ewma(all, 7), ewma(real, 42), ewma(real, 7)]
    const days = all.map((_, i) => ({ date: day(i), ctl: c[i], atl: a[i], rampRate: c[i] - (c[i - 7] ?? 0) }) as WellnessDay)
    const out = cleanFitness(days, dup.flatMap((load, i) => (load ? [{ id: String(i), date: day(i), type: 'Ride', load }] : [])))
    out.forEach((w, i) => {
      expect(w.ctl).toBeCloseTo(c0[i], 6)
      expect(w.atl).toBeCloseTo(a0[i], 6)
      if (i > 7) expect(w.rampRate).toBeCloseTo(c0[i] - c0[i - 7], 6)
    })
  })
})
