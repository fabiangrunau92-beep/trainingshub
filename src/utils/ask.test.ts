import { describe, expect, it } from 'vitest'
import { ask, ASK_EXAMPLES, normalize, parseAsk, type AskAnswer } from './ask'
import type { Activity, WellnessDay } from './biometricsEngine'

const T = '2026-12-28' // Montag
let n = 0
const A = (date: string, type: string, km: number, min: number, x: Partial<Activity> = {}) => ({ id: `a${n++}`, date, start: date, type, name: `${type} ${date}`, distanceM: km * 1000, durationSec: min * 60, load: 50, ...x }) as Activity
const W = (date: string, x: Partial<WellnessDay>) => ({ date, ...x }) as WellnessDay
const activities = [
  A('2024-07-10', 'Ride', 100, 240),
  A('2025-06-01', 'Ride', 60, 120),
  A('2025-12-30', 'Ride', 500, 900),
  A('2026-03-04', 'Run', 10, 60),
  A('2026-03-20', 'Run', 5, 25),
  A('2026-06-07', 'Ride', 55, 110),
  A('2026-12-21', 'VirtualRide', 25, 45, { indoor: true }),
  A('2026-12-26', 'VirtualRide', 16, 30, { indoor: true }),
  A('2026-12-27', 'Walk', 3, 40),
  A('2026-12-27', 'Run', 0, 20, { distanceM: null }),
]
const wellness = [
  ...Array.from({ length: 30 }, (_, i) => W(new Date(Date.UTC(2026, 10, 29 + i)).toISOString().slice(0, 10), { sleepSecs: (i % 3 ? 7 : 5) * 3600, steps: 8000, hrv: 40 + (i % 5), restingHR: 50 + (i % 2) })),
]
const Q = (s: string) => ask(s, { activities, wellness }, T) as AskAnswer
const P = (s: string) => { const r = parseAsk(s, T); if ('fail' in r) throw new Error(r.fail); return r }

