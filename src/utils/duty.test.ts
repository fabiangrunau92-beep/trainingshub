import { describe, expect, it } from 'vitest'
import { addDaysIso } from './biometricsEngine'
import { dutyEffects, dutyForm, dutyVerdict, dutyWeek, longRun, streakAt, trainWindow } from './duty'
import { toShifts } from './shifts'

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
const F = (d: number) => ({ title: 'Frühdienst', begin: at(d, 8), end: at(d, 15, 30) })
const S = (d: number) => ({ title: 'Spätdienst', begin: at(d, 13), end: at(d, 20) })
const N = (d: number) => ({ title: 'Nachtdienst', begin: at(d, 20), end: at(d + 1, 6) })
// Fabians Woche 26. bis 31.12.
const week = toShifts([S(26), F(27), S(28), F(29), S(30), S(31)])

describe('Dienst und Belastung', () => {
  it('zählt Dienste in Folge und Stunden', () => {
    expect(streakAt(week, '2026-12-31')).toBe(6)
    expect(streakAt(week, '2026-12-25')).toBe(0)
    expect(dutyWeek(week, '2026-12-31')).toEqual({ n: 6, hours: 43 })
  })
  it('Abschlag erst ab dem 6. Dienst, bei kurzem Wechsel und vor Nachtdienst', () => {
    expect(dutyForm(week, '2026-12-30')).toBeNull()
    expect(dutyForm(week, '2026-12-31')?.factor).toBe(0.8)
    // Spät bis 20 Uhr, Früh ab 8 Uhr = 12 h, kein kurzer Wechsel
    expect(dutyForm(week, '2026-12-27')).toBeNull()
    expect(dutyForm(toShifts([{ ...S(26), end: at(26, 22) }, F(27)]), '2026-12-27')?.why).toContain('10 Stunden')
    expect(dutyForm(toShifts([N(20)]), '2026-12-20')?.factor).toBe(0.7)
    expect(dutyForm(week, '2026-12-25')).toBeNull()
  })
  it('warnt vorab vor einer langen Serie', () => {
    expect(longRun(week, '2026-12-25', '2027-01-20')).toEqual({ n: 6, from: '2026-12-26', to: '2026-12-31' })
    expect(longRun(week.slice(1), '2026-12-25', '2027-01-20')).toBeNull()
  })
  it('Fenster: Frühdienst danach, Spätdienst davor, Nachtdienst vor dem Vorschlaf', () => {
    // Bett 22:45 (−75), Aufstehen 7 Uhr
    expect(trainWindow(week[1], 420, -75)).toEqual({ from: 975, to: 1245, hardUntil: 1125 })
    expect(trainWindow(week[0], 420, -75)).toEqual({ from: 450, to: 720, hardUntil: 720 })
    expect(trainWindow(toShifts([N(20)])[0], 420, 405)?.to).toBe(20 * 60 - 150)
    expect(trainWindow(toShifts([{ title: 'Dienst', begin: at(20, 8), end: at(20, 20) }])[0], 420, -75)).toBeNull()
  })
  it('vergleicht den Morgen danach und braucht genug Tage', () => {
    const l = toShifts([1, 3, 5, 7, 9, 11].map(S))
    const rows = Array.from({ length: 12 }, (_, i) => {
      const date = addDaysIso('2026-12-02', i)
      const afterDuty = i % 2 === 0
      return { date, recovery: (afterDuty ? 50 : 70) + (i % 3), sleepH: 7 + (i % 3) * 0.1 }
    })
    const e = dutyEffects(l, rows)
    expect(e.map((x) => x.group)).toEqual(['spaet', 'frei'])
    expect(e[0].recovery?.n).toBe(6)
    expect(dutyVerdict(e)).toContain('Spätdienst ist die Erholung im Schnitt 20 Punkte niedriger')
    expect(dutyVerdict(dutyEffects(l, rows.slice(0, 6)))).toBeNull()
  })
})
