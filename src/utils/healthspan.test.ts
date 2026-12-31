import { describe, expect, it } from 'vitest'
import { computeHealthspan, consistencyProxy, dayValues, fitnessAgeFrom, KAPPA, lnHazard, METRICS, neutral, rawDelta, REFERENCE, reserveMinutes, WEIGHTS, windowInputs, type HealthDay, type HealthspanInputs } from './healthspan'

const sumC = (c: Record<string, number | null>) => Object.values(c).reduce<number>((s, v) => s + (v ?? 0), 0)

describe('Kalibrierung', () => {
  it('Referenz-Mann 30 J. → 28,4 Jahre (Δ −1,6)', () => {
    const r = fitnessAgeFrom(REFERENCE.inputs, 30, 'M')
    expect(r.fitnessAge).toBe(28.4)
    expect(r.ageDelta).toBe(-1.6)
    expect(sumC(r.contributions)).toBeCloseTo(-1.6, 1)
  })
  it('Gewichte liegen in (0, 1]', () => {
    for (const k of METRICS) {
      expect(WEIGHTS[k]).toBeGreaterThan(0)
      expect(WEIGHTS[k]).toBeLessThanOrEqual(1)
    }
    expect(KAPPA).toBeGreaterThan(0)
  })
})

describe('Kurven', () => {
  it('Neutralpunkte ergeben t = 0', () => {
    for (const k of ['consistency', 'steps', 'zone13', 'zone45', 'strength', 'vo2max', 'rhr', 'lbm'] as const)
      expect(lnHazard(k, neutral(k, 40, 'M'), 40, 'M')).toBeCloseTo(0, 10)
    expect(rawDelta('sleep', 7, 30, 'M')).toBe(0)
  })
  it('Schlaf: Kurzschlaf Malus, Bonus bis −0,5 J., >9 h gekappt', () => {
    expect(rawDelta('sleep', 6, 30, 'M')).toBeCloseTo(Math.log(1.12) / Math.log(1.1))
    expect(rawDelta('sleep', 7.75, 30, 'M')).toBeCloseTo(-0.5)
    expect(rawDelta('sleep', 10, 30, 'M')).toBe(0)
  })
  it('Schritte und Kraft gekappt, Zone 4–5 steil am Anfang', () => {
    expect(rawDelta('steps', 25000, 30, 'M')).toBe(rawDelta('steps', 10000, 30, 'M'))
    expect(rawDelta('strength', 300, 30, 'M')).toBe(rawDelta('strength', 120, 30, 'M'))
    const first = rawDelta('zone45', 0, 30, 'M') - rawDelta('zone45', 10, 30, 'M')
    const later = rawDelta('zone45', 40, 30, 'M') - rawDelta('zone45', 50, 30, 'M')
    expect(first).toBeGreaterThan(later * 3)
  })
  it('Ruhepuls: ≤ Neutral = 0, +30 bpm ≈ 3× Risiko', () => {
    expect(lnHazard('rhr', 50, 30, 'M')).toBe(0)
    expect(Math.exp(lnHazard('rhr', 90, 30, 'M'))).toBeCloseTo(3, 5)
    expect(neutral('rhr', 30, 'F')).toBe(64)
  })
  it('VO2max-Norm interpoliert nach Alter und Geschlecht', () => {
    expect(neutral('vo2max', 35, 'M')).toBe(42)
    expect(neutral('vo2max', 22, 'F')).toBe(40)
  })
  it('LBM fehlt → kein Einfluss', () => {
    const r = fitnessAgeFrom({ ...REFERENCE.inputs, lbm: null }, 30, 'M')
    expect(r.contributions.lbm).toBeNull()
  })
})

const athlete: HealthspanInputs = { sleep: 8, consistency: 90, steps: 14000, zone13: 360, zone45: 70, strength: 120, vo2max: 62, rhr: 44, lbm: 88 }
const couch: HealthspanInputs = { sleep: 5.5, consistency: 45, steps: 2500, zone13: 0, zone45: 0, strength: 0, vo2max: 28, rhr: 82, lbm: 68 }

describe('Testfälle', () => {
  it('Extrem-Sportler 30 J. deutlich jünger, aber gedeckelt', () => {
    const r = fitnessAgeFrom(athlete, 30, 'M')
    expect(r.ageDelta).toBeLessThan(-4)
    expect(r.ageDelta).toBeGreaterThan(-12)
  })
  it('Couch-Potato 30 J. deutlich älter', () => {
    const r = fitnessAgeFrom(couch, 30, 'M')
    expect(r.ageDelta).toBeGreaterThan(6)
    expect(r.contributions.rhr!).toBeGreaterThan(0)
    expect(r.contributions.sleep!).toBeGreaterThan(0)
  })
})

