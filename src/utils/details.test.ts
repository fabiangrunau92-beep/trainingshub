import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { METRICS } from '../lib/metricDefs'
import type { Activity } from './biometricsEngine'
import { bestRows, metricMore, metricPatterns, monthMore, workoutMore } from './details'
import { metricPoints, monthRecovery, monthSleep, monthTraining } from './metricInsights'
import { analyseStreams } from './streamAnalysis'
import { workoutInsights } from './workoutInsights'

const seq = (n: number) => Array.from({ length: n }, (_, i) => i)
const rows = (n: number, f: (i: number) => Partial<DailyRow>): DailyRow[] =>
  seq(n).map((i) => ({ date: new Date(Date.UTC(2026, 11, 25 - n + 1 + i)).toISOString().slice(0, 10), recovery: null, hrv: null, rhr: null, sleepH: null, sleepPct: null, sleepScore: null, strain: 0, load: 0, steps: null, weight: null, ctl: null, atl: null, tsb: null, ...f(i) }))
const act = (i: number, p: Partial<Activity> = {}): Activity => ({ id: 'a' + i, date: `2026-12-${String(i).padStart(2, '0')}`, start: `2026-12-${String(i).padStart(2, '0')}T17:00:00`, type: 'Ride', name: 'Rad', durationSec: 3600, distanceM: 30000, load: 50, hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: 213, eftp: 213, np: 180, avgWatts: 170, avgHr: 140, maxHr: 170, kcal: 600, avgSpeed: 8.3, ef: 1.3, ...p }) as Activity
const BAD = /NaN|undefined|null|Infinity/

describe('Hintergrund zu den Aussagen', () => {
  it('Viertel und Leistungsstufen aus der Aufzeichnung', () => {
    const s = analyseStreams({ time: seq(3600), watts: seq(3600).map((i) => (i < 900 ? 205 : 155)) })!
    expect(s.quarters!.map((q) => Math.round(q.w!))).toEqual([205, 155, 155, 155])
    expect(s.wBins[20]).toBe(900)
    expect(s.wBins[15]).toBe(2700)
    expect(bestRows({ a: act(20), stream: s })[0]).toMatchObject({ label: '5 Sekunden', show: '205 W', share: null })
  })
  it('jede Aussage zu einer Einheit bleibt ohne Platzhalter, auch wenn Werte fehlen', () => {
    const stream = analyseStreams({ time: seq(3600), watts: seq(3600).map(() => 170), heartrate: seq(3600).map((i) => 130 + i / 300) })
    for (const a of [act(20), act(20, { np: null, avgHr: null, kcal: null, ef: null, distanceM: null })])
      for (const all of [[], [15, 16, 17, 18, 19].map((i) => act(i))]) {
        const input = { a, all, stream }
        expect(JSON.stringify(workoutInsights(input).map((f) => workoutMore(f, input)?.rows ?? []))).not.toMatch(BAD)
      }
  })
  it('Tageswerte und 4-Wochen-Auswertung ohne Platzhalter', () => {
    const r = rows(366, (i) => ({ hrv: 40 + (i % 7), rhr: 55 + (i % 3), sleepH: 7 + (i % 4) / 4, recovery: 60 + (i % 20), load: i % 3 ? 0 : 40, ctl: 15 + (i % 5), atl: 12, tsb: 3, steps: 7000 + i }))
    const acts = [20, 21, 22].map((i) => act(i))
    for (const id of ['hrv', 'rhr', 'sleepH', 'ctl', 'load', 'tsb', 'steps'] as const) {
      const def = METRICS[id]
      expect(JSON.stringify(metricPoints(def, r, acts).map((p) => metricMore(p, def, r)?.rows ?? []))).not.toMatch(BAD)
      expect(JSON.stringify(metricPatterns(def, r))).not.toMatch(/NaN|undefined|null|Infinity/)
    }
    const m = [...monthTraining(r, acts, '2026-12-25').map((p) => monthMore(p, 'training', r, acts)), ...monthSleep(r, 8).map((p) => monthMore(p, 'sleep', r, acts)), ...monthRecovery(r).map((p) => monthMore(p, 'recovery', r, acts))]
    expect(m.some((x) => x?.rows?.length === 4)).toBe(true)
    expect(JSON.stringify(m.map((x) => x?.rows ?? []))).not.toMatch(BAD)
  })
  it('Tage nach dem Training: nur ohne weiteres Training dazwischen, mit Streuung', () => {
    const p = metricPatterns(METRICS.hrv, rows(80, (i) => ({ load: i % 4 === 0 ? 50 : 0, hrv: i % 4 === 1 ? 30 : 45 })))
    const after = p.find((x) => x.id === 'after')!
    expect(after.rows!.map((r) => r[1])).toEqual(['30 ms · 20 Tage', '45 ms · 20 Tage', '45 ms · 20 Tage'])
    expect(after.text).toMatch(/liegst du bei 30 ms/)
  })
  it('zu wenig Werte ergeben keine Muster', () => expect(metricPatterns(METRICS.hrv, rows(30, (i) => ({ hrv: i > 25 ? 40 : null })))).toEqual([]))
})
