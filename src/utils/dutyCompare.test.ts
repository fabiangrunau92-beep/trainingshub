import { describe, expect, it } from 'vitest'
import { addDaysIso } from './biometricsEngine'
import { dutyCompare, dutyVerdict, groupName, type DutyRow } from './dutyCompare'
import { toShifts } from './shifts'

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
const F = (d: number) => ({ title: 'Frühdienst', begin: at(d, 8), end: at(d, 15, 30) })
const S = (d: number) => ({ title: 'Spätdienst', begin: at(d, 13), end: at(d, 20) })
const Z = (d: number) => ({ title: 'Z Dienst', begin: at(d, 9), end: at(d, 17) })
const row = (date: string, p: Partial<DutyRow> = {}): DutyRow => ({ date, recovery: null, sleepH: null, hrv: null, rhr: null, load: 0, ...p })

describe('Dienste im Vergleich', () => {
  // Spätdienst an ungeraden Tagen, Morgen danach = gerade Tage
  const l = toShifts([1, 3, 5, 7, 9, 11].map(S))
  const rows = (drop: number) =>
    Array.from({ length: 12 }, (_, i) => {
      const duty = i % 2 === 0
      return row(addDaysIso('2026-12-02', i), { recovery: (duty ? 70 - drop : 70) + (i % 3), sleepH: 7 + (i % 3) * 0.1, hrv: 45 + (i % 3), rhr: 52 + (i % 3), load: duty ? 0 : 40 })
    })
  it('ordnet den Morgen dem Dienst vom Vortag zu', () => {
    const [s, free] = dutyCompare(l, rows(20))
    expect([s.group, free.group]).toEqual(['spaet', 'frei'])
    expect(s.nights).toBe(6)
    expect(s.diff.recovery).toMatchObject({ d: -20, clear: true })
    expect(s.diff.hrv?.clear).toBe(false)
    // Last vom Diensttag selbst (ungerade Tage), nicht vom Morgen danach; Tag 1 liegt vor den Daten
    expect(s.load).toMatchObject({ n: 5, mean: 40 })
    expect(dutyVerdict([s, free], l)).toBe('Klarer Unterschied beim Spätdienst: Am Morgen danach ist die Erholung im Schnitt 20 Punkte niedriger als nach freien Tagen.')
  })
  it('meldet keinen Unterschied, wenn keiner da ist, und nichts bei zu wenig Nächten', () => {
    expect(dutyVerdict(dutyCompare(l, rows(0)), l)).toBe('Bisher macht es für deine Werte keinen klaren Unterschied, ob du Spätdienst oder frei hast.')
    expect(dutyVerdict(dutyCompare(l, rows(20).slice(0, 6)), l)).toBeNull()
  })
  it('Früh reicht, Spät am 22.12. komplett, Z offen', () => {
    // erfundene Dienste und Werte, Morgen vom 1. bis 14.12.
    const shifts = toShifts([F(1), F(2), F(4), F(6), S(7), F(9), Z(11), S(15), S(17), S(19), S(21)])
    const list = dutyCompare(shifts, Array.from({ length: 14 }, (_, i) => row(addDaysIso('2026-12-01', i), { sleepH: 7 + (i % 3) * 0.2, hrv: 50 + (i % 4), rhr: 60 + (i % 2) })))
    expect(list.map((x) => [x.group, x.nights, x.readyOn])).toEqual([['frueh', 5, null], ['spaet', 1, '2026-12-22'], ['tag', 1, null], ['frei', 6, null]])
    expect(list[0].after.hrv?.mean).toBeCloseTo(51.2)
    expect(list[3].after.hrv?.mean).toBeCloseTo(51.17, 1)
    expect(Object.values(list[0].diff).some((d) => d?.clear)).toBe(false)
    expect(groupName('tag', shifts)).toBe('Z\u2011Dienst')
  })
})
