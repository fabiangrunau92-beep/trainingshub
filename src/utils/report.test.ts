import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { addDaysIso, type Activity } from './biometricsEngine'
import { report, REPORT_ROWS } from './report'

const END = '2026-12-26' // Zeitraum 27.11.–26.12., davor 28.10.–26.11.
const NOW = '2026-11-27'
const rows = (f: (date: string, i: number) => Partial<DailyRow>): DailyRow[] =>
  Array.from({ length: REPORT_ROWS }, (_, i) => { const date = addDaysIso(END, i - REPORT_ROWS + 1); return { date, recovery: null, hrv: null, rhr: null, sleepH: null, sleepPct: null, sleepScore: null, strain: 0, load: 0, steps: null, weight: null, ctl: null, atl: null, tsb: null, ...f(date, i) } })
const act = (date: string, min: number, type = 'Ride', km = 20) => ({ id: date + min, date, start: `${date}T10:00:00`, type, name: type, durationSec: min * 60, distanceM: km * 1000, load: min, kcal: 100 }) as unknown as Activity
const run = (r: DailyRow[], a: Activity[] = [], end = END) => report(end, END, r, a, 8)

describe('Bericht der letzten 30 Tage', () => {
  it('Zeiträume grenzen ohne Lücke und ohne Überschneidung aneinander', () => {
    const m = run(rows(() => ({})), [act('2026-10-27', 60), act('2026-10-28', 60), act('2026-11-26', 60), act(NOW, 90), act(END, 30, 'Run', 5), act(END, 5)])
    expect([m.from, m.to, m.daily.length, m.daily[0].date, m.daily.at(-1)!.date]).toEqual([NOW, END, 30, NOW, END])
    expect(m.train).toMatchObject({ n: 2, days: 2, h: 2, km: 25, prevH: 2 })
    expect(m.train!.sports.map((s) => s.name)).toEqual(['Radfahren', 'Laufen'])
    expect(m.changes[0].text).toBe('Etwa so viel wie in den 30 Tagen davor.')
  })
  it('Schritte und Kalorien von heute zählen nicht, Schlaf schon', () => {
    const r = rows((d) => ({ steps: d === END ? 100 : 8000, sleepH: 7 }))
    const m = report(END, END, r, [], 8, (d) => ({ active: d === END ? 1 : 500, passive: 1900, total: d === END ? 1901 : 2400 }))
    expect(m.steps).toMatchObject({ avg: 8000, n: 30, prev: 8000 })
    expect(m.kcal).toMatchObject({ days: 30, active: 500, passive: 1900, total: 2400, prevTotal: 2400 })
    expect(m.sleep).toMatchObject({ n: 30, reached: 0 })
  })
  it('Uhrenwechsel: beide Werte ohne Wertung', () => {
    const s = run(rows((d) => ({ sleepH: d < NOW ? 8.4 : 7, era: d < NOW ? 0 : 1 }))).changes.find((c) => c.id === 'r-sleep')!
    expect(s).toMatchObject({ tone: 'info', value: '8:24 → 7:00 h' })
    expect(s.text).toMatch(/Uhr gewechselt/)
  })
  it('deutlich nur über der normalen Schwankung', () => {
    const f = (up: number) => run(rows((d, i) => ({ sleepH: 7 + (i % 3) * 0.5 + (d >= NOW ? up : 0) }))).changes.find((c) => c.id === 'r-sleep')!.text
    expect(f(1)).toMatch(/Deutlich höher/)
    expect(f(0.05)).toMatch(/Kein eindeutiger/)
  })
  it('fehlende Werte davor werden genannt statt erfunden', () => {
    const m = run(rows((d) => ({ steps: d > '2026-12-12' ? 9000 : null })))
    expect(m.open).toEqual(['Schritte pro Tag: keine Werte in den 30 Tagen davor'])
    expect(m.steps!.prev).toBeNull()
  })
  it('Fitness gegen den Stand vor 30 Tagen', () => {
    expect(run(rows((_, i) => ({ ctl: i }))).changes.find((c) => c.id === 'r-ctl')!.value).toBe('30 → 60')
  })
  it('ohne Daten kein Text', () => {
    const m = run(rows(() => ({})))
    expect([m.text, m.train, m.sleep, m.steps, m.kcal, m.changes.length]).toEqual(['', null, null, null, null, 0])
  })
})
