import { describe, expect, it } from 'vitest'
import { fitLabels, startOf, toBuckets, unitFor, zeroTicks } from './buckets'

const days = (from: string, n: number, v: (i: number) => number | null = (i) => i) =>
  Array.from({ length: n }, (_, i) => ({ date: new Date(Date.parse(from + 'T12:00:00Z') + i * 864e5).toISOString().slice(0, 10), v: v(i) }))

describe('Zeiträume zusammenfassen', () => {
  it('wählt eine Einheit, bei der die Zahl der Säulen lesbar bleibt', () => {
    expect([unitFor(7, 741), unitFor(30, 741), unitFor(90, 741), unitFor(365, 741), unitFor(-1, 741), unitFor(-1, 5900)]).toEqual(['day', 'day', 'week', 'month', 'quarter', 'year'])
    for (const n of [30, 90, 365, 741, 1500, 6000]) {
      const u = unitFor(-1, n)
      expect(toBuckets(days('2010-01-01', n), u, 'avg').length).toBeLessThanOrEqual(31)
    }
  })
  it('Woche beginnt am Montag, auch über den Jahreswechsel', () => {
    expect(startOf('2026-01-01', 'week')).toBe('2025-12-29')
    expect(startOf('2026-12-30', 'quarter')).toBe('2026-10-01')
    expect(toBuckets(days('2025-12-29', 7), 'week', 'avg')[0].full).toBe('Woche vom 29.12. bis 4.1.2026')
  })
  it('Mittel nur über Tage mit Wert, Summe über alle', () => {
    const d = days('2026-06-01', 7, (i) => (i < 2 ? null : 10))
    expect(toBuckets(d, 'week', 'avg')[0]).toMatchObject({ v: 10, n: 5, open: false })
    expect(toBuckets(d, 'week', 'sum')[0].v).toBe(50)
  })
  it('lässt einen angeschnittenen ersten Zeitraum weg und merkt sich den laufenden', () => {
    const b = toBuckets(days('2026-05-20', 40), 'month', 'avg', true)
    expect(b.map((x) => x.a)).toEqual(['Jun'])
    expect(b[0].open).toBe(true)
    expect(toBuckets(days('2026-05-20', 40), 'month', 'avg')).toHaveLength(2)
  })
  it('mischt nie zwei Uhren in einem Mittel', () => {
    const d = days('2026-06-01', 4, (i) => (i < 2 ? 80 : 40)).map((x, i) => ({ ...x, old: i < 2 }))
    expect(toBuckets(d, 'week', 'avg')[0]).toMatchObject({ v: 40, n: 2, old: false })
  })
  it('kein Wert bleibt leer', () => {
    expect(toBuckets(days('2026-06-01', 3, () => null), 'day', 'avg').every((x) => x.v === null)).toBe(true)
  })
})

describe('Achse und Beschriftung', () => {
  it('beginnt bei 0 und reicht bis zum größten Wert', () => {
    expect(zeroTicks(16.2, 7)).toEqual([0, 7, 14, 21])
    expect(zeroTicks(0)).toEqual([0, 0.5, 1])
    for (const m of [0.4, 3, 7, 88, 412, 12345]) {
      const t = zeroTicks(m)
      expect(t.at(-1)!).toBeGreaterThanOrEqual(m)
      expect(t.length).toBeLessThanOrEqual(4)
    }
  })
  it('setzt wichtige Zahlen zuerst und lässt keine überlappen', () => {
    const on = fitLabels([0, 10, 20, 30], [16, 16, 16, 16], [3, 0, 1, 2])
    expect([...on].sort()).toEqual([0, 3])
  })
})
