import { describe, expect, it } from 'vitest'
import { dutyForm, dutyWeek, longRun, streakAt, trainWindow } from './duty'
import { toShifts } from './shifts'

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
const F = (d: number) => ({ title: 'Frühdienst', begin: at(d, 8), end: at(d, 15, 30) })
const S = (d: number) => ({ title: 'Spätdienst', begin: at(d, 13), end: at(d, 20) })
const N = (d: number) => ({ title: 'Nachtdienst', begin: at(d, 20), end: at(d + 1, 6) })
// erfundene Woche 6. bis 11.12.
const week = toShifts([S(6), F(7), S(8), F(9), S(10), S(11)])

describe('Dienst und Belastung', () => {
  it('zählt Dienste in Folge und Stunden', () => {
    expect(streakAt(week, '2026-12-11')).toBe(6)
    expect(streakAt(week, '2026-12-05')).toBe(0)
    expect(dutyWeek(week, '2026-12-11')).toEqual({ n: 6, hours: 43 })
  })
  it('Abschlag erst ab dem 6. Dienst, bei kurzem Wechsel und vor Nachtdienst', () => {
    expect(dutyForm(week, '2026-12-10')).toBeNull()
    expect(dutyForm(week, '2026-12-11')?.factor).toBe(0.8)
    // Spät bis 20 Uhr, Früh ab 8 Uhr = 12 h, kein kurzer Wechsel
    expect(dutyForm(week, '2026-12-07')).toBeNull()
    expect(dutyForm(toShifts([{ ...S(6), end: at(6, 22) }, F(7)]), '2026-12-07')?.why).toContain('10 Stunden')
    expect(dutyForm(toShifts([N(20)]), '2026-12-20')?.factor).toBe(0.7)
    expect(dutyForm(week, '2026-12-05')).toBeNull()
  })
  it('warnt vorab vor einer langen Serie', () => {
    expect(longRun(week, '2026-12-05', '2026-12-31')).toEqual({ n: 6, from: '2026-12-06', to: '2026-12-11' })
    expect(longRun(week.slice(1), '2026-12-05', '2026-12-31')).toBeNull()
  })
  it('Fenster: Frühdienst danach, Spätdienst davor, Nachtdienst vor dem Vorschlaf', () => {
    // Bett 22:45 (−75), Aufstehen 7 Uhr
    expect(trainWindow(week[1], 420, -75)).toEqual({ from: 975, to: 1245, hardUntil: 1125 })
    expect(trainWindow(week[0], 420, -75)).toEqual({ from: 450, to: 720, hardUntil: 720 })
    expect(trainWindow(toShifts([N(20)])[0], 420, 405)?.to).toBe(20 * 60 - 150)
    expect(trainWindow(toShifts([{ title: 'Dienst', begin: at(20, 8), end: at(20, 20) }])[0], 420, -75)).toBeNull()
  })
})
