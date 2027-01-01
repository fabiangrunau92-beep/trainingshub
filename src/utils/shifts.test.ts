import { describe, expect, it } from 'vitest'
import { fetchDays, nextFetchMin, wakeOn, afterNightStats, classify, nightEndingOn, nightPlan, toShifts, wakeForShift, localDay } from './shifts'

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()

describe('Dienste aus dem Kalender', () => {
  it('erkennt Fabians Titel', () => {
    expect(classify({ title: 'Frühdienst', begin: at(22, 8), end: at(22, 15, 30) })?.kind).toBe('frueh')
    expect(classify({ title: 'Spätdienst', begin: at(26, 13), end: at(26, 20) })?.kind).toBe('spaet')
    expect(classify({ title: 'Z Dienst', begin: at(21, 9), end: at(21, 17) })?.kind).toBe('tag')
    expect(classify({ title: 'Nachtdienst', begin: at(21, 20), end: at(22, 6) })?.kind).toBe('nacht')
    expect(classify({ title: 'Dienst', begin: at(21, 21), end: at(22, 7) })?.kind).toBe('nacht')
  })
  it('ignoriert Erinnerungen, Urlaub und Ganztägiges', () => {
    expect(classify({ title: 'Email Dienstplan Optionen', begin: at(13, 0), end: at(14, 0), allDay: true })).toBeNull()
    expect(classify({ title: 'Medikamente faxen', begin: at(22, 8), end: at(22, 8, 30) })).toBeNull()
    expect(classify({ title: 'Urlaub', begin: at(23, 9), end: at(23, 17) })).toBeNull()
    expect(classify({ title: 'Dienstbesprechung', begin: at(23, 9), end: at(23, 10) })).toBeNull()
  })
  it('Weckzeit 1 h vor Dienstbeginn, später Dienst = freier Morgen', () => {
    const f = classify({ title: 'Frühdienst', begin: at(22, 8), end: at(22, 15, 30) })!
    expect(wakeForShift(f, 6 * 60)).toBe(7 * 60)
    const s = classify({ title: 'Spätdienst', begin: at(26, 13), end: at(26, 20) })!
    expect(wakeForShift(s, 6 * 60)).toBeNull()
  })
  it('Nachtdienst: Bett nach Heimweg, Vorschlaf vor Dienst', () => {
    const n = classify({ title: 'Nachtdienst', begin: at(21, 20), end: at(22, 6) })!
    const p = nightPlan(n, 7.5)
    expect(p.bedMin).toBe(6 * 60 + 45)
    expect(p.wakeMin).toBe(6 * 60 + 45 + 450 + 15)
    expect(p.napMin).toBe(17 * 60 + 30)
    const all = toShifts([{ title: 'Nachtdienst', begin: at(21, 20), end: at(22, 6) }])
    expect(nightEndingOn(all, localDay(at(22, 12)))?.kind).toBe('nacht')
  })
  it('vergleicht nur mit eigenen Tagen nach Nachtdiensten', () => {
    const all = toShifts([
      { title: 'Nachtdienst', begin: at(10, 20), end: at(11, 6) },
      { title: 'Nachtdienst', begin: at(14, 20), end: at(15, 6) },
      { title: 'Nachtdienst', begin: at(21, 20), end: at(22, 6) },
    ])
    const rec: Record<string, number> = { [localDay(at(11, 12))]: 30, [localDay(at(15, 12))]: 40, [localDay(at(22, 12))]: 20 }
    expect(afterNightStats(all, (d) => rec[d] ?? null, localDay(at(22, 12)))).toEqual({ n: 2, avg: 35 })
  })
})

describe('Morgen-Abruf', () => {
  const night = toShifts([{ title: 'Nachtdienst', begin: at(21, 20), end: at(22, 6) }])
  it('normaler Tag: 45 min nach dem Aufstehen', () => {
    expect(nextFetchMin([], new Date(2026, 11, 22, 5, 0), 360, 7.5)).toBe(405)
  })
  it('nach dem Nachtdienst erst nach dem Tagschlaf', () => {
    expect(nextFetchMin(night, new Date(2026, 11, 22, 6, 30), 360, 7.5)).toBe(6 * 60 + 45 + 450 + 15 + 45)
    // am Vorabend geplant: heutiger Morgen vorbei, morgen endet der Nachtdienst
    expect(nextFetchMin(night, new Date(2026, 11, 21, 18, 0), 360, 7.5)).toBe(6 * 60 + 45 + 450 + 15 + 45)
    // danach wieder normal
    expect(nextFetchMin(night, new Date(2026, 11, 22, 20, 0), 360, 7.5)).toBe(405)
    // je Datum: der Nachmittag nach dem Nachtdienst gilt nur für diesen Tag
    const d = fetchDays(night, new Date(2026, 11, 21, 18, 0), 360, 7.5)
    expect([d['2026-12-22'], d['2026-12-23']]).toEqual([6 * 60 + 45 + 450 + 15 + 45, 405])
  })
  it('Frühdienst: eine Stunde vor Dienstbeginn aufstehen', () => {
    const f = toShifts([{ title: 'Frühdienst', begin: at(23, 7), end: at(23, 15) }])
    expect(wakeOn(f, '2026-12-23', 420, 8)).toBe(360)
  })
})
