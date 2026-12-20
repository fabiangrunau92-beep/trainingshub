import { describe, expect, it } from 'vitest'
import { sleepBank } from './sleepBank'
import { progress, rankOf, weeklyLoadFor } from './rank'
import { lnCv, slopePerWeek } from './hrv'
import { addDaysIso, type WellnessDay } from './biometricsEngine'

const wd = (date: string, p: Partial<WellnessDay> = {}): WellnessDay => ({ date, hrv: null, restingHR: null, sleepSecs: null, sleepScore: null, ...p }) as WellnessDay
const END = '2026-12-20'

describe('Schlafkonto', () => {
  it('7 h statt 8 h jede Nacht → Schuld, neueste Nacht voll gewichtet', () => {
    const days = Array.from({ length: 14 }, (_, i) => wd(addDaysIso(END, -i), { sleepSecs: 7 * 3600 }))
    const b = sleepBank(days, [], END)
    expect(b.measured).toBe(14)
    expect(b.week).toBe(-7)
    expect(b.balanceH).toBeLessThan(-7)
    expect(b.balanceH).toBeGreaterThan(-14)
    expect(b.level).toBe('hoch')
  })
  it('Überschuss max. +1 h je Nacht, fehlende Nächte zählen nicht', () => {
    const b = sleepBank([wd(END, { sleepSecs: 11 * 3600 })], [], END)
    expect(b.measured).toBe(1)
    expect(b.balanceH).toBe(1)
    expect(b.level).toBe('gut')
  })
})

describe('Status-Stufen', () => {
  it('Grenzen', () => {
    expect(rankOf(0).name).toBe('Einsteiger')
    expect(rankOf(35).name).toBe('Amateursportler')
    expect(rankOf(55).name).toBe('Ambitionierter Sportler')
    expect(rankOf(130).name).toBe('Profi')
  })
  it('Halten = 7 × CTL', () => {
    expect(weeklyLoadFor(40, 0)).toBe(280)
    expect(weeklyLoadFor(40, 2)).toBeGreaterThan(280)
  })
  it('Fortschritt und ETA', () => {
    const days = Array.from({ length: 30 }, (_, i) => wd(addDaysIso(END, -29 + i), { ctl: 25 + i * 0.3 } as Partial<WellnessDay>))
    const p = progress(days, [], END)!
    expect(p.rank.name).toBe('Amateursportler')
    expect(p.next?.name).toBe('Ambitionierter Sportler')
    expect(p.etaWeeks).toBeGreaterThan(0)
  })
})

describe('HRV-Analyse', () => {
  it('CV 0 bei konstanter HRV, Steigung', () => {
    expect(lnCv([50, 50, 50, 50, 50])).toBeCloseTo(0)
    expect(lnCv([50, 50])).toBeNull()
    expect(slopePerWeek([1, 2, 3, 4, 5, 6, 7])).toBeCloseTo(7)
  })
})

import { records, clock } from './records'
describe('Bestleistungen', () => {
  it('längste Fahrt, höchste Form, Summen', () => {
    const a = (id: string, date: string, type: string, km: number) => ({ id, date, start: date + 'T08:00:00', type, name: '', durationSec: km * 120, distanceM: km * 1000, load: km, hrZoneSecs: null, hrZones: null, powerZoneSecs: null, powerZones: null, ftp: null, avgHr: null, maxHr: null, kcal: null })
    const rec = records([a('1', '2024-05-01', 'Ride', 80), a('2', '2026-01-01', 'Ride', 40), a('3', '2025-01-01', 'Run', 12)], [wd('2024-05-02', { ctl: 55 } as never), wd('2026-01-02', { ctl: 40 } as never)])
    expect(rec.ride[0]).toMatchObject({ k: 'Längste Fahrt', v: 80, date: '2024-05-01' })
    expect(rec.run[0].v).toBe(12)
    expect(rec.form.peak).toMatchObject({ v: 55, date: '2024-05-02' })
    expect(rec.form.now).toBe(40)
    expect(rec.totals.n).toBe(3)
    expect(clock(1581)).toBe('26:21')
    expect(clock(3725)).toBe('1:02:05')
  })
})

import { band, league } from './rank'
describe('Liga', () => {
  it('Band stufenlos', () => {
    expect(band(2.6, [0, 2.0, 2.6, 3.2, 3.8, 4.4, 5.0, 5.8])).toBe(2)
    expect(band(2.9, [0, 2.0, 2.6, 3.2, 3.8, 4.4, 5.0, 5.8])).toBeCloseTo(2.5)
  })
  it('2,8 W/kg + CTL 50 → Ambitionierter Hobbysportler', () => {
    const l = league({ wkg: 2.8, ctl: 50, vo2: null, sex: 'M', age: 34 })!
    expect(l.name).toBe('Ambitionierter Hobbysportler')
    expect(l.markers).toHaveLength(2)
  })
  it('ohne Marker → null', () => {
    expect(league({ wkg: null, ctl: null, vo2: null, sex: 'M', age: null })).toBeNull()
  })
})

import { bedtime, deltaIfBed, toClock, toMin, usualWake } from './sleepPlan'
describe('Schlafplan', () => {
  const wake = ['', '06:00', '06:00', '06:00', '06:00', '06:00', '']
  it('Arbeitstag: 06:00 − 8 h − 15 min = 21:45', () => {
    const b = bedtime(wake, 1, 8, 0)
    expect(toClock(b.bedMin)).toBe('21:45')
    expect(deltaIfBed(b, toMin('22:45'))).toBeCloseTo(-1)
    expect(deltaIfBed(b, toMin('21:45'))).toBeCloseTo(0)
  })
  it('freier Tag: ausschlafen nach Schuld, max +2 h', () => {
    expect(usualWake(wake)).toBe(360)
    expect(toClock(bedtime(wake, 6, 8, 5).wakeMin)).toBe('08:00')
    expect(toClock(bedtime(wake, 0, 8, 0.5).wakeMin)).toBe('07:00')
  })
})
