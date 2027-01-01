import { describe, expect, it } from 'vitest'
import { agoText, findDay } from './archive'
import type { Activity, DayMetrics, WellnessDay } from './biometricsEngine'
import { clash } from './clash'
import { lookOf, newsSince, sinceText } from './lastLook'

const act = (id: string, date: string, km = 10, type = 'Run') => ({ id, date, start: `${date}T10:00:00`, type, name: '', durationSec: km * 360, distanceM: km * 1000 }) as unknown as Activity
const met = (o: Partial<DayMetrics>) => ({ status: 'ok', hrv: 50, restingHR: 50, sleepSecs: 27000, recovery: 60, sleepPct: 95, hrvZ: 0, rhrZ: 0, hrvBase: { mean: 50, sd: 6, n: 30, building: false }, rhrBase: { mean: 50, sd: 2, n: 30, building: false }, ...o }) as DayMetrics
const T = new Date(2027, 0, 1, 19, 12).getTime()

describe('Seit deinem letzten Blick', () => {
  const base = lookOf('2027-01-01', met({}), [act('a', '2027-01-01')], T)
  it('meldet neue Einheiten, auch nachträglich geladene, aber keine alten', () => {
    const n = newsSince(base, '2027-01-02', met({}), [act('a', '2027-01-01'), act('b', '2027-01-02'), act('c', '2026-12-31'), act('alt', '2026-11-01')])
    expect(n.acts.map((x) => x.id)).toEqual(['b', 'c'])
  })
  it('lässt HRV und Ruhepuls innerhalb der üblichen Schwankung weg', () => {
    const n = newsSince(base, '2027-01-02', met({ hrv: 55, restingHR: 53 }), [])
    expect(n.values.map((v) => v.k)).toEqual(['sleep', 'recovery', 'rhr'])
    expect(n.values[2]).toEqual({ k: 'rhr', now: 53, was: 50 })
  })
  it('zeigt am selben Tag nur, was vorher fehlte', () => {
    const early = lookOf('2027-01-01', null, [], T)
    expect(newsSince(early, '2027-01-01', met({}), []).values).toHaveLength(4)
    expect(newsSince(base, '2027-01-01', met({ hrv: 80, sleepSecs: 30000 }), [act('a', '2027-01-01')])).toEqual({ acts: [], values: [] })
  })
  it('nennt den Zeitpunkt in Worten', () => {
    expect(sinceText(T, '2027-01-01')).toBe('heute, 19:12 Uhr')
    expect(sinceText(T, '2027-01-02')).toBe('gestern, 19:12 Uhr')
    expect(sinceText(T, '2027-01-04')).toBe('Freitag, 19:12 Uhr')
    expect(sinceText(T, '2027-01-08')).toBe('1.1.')
  })
})

describe('Zwei Werte widersprechen sich', () => {
  it('erkennt Gegensätze', () => {
    expect(clash(met({ hrvZ: 0.8, rhrZ: -1.2 }))).toMatchObject({ good: { k: 'hrv' }, bad: { k: 'rhr' } })
    expect(clash(met({ hrvZ: -1.1, rhrZ: 0.6 }))).toMatchObject({ good: { k: 'rhr' }, bad: { k: 'hrv' } })
    expect(clash(met({ recovery: 70, sleepPct: 60 }))).toMatchObject({ good: { k: 'recovery' }, bad: { k: 'sleep' } })
  })
  it('schweigt bei einig, knapp oder ohne Normalbereich', () => {
    expect(clash(met({ hrvZ: -1.5, rhrZ: -1.5 }))).toBeNull()
    expect(clash(met({ hrvZ: 0.3, rhrZ: -1.2 }))).toBeNull()
    expect(clash(met({ status: 'building', hrvZ: 0.8, rhrZ: -1.2 }))).toBeNull()
    expect(clash(null)).toBeNull()
  })
})

describe('Fundstück', () => {
  const acts = Array.from({ length: 30 }, (_, i) => act(`r${i}`, `2025-${String((i % 12) + 1).padStart(2, '0')}-${String(i % 28 + 1).padStart(2, '0')}`, i + 1))
  const w = [{ date: '2025-01-01', ctl: 30 }] as WellnessDay[]
  it('kommt ohne Wiederholung durch das ganze Archiv und bleibt beim Öffnen gleich', () => {
    const days = new Set(acts.map((a) => a.date)).size
    expect(new Set(Array.from({ length: days }, (_, k) => findDay(acts, w, '2027-01-01', k)!.day)).size).toBe(days)
    expect(findDay(acts, w, '2027-01-01', 3)).toEqual(findDay(acts, w, '2027-01-01', 3))
  })
  it('nennt den Platz nur unter den ersten zehn und lässt junge Tage weg', () => {
    for (let k = 0; k < 30; k++) { const f = findDay(acts, w, '2027-01-01', k)!; const at = 31 - f.act.distanceM! / 1000; expect(f.rank).toEqual(at <= 10 ? { at, of: 30 } : null) }
    expect(findDay([act('neu', '2026-12-20')], [], '2027-01-01', 0)).toBeNull()
  })
  it('rechnet das Alter', () => {
    expect(agoText('2024-01-02', '2027-01-01')).toBe('vor 2 Jahren')
    expect(agoText('2026-01-01', '2027-01-01')).toBe('vor 1 Jahr')
    expect(agoText('2026-08-15', '2027-01-01')).toBe('vor 4 Monaten')
  })
})
