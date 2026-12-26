import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { addDaysIso, type Activity } from './biometricsEngine'
import { report, REPORT_ROWS, type MetricKey, type Report } from './report'

const END = '2026-12-26' // Zeitraum 27.11.–26.12., davor 28.10.–26.11.
const NOW = '2026-11-27'
const rows = (f: (date: string, i: number) => Partial<DailyRow>): DailyRow[] =>
  Array.from({ length: REPORT_ROWS }, (_, i) => { const date = addDaysIso(END, i - REPORT_ROWS + 1); return { date, recovery: null, hrv: null, rhr: null, sleepH: null, sleepPct: null, sleepScore: null, strain: 0, load: 0, steps: null, weight: null, ctl: null, atl: null, tsb: null, ...f(date, i) } })
const act = (date: string, min: number, type = 'Ride', km = 20) => ({ id: date + min, date, start: `${date}T10:00:00`, type, name: type, durationSec: min * 60, distanceM: km * 1000, load: min, kcal: 100 }) as unknown as Activity
const run = (r: DailyRow[], a: Activity[] = [], end = END) => report(end, END, r, a, 8)
const m = (r: Report, id: MetricKey) => r.metrics.find((x) => x.id === id)!

describe('Bericht der letzten 30 Tage', () => {
  it('Zeiträume grenzen ohne Lücke und ohne Überschneidung aneinander', () => {
    const r = run(rows(() => ({})), [act('2026-10-27', 60), act('2026-10-28', 60), act('2026-11-26', 60), act(NOW, 90), act(END, 30, 'Run', 5), act(END, 5)])
    const t = m(r, 'train')
    expect([r.from, r.to, t.points.length, t.points[0].date, t.points.at(-1)!.date]).toEqual([NOW, END, 30, NOW, END])
    expect(t).toMatchObject({ value: '2:00', before: '2:00', verdict: 'same', chip: 'gleich' })
    expect(t.facts).toEqual([['Einheiten', '2 an 2 Tagen'], ['Radfahren', '1:30 h · 20 km'], ['Laufen', '0:30 h · 5 km']])
    expect(r.head).toBe('Alles etwa so wie in den 30 Tagen davor.')
  })
  it('deutlich mehr Training wird zum Leitsatz, weniger wird nicht gewertet', () => {
    const more = run(rows(() => ({})), [act('2026-11-05', 60), act(END, 180)])
    expect(m(more, 'train')).toMatchObject({ verdict: 'better', chip: '▲ 3,0-mal' })
    expect(more.head).toBe('3,0-mal so viel Training wie in den 30 Tagen davor.')
    expect(m(run(rows(() => ({})), [act('2026-11-05', 100), act(END, 50)]), 'train')).toMatchObject({ verdict: 'changed', chip: '▼ 50 %' })
  })
  it('Schritte und Kalorien von heute zählen nicht, Schlaf schon', () => {
    const r = report(END, END, rows((d) => ({ steps: d === END ? 100 : 8000, sleepH: 7 })), [], 8, (d) => ({ active: d === END ? 1 : 500, passive: 1900, total: d === END ? 1901 : 2400 }))
    expect(m(r, 'steps')).toMatchObject({ value: '8.000', before: '8.000' })
    expect(m(r, 'steps').points.at(-1)).toEqual({ date: '2026-12-25', v: 8000 })
    expect(m(r, 'kcal')).toMatchObject({ value: '2.400', before: '2.400', facts: [['Aktiv', '500 kcal pro Tag'], ['Passiv', '1.900 kcal pro Tag'], ['Berechnet', 'an 30 Tagen']] })
    expect(m(r, 'sleep').facts[0]).toEqual(['Ziel erreicht', '0 von 30 Nächten'])
  })
  it('beim Zurückblättern zählt der letzte Tag mit', () => {
    expect(m(report(END, '', rows(() => ({ steps: 8000 })), [], 8), 'steps').points.at(-1)!.date).toBe(END)
  })
  it('Uhrenwechsel: beide Werte ohne Wertung', () => {
    const s = m(run(rows((d) => ({ sleepH: d < NOW ? 8.4 : 7, era: d < NOW ? 0 : 1 }))), 'sleep')
    expect(s).toMatchObject({ value: '7:00', before: '8:24', verdict: 'none', chip: '' })
    expect(s.text).toMatch(/Uhr gewechselt/)
  })
  it('deutlich nur über der normalen Schwankung, Ruhepuls andersherum', () => {
    const f = (up: number) => m(run(rows((d, i) => ({ sleepH: 7 + (i % 3) * 0.5 + (d >= NOW ? up : 0) }))), 'sleep')
    expect(f(1)).toMatchObject({ verdict: 'better', chip: '▲ 60 min' })
    expect(f(0.05).verdict).toBe('same')
    expect(m(run(rows((d, i) => ({ rhr: 50 + (i % 3) + (d >= NOW ? 6 : 0) }))), 'rhr')).toMatchObject({ verdict: 'worse', chip: '▲ 6 bpm' })
  })
  it('fehlende Werte davor werden genannt statt erfunden', () => {
    expect(m(run(rows((d) => ({ steps: d > '2026-12-12' ? 9000 : null }))), 'steps')).toMatchObject({ before: null, verdict: 'none', text: 'Noch kein Vergleich: keine Werte in den 30 Tagen davor.' })
  })
  it('Fitness gegen den Stand vor 30 Tagen', () => {
    expect(m(run(rows((_, i) => ({ ctl: i }))), 'ctl')).toMatchObject({ value: '60', before: '30', chip: '▲ 30', verdict: 'better' })
  })
  it('ohne Daten leer', () => expect(run(rows(() => ({})))).toMatchObject({ head: '', metrics: [] }))
})
