import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { addDaysIso, type Activity } from './biometricsEngine'
import { inspect } from '../coach/validate'
import { ahead, coachReport, monthEnd, pauseWord, when, type CoachInput } from './coachReport'
import { report, REPORT_ROWS } from './report'

const DAY = '2026-12-30' // Mittwoch
const ago = (n: number) => addDaysIso(DAY, -n)
/** i = Tage zurück */
const rows = (f: (i: number) => Partial<DailyRow>): DailyRow[] =>
  Array.from({ length: REPORT_ROWS }, (_, k) => { const i = REPORT_ROWS - 1 - k; return { date: ago(i), recovery: null, hrv: null, rhr: null, sleepH: null, sleepPct: null, sleepScore: null, strain: 0, load: 0, steps: null, weight: null, ctl: null, atl: null, tsb: null, ...f(i) } })
const act = (n: number, min: number, load = min, type = 'Ride') => ({ id: `${n}-${type}`, date: ago(n), start: `${ago(n)}T10:00:00`, type, name: type, durationSec: min * 60, distanceM: 20000, load }) as unknown as Activity
const every = (step: number, min: number, to = 60, from = 0) => Array.from({ length: Math.floor((to - from) / step) }, (_, k) => act(from + k * step, min))
const run = (r: DailyRow[], acts: Activity[] = [], o: Partial<CoachInput> = {}) => coachReport({ report: report(DAY, DAY, r, acts, 8), rows: r, acts, days: [], day: DAY, now: true, ...o })
const all = (c: ReturnType<typeof run>) => (c ? [c.head, ...c.now, c.week.text, c.month, c.way?.text ?? '', ...c.tips.flatMap((t) => [t.title, t.why])].filter(Boolean) : [])

const BACK = [40, 36, 18, 15, 11, 9, 4].map((n, i) => act(n, 30 + i * 2))
const back = rows((i) => ({ ctl: i > 18 ? 20 + (i - 18) * 0.3 : 18 + i * 0.1, tsb: 6, steps: 9000 + (i === 2 ? 5000 : 0), sleepH: i ? 7.2 : 5.6, hrv: 40 + (i % 3), rhr: 52 + (i % 2) }))