const day = (i: number, p: Partial<HealthDay>): HealthDay => ({
  date: `2026-${String(Math.floor(i / 28) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
  sleepH: 7,
  consistency: 67,
  steps: 10900,
  zone13Min: 141 / 7,
  zone45Min: 6 / 7,
  strengthMin: 46 / 7,
  vo2max: 46.8,
  rhr: 58,
  lbm: 81,
  ...p,
})

describe('Zeitfenster und Pace of Aging', () => {
  it('unter 21 gültigen Tagen → INSUFFICIENT_DATA mit Wert aus vorhandenen Tagen', () => {
    const r = computeHealthspan(Array.from({ length: 10 }, (_, i) => day(i, {})), 30, 'M')
    expect(r.status).toBe('INSUFFICIENT_DATA')
    expect(r.validDays30).toBe(10)
    expect(r.fitnessAge).toBe(28.4)
  })
  it('gleichbleibende Werte → Pace ≈ 1,0x, Referenz 28,4', () => {
    const r = computeHealthspan(Array.from({ length: 120 }, (_, i) => day(i, {})), 30, 'M')
    expect(r.status).toBe('OK')
    expect(r.fitnessAge).toBe(28.4)
    expect(r.paceOfAging).toBeGreaterThan(0.8)
    expect(r.paceOfAging).toBeLessThan(1.3)
    expect(r.confidence).toBe(1)
  })
  it('starke Verbesserung in den letzten 30 Tagen → Pace < 0, Verschlechterung → > 1', () => {
    const better = Array.from({ length: 180 }, (_, i) => (i < 150 ? day(i, { steps: 4000, rhr: 70, sleepH: 6 }) : day(i, { steps: 12000, rhr: 52, sleepH: 8 })))
    expect(computeHealthspan(better, 30, 'M').paceOfAging).toBeLessThan(0)
    const worse = Array.from({ length: 180 }, (_, i) => (i < 150 ? day(i, {}) : day(i, { steps: 3000, rhr: 75, sleepH: 5.5, zone13Min: 0 })))
    const p = computeHealthspan(worse, 30, 'M').paceOfAging
    expect(p).toBeGreaterThan(1)
    expect(p).toBeLessThanOrEqual(3)
  })
  it('Konsistenz-Ersatz', () => {
    expect(consistencyProxy(7, [7, 7, 7, 7])).toBe(100)
    expect(consistencyProxy(5.6, [7, 7, 7, 7])).toBe(60)
    expect(consistencyProxy(7, [null, 7])).toBeNull()
  })
})

describe('Datenlücken', () => {
  it('Wochenpensum über Kalendertage, auch wenn Messtage fehlen', () => {
    const l = Array.from({ length: 30 }, (_, i) => day(i, { zone13Min: 10, ...(i < 9 ? { sleepH: null, rhr: null, steps: null } : {}) }))
    expect(windowInputs(l).zone13).toBeCloseTo(70)
    expect(windowInputs(l).steps).toBe(10900)
  })
  it('nur Schritte: Sicherheit höchstens ein Drittel', () => {
    const r = computeHealthspan(Array.from({ length: 180 }, (_, i) => day(i, { sleepH: null, rhr: null })), 30, 'M')
    expect(r.confidence).toBeCloseTo(1 / 3)
  })
  it('Health Connect füllt nur, was Intervals fehlt', () => {
    expect(dayValues(undefined, { steps: 8000, rhr: 55, sleepMin: 420 })).toEqual({ sleepH: 7, steps: 8000, rhr: 55 })
    expect(dayValues({ sleepSecs: 6 * 3600, steps: 3000, restingHR: 50 } as never, { steps: 8000, rhr: 55, sleepMin: 420 })).toEqual({ sleepH: 6, steps: 8000, rhr: 50 })
    expect(dayValues(undefined, undefined)).toEqual({ sleepH: null, steps: null, rhr: null })
  })
})

describe('Pulszonen auf Herzfrequenzreserve', () => {
  // Ruhe 50, Maximum 180: 40 % = 102, 80 % = 154
  const hrZones = [135, 151, 157, 168, 173, 178, 181]
  it('ruhiger Spaziergang unter 40 % ist kein Ausdauertraining', () => {
    expect(reserveMinutes({ hrZoneSecs: [3600, 0, 0, 0, 0, 0, 0], hrZones, avgHr: 90 }, 50, 180).mod).toBeLessThan(20)
    expect(reserveMinutes({ hrZoneSecs: [3600, 0, 0, 0, 0, 0, 0], hrZones, avgHr: 128 }, 50, 180)).toEqual({ mod: 60, hard: 0 })
  })
  it('Zone 3 wird an der 80-%-Grenze geteilt, die Summe bleibt', () => {
    const r = reserveMinutes({ hrZoneSecs: [0, 0, 600, 600, 0, 0, 0], hrZones, avgHr: 160 }, 50, 180)
    expect(r.hard).toBeCloseTo(15)
    expect(r.mod).toBeCloseTo(5)
  })
  it('ohne Grenzen gilt die grobe Regel, ohne Zonen nichts', () => {
    expect(reserveMinutes({ hrZoneSecs: [60, 60, 60, 120], hrZones: null, avgHr: 130 }, 50, 180)).toEqual({ mod: 3, hard: 2 })
    expect(reserveMinutes({ hrZoneSecs: null, hrZones, avgHr: 130 }, 50, 180)).toEqual({ mod: 0, hard: 0 })
  })
})
