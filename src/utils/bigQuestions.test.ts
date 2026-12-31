import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { addDaysIso } from './biometricsEngine'
import { bigQuestions, type BigId, type BigInput } from './bigQuestions'
import type { Shift } from './shifts'

const T = '2026-06-30', N = 365
/** wiederholbarer Zufall */
const rnd = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5 }
const make = (f: (i: number, r: () => number) => Partial<DailyRow>, seed = 7): DailyRow[] => { const r = rnd(seed); return Array.from({ length: N }, (_, i) => ({ date: addDaysIso(T, i - N + 1), era: 0, recovery: 60, hrv: 50 + 8 * r(), rhr: 52 + 3 * r(), sleepH: 7 + 2.4 * r(), load: 0, steps: null, ...f(i, r) }) as DailyRow) }
const input = (rows: DailyRow[], p: Partial<BigInput> = {}): BigInput => ({ today: T, acts: [], rows, shifts: [], answers: [], moods: [], ...p })
const get = (id: BigId, i: BigInput) => bigQuestions(i).find((x) => x.id === id)!

describe('Fünf Fragen', () => {
  it('findet die Schlafgrenze, ab der die Werte besser sind', () => {
    const x = get('sleep', input(make((_, r) => { const sleepH = 7 + 2.4 * r(); return { sleepH, hrv: (sleepH >= 7 ? 54 : 46) + 6 * r() } })))
    expect(x.state).toBe('clear')
    expect(x.t).toContain('Ab etwa 7 Stunden')
  })
  it('Zufall ergibt fast nie eine klare Antwort', () => {
    let hits = 0
    for (let s = 1; s <= 40; s++) {
      const rows = make((_, r) => ({ load: r() > 0.1 ? 40 + 60 * (r() + 0.5) : 0 }), s * 97), r = rnd(s * 31)
      hits += bigQuestions(input(rows, { moods: rows.slice(-60).map((x) => ({ day: x.date, v: r() > 0.2 ? 2 : 4 })) })).filter((x) => x.state === 'clear').length
    }
    // 40 Läufe mit je 4 auswertbaren Fragen
    expect(hits).toBeLessThanOrEqual(5)
  })
  it('Erholungsdauer: erster Morgen mit normalem Wert', () => {
    const rows = make((i, r) => ({ load: i % 7 === 0 ? 120 : i % 7 === 4 ? 30 : 0, hrv: (i % 7 === 1 ? 38 : i % 7 === 2 ? 44 : 52) + 4 * r() }))
    expect(get('rest', input(rows)).t).toContain('am 3. Morgen im Schnitt wieder normal')
  })
  it('Wochenpensum: starke Wochen mit schlechteren Werten danach', () => {
    // Wochen wie in der Auswertung: enden 3 Tage vor heute
    const rows = make((i, r) => { const w = Math.floor((N - 1 - i - 3) / 7), hard = w % 3 === 0; const k = (N - 1 - i - 3 + 700) % 7; return { load: hard ? 90 : 30, hrv: ((w + 1) % 3 === 0 && k >= 4 ? 38 : 52) + 4 * r() } })
    expect(get('week', input(rows)).state).toBe('clear')
  })
  it('Warnzeichen: HRV fällt vor schlechten Tagen', () => {
    const rows = make((i, r) => ({ hrv: ([7, 8, 9].includes(i % 10) ? 40 : 52) + 4 * r() }))
    const x = get('signs', input(rows, { moods: rows.slice(-120).map((d, k) => ({ day: d.date, v: (N - 120 + k) % 10 === 0 ? 1.5 : 4 })) }))
    expect(x.t).toContain('niedrigere HRV')
  })
  it('sagt bei zu wenig Daten, was fehlt', () => {
    const l = bigQuestions(input(make(() => ({})).slice(-12)))
    expect(l.map((x) => x.state)).toEqual(['open', 'open', 'open', 'open', 'open'])
    expect(l[2].t).toContain('Dienstplan')
    const s = Array.from({ length: 3 }, (_, k) => ({ day: addDaysIso(T, -k * 3 - 1), kind: 'nacht', title: 'Nachtdienst', start: 0, end: 0 })) as unknown as Shift[]
    expect(get('duty', input(make(() => ({})).slice(-12), { shifts: s.reverse() })).t).toMatch(/je Dienstart.*Nachtdienst 3/)
  })
})