describe('Coach im Bericht', () => {
  it('Rückkehr nach einer Pause: Stand, Pause, Tempo des Rückgangs, letzte Nacht', () => {
    const c = run(back, BACK)!
    expect(c.head).toMatch(/wieder dabei|wieder drin/)
    expect(c.now[0]).toContain('Nach gut zwei Wochen Pause bist du seit dem 12.12. wieder am Start. Seitdem hast du schon fünfmal auf dem Rad gesessen')
    expect(c.now[0]).toContain('sinken nur noch langsam')
    expect(c.now[1]).toMatch(/Rechnerisch bist du ausgeruht.*war mit 5:36 Stunden ziemlich kurz/)
    expect(c.week.text).toContain('Du warst einmal dran, am Samstag mit 42 Minuten auf dem Rad.')
    expect(c.week.text).toContain('am Montag sogar mit 14.000 Schritten')
    expect(c.tips[0]).toMatchObject({ icon: 'go' })
  })
  it('der Text ändert sich mit dem Tag', () => {
    const a = run(back, BACK)!
    const b = run(back.map((r) => (r.date === DAY ? { ...r, sleepH: 8.4 } : r)), [...BACK, act(0, 45)])!
    expect(b.week.text).not.toBe(a.week.text)
    expect(b.week.text).toContain('heute mit 45 Minuten')
    expect(b.now[1]).toContain('also mehr als sonst')
  })
  it('Ausblick: gleiche Rechnung wie „Was wäre, wenn“, kleinste Zahl zum Halten', () => {
    expect(ahead(30, 30)[28]).toBeCloseTo(30)
    expect(ahead(40, 0)[28]).toBeCloseTo(40 * Math.exp(-28 / 42), 6)
    const c = run(rows(() => ({ ctl: 24 })), every(4, 60))!
    // 7 Einheiten in 28 Tagen × 60 = 15 am Tag; drei pro Woche = 25,7
    expect(c.way!.usual[28]).toBeCloseTo(24 + (15 - 24) * (1 - Math.exp(-28 / 42)), 6)
    expect(c.way!.n).toBe(3)
    expect(c.way!.text).toContain('Mit drei Einheiten die Woche, so lang wie sonst auch, drehst du das um')
    expect(c.tips.map((t) => t.title)).toContain('Versuch mal drei Einheiten die Woche')
    // zu weit weg zum Halten: höchstens zwei Einheiten mehr, ehrlich als Bremse benannt
    const far = run(rows(() => ({ ctl: 45 })), every(4, 60))!
    expect(far.way!.n).toBe(3)
    expect(far.way!.text).toContain('Mit drei Einheiten die Woche, so lang wie sonst auch, wären es immerhin')
  })
  it('steigende Fitness: kein Tipp zum Halten', () => {
    const c = run(rows((i) => ({ ctl: 25 - i * 0.3, tsb: -4 })), every(2, 60, 60))!
    expect(c.head).toMatch(/bergauf|richtig gut/)
    expect(c.now[0]).toContain('deine Fitnesspunkte sind in den letzten zwei Wochen gestiegen')
    expect(c.tips.some((t) => t.icon === 'rhythm')).toBe(false)
  })
  it('Warnzeichen gehen vor: Tempo raus, keine Aufforderung zu trainieren', () => {
    const c = run(rows((i) => ({ ctl: 30, tsb: 5, hrv: 50 + (i % 3) - (i < 7 ? 12 : 0) })), every(5, 40, 60, 4))!
    expect(c.now[1]).toContain('Die HRV ist zuletzt schlechter als sonst.')
    expect(c.tips[0].icon).toBe('rest')
    expect(c.tips.some((t) => t.icon === 'go')).toBe(false)
  })
  it('Tageslimit erreicht und freier Tag laut Kalender', () => {
    expect(run(back, BACK, { stop: 'Dein Limit für heute ist erreicht.' })!.tips[0].title).toBe('Für heute reicht’s')
    expect(run(back, BACK, { free: ago(-1) })!.tips[0].why).toContain('Morgen hast du frei')
    expect(run(back, BACK)!.tips[0].why).not.toContain('frei')
  })
  it('krank oder zurückgeblättert: keine Tipps, bei Krankheit kein Ausblick', () => {
    const s = run(back, BACK, { phase: 'sick' })!
    expect(s.head).toContain('gesund')
    expect([s.tips, s.way]).toEqual([[], null])
    expect(run(back, BACK, { now: false })!.tips).toEqual([])
    expect(all(run(back, BACK, { now: false })).join(' ')).not.toMatch(/heute|gestern/)
  })
  it('gesperrte Aufnahme ohne Sportart beendet die Pause, zählt aber nicht', () => {
    const stub = { ...act(27, 1, 4), type: '' } as Activity
    expect(run(back, [...BACK, stub])!.now[0]).toContain('Nach acht Tagen Pause')
  })
  it('Worte', () => {
    expect([7, 12, 14, 26, 95].map(pauseWord)).toEqual(['sieben Tagen', 'zwölf Tagen', 'zwei Wochen', 'gut drei Wochen', 'über drei Monaten'])
    expect([0, 1, 4, 9].map((n) => when(ago(n), DAY, true))).toEqual(['heute', 'gestern', 'am Samstag', 'am 21.12.'])
    expect(monthEnd('2026-12-31')).toBe('Ende Januar')
  })
  it('ohne Daten nichts', () => expect(run(rows(() => ({})))).toBeNull())
  it('jede Lage: kurz je Abschnitt, saubere Sätze', () => {
    const seen = new Set<string>()
    for (const phase of [null, 'rest'] as const) for (const slope of [-0.3, 0, 0.3]) for (const tsb of [-35, -10, 0, 8]) for (const step of [1, 2, 4, 9, 40]) for (const from of [0, 5, 12]) for (const hrv of [-12, 0, 12]) for (const sleep of [5.9, 8.1]) {
      const c = run(rows((i) => ({ ctl: 30 - i * slope, tsb, steps: step === 4 ? 4000 : 9000, sleepH: sleep + (i % 2) * 0.1, rhr: 50 + (i % 3), hrv: 50 + (i % 3) + (i < 7 ? hrv : 0) })), every(step, 40, 60, from), { phase })!
      const l = all(c)
      for (const t of l) {
        expect(inspect(t, { claims: [], missing: [] }), t).toEqual([])
        expect(t).not.toMatch(/undefined|NaN|null| {2}|\.\.|,,| \.|[^\d]\.,/)
        expect(t.split(' ').length, t).toBeLessThanOrEqual(65)
        expect(t).toMatch(/^[A-ZÄÖÜ].*[^ ]$/)
      }
      expect(c.tips.length).toBeLessThanOrEqual(3)
      seen.add(l.join('\n'))
    }
    if (import.meta.env.VITE_SHOW) { const s = [...seen]; for (let k = 0; k < 9; k++) console.log(s[Math.floor((k * s.length) / 9)] + '\n') ; console.log(all(run(back, BACK)).join('\n')) }
  })
})
