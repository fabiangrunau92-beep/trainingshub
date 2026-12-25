import { describe, expect, it } from 'vitest'
import { acwr, distribution, monotony } from './load'
import { sportAdvice, sportStats, stepTarget } from './sport'
import { ALL_VERSES, VERSES, verseFor } from '../lib/verses'
import { analyse, METRICS, periodStat } from '../lib/metricDefs'
import type { Activity } from './biometricsEngine'
import type { DailyRow } from '../api/queries'

const act = (date: string, p: Partial<Activity> = {}): Activity => ({
  id: date + Math.random(), date, start: date + 'T08:00:00', type: 'Ride', name: '', durationSec: 3600, distanceM: 30000, load: 50,
  hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: null, avgHr: 130, maxHr: 160, kcal: null, ...p,
})

describe('ACWR / Monotonie / Verteilung', () => {
  it('ACWR = exponentiell geglättet (eine Rechnung in der App)', () => {
    const d = [...Array(21).fill(40), ...Array(7).fill(80)]
    const r = acwr(d)!
    expect(r.ratio).toBeGreaterThan(1.3)
    expect(['high', 'danger']).toContain(r.zone)
    expect(acwr(Array(20).fill(10))).toBeNull()
    expect(acwr(Array(28).fill(50))!.zone).toBe('sweet')
  })
  it('Foster-Monotonie', () => {
    const m = monotony([100, 0, 100, 0, 100, 0, 100])!
    expect(m.week).toBe(400)
    expect(m.monotony).toBeCloseTo(400 / 7 / 53.45, 1)
    expect(monotony([0, 0, 0, 0, 0, 0, 0])).toBeNull()
  })
  it('Treff-Index nur bei locker > hart > mittel', () => {
    const d = (l: number, m: number, h: number) => distribution([act('2026-12-01', { hrZoneSecs: [l * 100, 0, m * 100, 0, h * 100, 0, 0] })])
    expect(d(80, 9, 11).model).toBe('überwiegend locker')
    expect(d(80, 0, 20).model).toBe('polarisiert')
    expect(d(100, 0, 0)).toMatchObject({ model: 'pyramidal', pi: null })
    expect(d(75, 20, 5)).toMatchObject({ model: 'pyramidal', pi: null })
    expect(d(20, 20, 60).model).toBe('intensitätsbetont')
  })
  it('polarisiert vs. schwellenbetont (7 HF-Zonen)', () => {
    const pol = distribution([act('2026-12-01', { hrZoneSecs: [3000, 4000, 200, 100, 500, 300, 0] })])
    expect(pol.model).toBe('polarisiert')
    expect(pol.pi!).toBeGreaterThan(2)
    const thr = distribution([act('2026-12-01', { hrZoneSecs: [500, 500, 1500, 1500, 200, 0, 0] })])
    expect(thr.model).toBe('schwellenbetont')
    expect(distribution([act('2026-12-01', { hrZoneSecs: [60, 0, 0, 0, 0] })]).model).toBe('zu wenig Daten')
  })
})

describe('Sportarten', () => {
  const end = '2026-12-20'
  it('Wochenumfang und Empfehlungen', () => {
    const acts = [act('2026-12-19', { hrZoneSecs: [600, 600, 1200, 900, 300, 0, 0] }), act('2026-12-15', { type: 'VirtualRide' }), act('2026-12-14', { type: 'Run', distanceM: 10000 })]
    const s = sportStats(acts, 'ride', end)
    expect(s.weeks).toHaveLength(12)
    expect(s.weeks.at(-1)!.n).toBe(2) // Woche ab Mo 14.12.: Fahrten am 15. und 19.
    expect(s.total).toBe(2)
    const adv = sportAdvice(s, 'ride').map((a) => a.t)
    expect(adv.some((t) => t.includes('Regelmäßigkeit'))).toBe(true)
  })
  it('Schrittziel nach Alter', () => {
    expect(stepTarget(34)).toEqual([8000, 10000])
    expect(stepTarget(65)).toEqual([6000, 8000])
  })
})

describe('Tagesvers', () => {
  it('Sonntag = Ruhetag, sonst nach Erholung', () => {
    expect(['sabbath', 'thanks', 'rest']).toContain(verseFor('2026-12-20', 90).kind)
    expect(verseFor('2026-12-21', 20).kind).toBe('rest')
    expect(['power', 'courage']).toContain(verseFor('2026-12-21', 80).kind)
    expect(['day', 'hope', 'wisdom', 'love', 'thanks', 'body']).toContain(verseFor('2026-12-21', 50).kind)
    expect(ALL_VERSES.length).toBeGreaterThan(200)
    expect(new Set(ALL_VERSES.map((v) => v.ref.replace(/ \d.*$/, ''))).size).toBe(66)
    expect(verseFor('2026-12-21', 80)).toEqual(verseFor('2026-12-21', 80))
    expect(VERSES.every((v) => v.t.length > 10 && v.ref)).toBe(true)
  })
})

describe('Perioden + Tiefenanalyse', () => {
  const row = (i: number, v: number | null): DailyRow => ({ date: `2026-12-${String(i).padStart(2, '0')}`, recovery: v, hrv: null, rhr: null, sleepH: null, sleepPct: null, sleepScore: null, strain: 0, load: v ?? 0, steps: null, weight: null, ctl: null, atl: null, tsb: null })
  it('Mittel vs. Vorperiode, Summe bei Last', () => {
    const rows = Array.from({ length: 14 }, (_, i) => row(i + 1, i < 7 ? 50 : 60))
    expect(periodStat(METRICS.recovery, rows, 7)).toEqual({ value: 60, prev: 50, n: 7 })
    expect(periodStat(METRICS.load, rows, 7).value).toBe(420)
  })
  it('Trend pro Woche und Wochentage', () => {
    const rows = Array.from({ length: 14 }, (_, i) => row(i + 1, 50 + i))
    const a = analyse(METRICS.recovery, rows)!
    expect(a.slopeWeek).toBeCloseTo(7, 6)
    expect(a.best!.v).toBe(63)
    expect(a.weekday.filter((x) => x != null)).toHaveLength(7)
  })
})

describe('Duplikate', () => {
  it('Uhr-Upload + Garmin-Import derselben Einheit → eine, die mit mehr Daten', async () => {
    const { dedupeActivities } = await import('../api/intervals')
    const up = act('2026-08-16', { start: '2026-08-16T11:05:13', durationSec: 2800, load: 20, source: 'UPLOAD', type: 'Walk' })
    const gc = act('2026-08-16', { start: '2026-08-16T11:05:40', durationSec: 2820, load: 22, source: 'GARMIN_CONNECT', type: 'Walk', hrZoneSecs: [100, 200] })
    const other = act('2026-08-16', { start: '2026-08-16T18:00:00', durationSec: 1800 })
    const zero = act('2026-08-16', { start: '2026-08-16T09:00:00', durationSec: 0 })
    const stub = act('2026-08-16', { start: '2026-08-16T07:00:00', type: '' })
    const r = dedupeActivities([up, gc, other, zero, stub])
    expect(r).toHaveLength(2)
    expect(r[0].source).toBe('GARMIN_CONNECT')
  })
})