describe('Frag deine Daten', () => {
  it('schreibt Umlaute, Tausender und Komma einheitlich', () => expect(normalize('Über 10.000 Schritte, 7,5 Stunden?')).toBe(' ueber 10000 schritte 7.5 stunden '))
  it('versteht alle Beispiele ohne Rest', () => {
    for (const e of ASK_EXAMPLES) {
      expect(P(e).ignored, e).toEqual([])
      expect(Q(e).ok, e).toBe(true)
    }
  })
  it('letzte 0 Tage ist eine Rückfrage, kein Absturz', () => expect(Q('Kilometer in den letzten 0 Tagen gefahren').ok).toBe(false))
  it('letztes Wochenende am Samstag und Sonntag ist das der Vorwoche', () => {
    for (const d of ['2026-12-26', '2026-12-27']) {
      const r = parseAsk('Kilometer letztes Wochenende', d)
      expect('fail' in r ? null : r.q.periods[0]).toMatchObject({ from: '2026-12-19', to: '2026-12-20' })
    }
  })
  it('zählt Tage statt Einheiten, wenn nach Tagen gefragt ist', () => {
    const two = [A('2026-05-01', 'Ride', 20, 60), A('2026-05-01', 'Ride', 20, 60), A('2026-05-03', 'Ride', 20, 60)]
    const a = ask('An wie vielen Tagen bin ich 2026 Rad gefahren?', { activities: two, wellness }, T) as AskAnswer
    expect(a.big + a.unit).toBe('2Tage')
  })
  it('Vergleich pro Woche teilt durch den eigenen Zeitraum', () => {
    const l = [A('2025-01-01', 'Ride', 365, 600), A('2026-01-01', 'Ride', 362, 600)]
    const a = ask('Kilometer pro Woche 2025 und 2026 gefahren', { activities: l, wellness }, T) as AskAnswer
    expect(a.big + a.unit).toBe('7,0km')
  })
  it('Kilometer dieses Jahr, mit Vorjahr bis zum gleichen Tag', () => {
    const a = Q(ASK_EXAMPLES[0])
    expect(a.big + a.unit).toBe('96,0km')
    expect(a.text).toContain('3 Einheiten')
    // die Fahrt vom 30.12.2025 liegt nach dem 28.12. und zählt im Vergleich nicht
    expect(a.text).toContain('60,0 km')
  })
  it('längster Lauf, unter 6 Stunden, Monat, zuletzt', () => {
    expect(Q('Was war mein längster Lauf?').big).toBe('10,0')
    const s = Q(ASK_EXAMPLES[2])
    expect([s.big, s.unit]).toEqual(['10', 'Nächte'])
    expect(s.text).toContain('30 Nächte')
    expect(Q(ASK_EXAMPLES[3]).big).toBe('März 2026')
    expect(Q(ASK_EXAMPLES[4]).big).toBe('7.6.2026')
    expect(Q(ASK_EXAMPLES[5]).big).toBe('8.000')
  })
  it('Zeiträume', () => {
    const per = (s: string) => { const p = P(s + ' km gefahren').q.periods[0]; return [p.from, p.to] }
    expect(per('letzte Woche')).toEqual(['2026-12-21', '2026-12-27'])
    expect(per('letzten Monat')).toEqual(['2026-11-01', '2026-11-30'])
    expect(per('letzten 7 Tagen')).toEqual(['2026-12-22', T])
    expect(per('letzten 12 Monate')).toEqual(['2025-12-29', T])
    expect(per('im Sommer 2024')).toEqual(['2024-06-01', '2024-08-31'])
    expect(per('letzten Winter')).toEqual(['2025-12-01', '2026-02-28'])
    expect(per('seit März')).toEqual(['2026-03-01', T])
    expect(per('Februar 2024')).toEqual(['2024-02-01', '2024-02-29'])
    expect(per('letztes Wochenende')).toEqual(['2026-12-26', '2026-12-27'])
    expect(per('letzten Montag')).toEqual(['2026-12-21', '2026-12-21'])
  })
  it('Filter: Zwift, Wochentag, Vergleich', () => {
    expect(Q('Wie viele km auf Zwift?').big).toBe('41,0')
    expect(Q('Wie viele km bin ich 2026 draußen gefahren?').big).toBe('55,0')
    expect(Q('Wie viele km bin ich sonntags gefahren?').big).toBe('115')
    const c = Q('Mehr km gefahren 2026 oder 2025?')
    expect(c.bars.map((b) => Math.round(b.v!))).toEqual([96, 560])
    expect(c.text).toBe('Das sind 464 km weniger als 2025 (560 km).')
  })
  it('einzelnes Datum, Spanne, Vergleich mit einem Jahr', () => {
    expect(P('km am 24.12.2025').q.periods[0].from).toBe('2025-12-24')
    expect(P('km am 3. Mai').q.periods[0].from).toBe('2026-05-03')
    const p = P('km zwischen Oktober und Februar 2026').q.periods[0]
    expect([p.from, p.to]).toEqual(['2025-10-01', '2026-02-28'])
    expect(P('Bin ich mehr km als 2025 gefahren?').q.periods.map((x) => x.label)).toEqual(['2026', '2025'])
    expect(ask('km am 31.2.2026', { activities, wellness }, T).ok).toBe(false)
  })
  it('jetzt statt Schnitt aller Jahre, Nächte', () => {
    expect(Q('Wie hoch ist mein Ruhepuls?').text).toContain('gemessen heute')
    expect(Q('Was war meine kürzeste Nacht?').big).toBe('5:00')
  })
  it('Tempo beim Laufen als min/km, höchster Wert = schnellster', () => expect(Q('Was war mein schnellster Lauf?').big).toBe('5:00'))
  it('sagt, was fehlt und was nicht beachtet wurde', () => {
    expect(Q('Wie viele Kilometer bin ich gelaufen?').notes.join()).toContain('1 Einheit zählt nicht mit')
    expect(ask('Wie viele km bin ich mit Gegenwind gefahren?', { activities, wellness }, T)).toMatchObject({ ok: false, unknown: ['Gegenwind'] })
    expect(ask('Wie viele km bin ich mit Gegenwind gefahren?', { activities, wellness }, T, true)).toMatchObject({ ok: true, ignored: ['Gegenwind'] })
    expect(Q('Wie viele km bin ich 2020 gefahren?').notes.join()).toContain('beginnen am 10.7.2024')
  })
  it('rät nicht', () => {
    for (const s of ['Wie geht es dir?', 'Warum bin ich müde?', 'An wie vielen Tagen habe ich nicht trainiert?', 'Wann bin ich schlafen gegangen?', 'km im Januar 2030 gefahren', 'Wie viele Kilometer und Kalorien?', 'Meine besten 5 km', 'Wie oft bin ich vor 8 Uhr gelaufen?', 'Kilometer an Weihnachten', '']) expect(ask(s, { activities, wellness }, T).ok, s).toBe(false)
  })
  it('kein Treffer ist 0 und kein Fehler', () => expect(Q('Wie oft bin ich 2026 geschwommen?').big).toBe('0'))
})
