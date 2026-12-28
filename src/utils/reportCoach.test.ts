import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { addDaysIso, type Activity } from './biometricsEngine'
import { report, REPORT_ROWS, type MetricKey } from './report'
import { coach, longestGap, note, spoken } from './reportCoach'

const END = '2026-12-26'
const NOW = '2026-11-27'
const rows = (f: (date: string, i: number) => Partial<DailyRow>): DailyRow[] =>
  Array.from({ length: REPORT_ROWS }, (_, i) => { const date = addDaysIso(END, i - REPORT_ROWS + 1); return { date, recovery: null, hrv: null, rhr: null, sleepH: null, sleepPct: null, sleepScore: null, strain: 0, load: 0, steps: null, weight: null, ctl: null, atl: null, tsb: null, ...f(date, i) } })
const act = (date: string, min: number, type = 'Ride') => ({ id: date + min, date, start: `${date}T10:00:00`, type, name: type, durationSec: min * 60, distanceM: 20000, load: min }) as unknown as Activity
/** alle n Tage eine Einheit, ab dem ersten Tag des Zeitraums */
const every = (from: string, n: number, min: number) => Array.from({ length: Math.ceil(30 / n) }, (_, i) => act(addDaysIso(from, i * n), min))
const run = (r: DailyRow[], a: Activity[] = []) => report(END, END, r, a, 8)
const say = (r: DailyRow[], a: Activity[] = [], now = true, paused = false) => coach(run(r, a), now, paused).join('\n')
const noteOf = (id: MetricKey, r: DailyRow[], a: Activity[] = []) => note(run(r, a).metrics.find((x) => x.id === id)!)
const LAST = addDaysIso(END, -7)

describe('Trainer-Text im Bericht', () => {
  it('Dauer in Worten', () => expect([0.3, 0.5, 0.77, 1, 1.3, 2, 2.6].map(spoken)).toEqual(['eine Viertelstunde', 'eine halbe Stunde', 'eine Dreiviertelstunde', 'eine Stunde', 'über eine Stunde', 'zwei Stunden', 'über zwei Stunden']))
  it('mehr Training, Fitness steigt, Schlaf fehlt', () => {
    const t = say(rows((_, i) => ({ ctl: 40 + i * 0.3, sleepH: 7.25 + (i % 3) * 0.1 })), [...every('2026-10-28', 6, 40), ...every(NOW, 3, 60)])
    expect(t).toContain('viel mehr trainiert, und das zahlt sich aus: Deine Fitness steigt.')
    expect(t).toContain('etwa zweimal pro Woche dran, vor allem auf dem Rad.')
    expect(t).toContain('ist noch Luft: Pro Nacht fehlt dir etwa eine Dreiviertelstunde')
    expect(t).toMatch(/Mein Rat: Geh an freien Tagen etwas früher ins Bett/)
  })
  it('weniger Training wird ruhig eingeordnet, lange Pause genannt', () => {
    const t = say(rows((_, i) => ({ ctl: 50 - i * 0.2 })), [...every('2026-10-28', 3, 60), act(NOW, 60), act(addDaysIso(NOW, 11), 60), act(END, 60)])
    expect(t).toMatch(/deutlich weniger trainiert\. Deine Fitness ist dadurch gesunken/)
    expect(t).toContain('einmal mit 17 Tagen Pause')
    expect(t).toContain('Halte die Pausen kürzer')
  })
  it('Warnzeichen der Erholung gehen beim Rat vor; ein Zeichen allein wird allein genannt', () => {
    const t = say(rows((d, i) => ({ sleepH: 6 + (i % 2) * 0.1, hrv: 50 + (i % 3) - (d > LAST ? 12 : 0) })))
    expect(t).toContain('mehr zu tun als sonst, das zeigt die HRV.')
    expect(t).toMatch(/Mein Rat: Nimm ein paar Tage Tempo raus/)
    expect(t).toContain('Ein Grund kann der Schlaf sein, denn pro Nacht fehlen dir')
  })
  it('widersprüchliche Zeichen werden nicht gedeutet', () => expect(say(rows((d, i) => ({ hrv: 50 + (i % 3) + (d > LAST ? 12 : 0), rhr: 50 + (i % 3) + (d > LAST ? 8 : 0) })))).toContain('verschiedene Richtungen'))
  it('kein Rat bei Krankheit und beim Zurückblättern', () => {
    const a = every(NOW, 3, 60)
    expect(say(rows(() => ({})), a)).toContain('Mein Rat')
    expect(say(rows(() => ({})), a, true, true)).not.toContain('Mein Rat')
    expect(say(rows(() => ({})), a, false)).toMatch(/^In diesen 30 Tagen bist du(?![\s\S]*Mein Rat)/)
  })
  it('Uhrenwechsel im Zeitraum: kein Trend', () => expect(noteOf('hrv', rows((d, i) => ({ hrv: 50 + (i % 3) - (d > LAST ? 12 : 0), era: d > LAST ? 1 : 0 })))).toContain('Für einen Trend'))
  it('ohne Daten kein Text', () => expect(coach(run(rows(() => ({}))), true)).toEqual([]))
  it('jeder Wert bekommt 1–2 Sätze ohne Platzhalter', () => {
    const r = report(END, END, rows((_, i) => ({ ctl: 40, steps: 9800, sleepH: 6 + (i % 4), hrv: 50 + (i % 3), rhr: 50 + (i % 3), weight: 77 })), every(NOW, 2, 60), 8, () => ({ active: 440, passive: 1760, total: 2200 }))
    expect(r.metrics).toHaveLength(8)
    for (const x of r.metrics) {
      expect(note(x)).not.toMatch(/undefined|NaN|null| {2}/)
      expect(note(x).match(/[.](?= [A-ZÄÖÜ]|$)/g)!.length, note(x)).toBeLessThanOrEqual(2)
    }
    expect(longestGap(r.metrics[0])).toBe(1)
    expect(note(r.metrics[3])).toContain('Rund 80 %')
  })
  it('bleibt in jeder Lage kurz: höchstens drei Absätze und 85 Wörter', () => {
    for (const ctl of [-0.3, 0, 0.3]) for (const old of [0, 20, 60, 200]) for (const n of [2, 12]) for (const hrv of [-12, 0, 12]) for (const rhr of [-8, 0, 8]) for (const sleep of [6, 8]) {
      const t = coach(run(rows((d, i) => ({ ctl: 50 + i * ctl, steps: 9000, sleepH: sleep + (i % 2) * 0.1, hrv: 50 + (i % 3) + (d > LAST ? hrv : 0), rhr: 50 + (i % 3) + (d > LAST ? rhr : 0) })), [...(old ? every('2026-10-28', 3, old) : []), ...every(NOW, n, 60)]), true)
      expect(t.length).toBeLessThanOrEqual(3)
      expect(t.join(' ').split(' ').length, t.join(' ')).toBeLessThanOrEqual(85)
      expect(t.join(' ')).not.toMatch(/undefined|NaN| {2}|\.\.|,,/)
    }
  })
})
