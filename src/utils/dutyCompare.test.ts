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
  it('Fabians echte Tage ab 13.12.: Früh reicht, Spät am 1.1. komplett, Z offen', () => {
    const shifts = toShifts([Z(9), F(11), F(12), F(13), F(16), S(17), F(18), Z(21), F(22), S(26), F(27), S(28), F(29), S(30), S(31)])
    const v: [number, number, number][] = [[423, 34, 57], [508, 42, 55], [369, 35, 57], [491, 34, 57], [428, 39, 52], [435, 32, 56], [374, 47, 52], [332, 38, 55], [445, 38, 55], [435, 31, 57], [424, 37, 53], [415, 45, 53], [335, 48, 53], [434, 33, 56]]
    const list = dutyCompare(shifts, v.map(([m, hrv, rhr], i) => row(`2026-12-${13 + i}`, { sleepH: m / 60, hrv, rhr })))
    expect(list.map((x) => [x.group, x.nights, x.readyOn])).toEqual([['frueh', 5, null], ['spaet', 1, '2027-01-01'], ['tag', 1, null], ['frei', 7, null]])
    expect(list[0].after.hrv?.mean).toBeCloseTo(39.8)
    expect(list[3].after.hrv?.mean).toBeCloseTo(38.7, 1)
    expect(Object.values(list[0].diff).some((d) => d?.clear)).toBe(false)
    expect(groupName('tag', shifts)).toBe('Z\u2011Dienst')
  })
})
