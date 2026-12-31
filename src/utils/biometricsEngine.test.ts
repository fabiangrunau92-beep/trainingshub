import { describe, expect, it } from 'vitest'
import {
  addDaysIso,
  computeDay,
  dayStrain,
  hrvBaseline,
  recoveryFromZ,
  recoveryZone,
  sleepDebtH,
  sleepNeed,
  sleepPerformance,
  stats,
  stepLoad,
  strainFromLoad,
  targetStrain,
  zoneLoad,
  type Activity,
  type WellnessDay,
} from './biometricsEngine'

const w = (date: string, p: Partial<WellnessDay> = {}): WellnessDay => ({
  date,
  hrv: null,
  hrvSDNN: null,
  restingHR: null,
  sleepSecs: null,
  sleepScore: null,
  respiration: null,
  spO2: null,
  ctl: null,
  atl: null,
  weight: null,
  vo2max: null,
  steps: null,
  bodyFat: null,
  ...p,
})
const act = (date: string, p: Partial<Activity> = {}): Activity => ({
  id: date + Math.random(),
  date,
  start: date + 'T08:00:00',
  type: 'Ride',
  name: 'x',
  durationSec: 3600,
  distanceM: null,
  load: null,
  hrZoneSecs: null,
  hrZones: null,
  powerZoneSecs: null,
  powerZones: null,
  ftp: null,
  avgHr: null,
  maxHr: null,
  kcal: null,
  ...p,
})
/** n Tage vor `end` mit wechselnden Werten (μ=60/50, σ≈?) */
const history = (end: string, n: number, f: (i: number) => Partial<WellnessDay>) =>
  Array.from({ length: n }, (_, i) => w(addDaysIso(end, -(n - i)), f(i)))

describe('stats', () => {
  it('null bei zu wenig Werten, ignoriert null/NaN', () => {
    expect(stats([1, null, NaN])).toBeNull()
    const b = stats([2, 4, 6, null])!
    expect(b.mean).toBe(4)
    expect(b.sd).toBe(2)
    expect(b.building).toBe(true)
  })
})

describe('Recovery-Sigmoid', () => {
  it('trifft Kalibrierpunkte', () => {
    expect(recoveryFromZ(0)).toBe(65)
    expect(recoveryFromZ(1.5)).toBe(90)
    expect(recoveryFromZ(-1.5)).toBe(30)
  })
  it('bleibt in 1–99 und ist monoton', () => {
    expect(recoveryFromZ(10)).toBe(99)
    expect(recoveryFromZ(-10)).toBe(1)
    expect(recoveryFromZ(0.5)).toBeGreaterThan(recoveryFromZ(0.4))
  })
  it('Zonen', () => {
    expect(recoveryZone(67)).toBe('green')
    expect(recoveryZone(66)).toBe('yellow')
    expect(recoveryZone(33)).toBe('red')
  })
})

describe('Strain', () => {
  it('log-Formel, Deckel 21', () => {
    expect(strainFromLoad(0)).toBe(0)
    expect(strainFromLoad(22)).toBe(4.3) // 6.2*ln2
    expect(strainFromLoad(100)).toBe(10.6) // 6.2*ln(1+100/22)
    expect(strainFromLoad(100000)).toBe(21)
  })
  it('Zonen-Fallback auf der TSS-Skala: 1 h an der Schwelle = 100', () => {
    expect(zoneLoad([3600, 0, 0, 0, 0])).toBeCloseTo(30)
    expect(zoneLoad([0, 0, 0, 0, 3600, 0, 0])).toBeCloseTo(100)
    expect(zoneLoad([600, 600, 0, 0, 0])).toBeCloseTo(14.17, 1)
    expect(zoneLoad(null)).toBeNull()
    expect(zoneLoad([0, 0])).toBeNull()
  })
  it('Tages-Strain summiert Loads vor dem log, nutzt load vor Zonen', () => {
    const acts = [act('2026-12-18', { load: 50, hrZoneSecs: [6000] }), act('2026-12-18', { load: null, hrZoneSecs: [6000] })]
    expect(dayStrain(acts, '2026-12-18')).toBe(strainFromLoad(100))
    expect(dayStrain(acts, '2026-12-17')).toBe(0)
  })
  it('Schritte: 2 Last je 1.000, aufgezeichnete Wege zu Fuß zählen nicht doppelt', () => {
    const d = '2026-12-18'
    expect(stepLoad(12000, [], d)).toBeCloseTo(24)
    expect(stepLoad(null, [], d)).toBe(0)
    expect(stepLoad(12000, [act(d, { type: 'Walk', load: 6, distanceM: 3000 })], d)).toBeCloseTo(16)
    expect(stepLoad(12000, [act(d, { type: 'Run', load: 50, distanceM: 10000 })], d)).toBeCloseTo(4)
    expect(stepLoad(3000, [act(d, { type: 'Run', load: 50, distanceM: 10000 })], d)).toBe(0)
    // Radfahren macht keine Schritte, eine Einheit ohne Last zählt selbst nicht
    expect(stepLoad(12000, [act(d, { type: 'VirtualRide', load: 40, distanceM: 25000 })], d)).toBeCloseTo(24)
    expect(stepLoad(12000, [act(d, { type: 'Walk', load: null, hrZoneSecs: null, distanceM: 3000 })], d)).toBeCloseTo(24)
  })
})

describe('Schlaf', () => {
  it('Bedarf mit Strain + Schuld, max 10 h', () => {
    expect(sleepNeed(0, 0).totalH).toBe(8)
    expect(sleepNeed(20, 0).totalH).toBe(9)
    expect(sleepNeed(20, 5).totalH).toBe(10)
  })
  it('Performance gedeckelt auf 100', () => {
    expect(sleepPerformance(8 * 3600, 8)).toBe(100)
    expect(sleepPerformance(10 * 3600, 8)).toBe(100)
    expect(sleepPerformance(6 * 3600, 8)).toBe(75)
  })
  it('Schuld = Summe der Defizite der letzten 3 Nächte, ohne Messung null', () => {
    const days = [w('2026-12-18', { sleepSecs: 5 * 3600 }), w('2026-12-17', { sleepSecs: 9 * 3600 }), w('2026-12-16', { sleepSecs: null })]
    expect(sleepDebtH(days, '2026-12-19')).toBeCloseTo(3)
    expect(sleepDebtH([], '2026-12-19')).toBeNull()
  })
})

describe('computeDay', () => {
  const D = '2026-12-19'

  it('keine Daten → nodata, kein Absturz', () => {
    const m = computeDay([], [], D)
    expect(m.status).toBe('nodata')
    expect(m.recovery).toBeNull()
    expect(m.strain).toBe(0)
    expect(m.need.totalH).toBe(8)
  })

  it('wenig Historie → baseline', () => {
    const days = [...history(D, 2, () => ({ hrv: 60, restingHR: 50 })), w(D, { hrv: 60, restingHR: 50 })]
    expect(computeDay(days, [], D).status).toBe('baseline')
  })

  it('6 Tage Historie → building, Werte am Mittel ≈ 65 %', () => {
    const days = [...history(D, 6, (i) => ({ hrv: 55 + (i % 2) * 10, restingHR: 48 + (i % 2) * 4 })), w(D, { hrv: 60, restingHR: 50 })]
    const m = computeDay(days, [], D)
    expect(m.status).toBe('building')
    expect(m.recovery).toBe(65) // ohne Schlaf 60/40, beide Z=0
    expect(m.zone).toBe('yellow')
    expect(m.target).toEqual(targetStrain('yellow', null))
  })

  it('stabile Baseline + gute Werte → ok, grün', () => {
    const days = [
      ...history(D, 30, (i) => ({ hrv: 55 + (i % 2) * 10, restingHR: 48 + (i % 2) * 4, sleepSecs: 8 * 3600 })),
      w(D, { hrv: 75, restingHR: 45, sleepSecs: 8 * 3600 }),
    ]
    const m = computeDay(days, [], D)
    expect(m.status).toBe('ok')
    expect(m.sleepPct).toBe(100)
    expect(m.recovery!).toBeGreaterThanOrEqual(90)
    expect(m.zone).toBe('green')
    expect(m.target).toEqual(targetStrain('green', null))
    // Ziel wächst mit der Fitness; am Tag selbst zählt der Stand vom Vortag
    const fit = computeDay(days.map((d) => ({ ...d, ctl: d.date === D ? 99 : 60 })), [], D)
    expect(fit.target).toEqual([strainFromLoad(90), strainFromLoad(150)])
  })

  it('HRV-Fallback auf SDNN, ln-Raum mit Untergrenze 0,05, erst ab 7 Messtagen', () => {
    const days = [...history(D, 8, () => ({ hrvSDNN: 70 })), w(D, { hrvSDNN: 72 })]
    expect(hrvBaseline(days, D)!.sd).toBe(0)
    const m = computeDay(days, [], D)
    expect(m.hrv).toBe(72)
    expect(m.hrvZ).toBeCloseTo(Math.log(72 / 70) / 0.05, 5)
    expect(m.recovery).toBe(recoveryFromZ(m.hrvZ!))
    const few = computeDay([...history(D, 5, () => ({ hrvSDNN: 70 })), w(D, { hrvSDNN: 72 })], [], D)
    expect(few.hrvZ).toBeNull()
  })

  it('nur Ruhepuls vorhanden → Recovery nur aus RHR', () => {
    const days = [...history(D, 5, (i) => ({ restingHR: 50 + (i % 2) * 2 })), w(D, { restingHR: 51 })]
    const m = computeDay(days, [], D)
    expect(m.hrvZ).toBeNull()
    expect(m.recovery).toBe(recoveryFromZ(m.rhrZ!))
  })

  it('gestriger Strain erhöht Schlafbedarf', () => {
    const acts = [act(addDaysIso(D, -1), { load: 200 })]
    const m = computeDay([w(D, { sleepSecs: 8 * 3600 })], acts, D)
    expect(m.need.totalH).toBeCloseTo(8 + 0.05 * strainFromLoad(200))
    expect(m.sleepPct).toBeLessThan(100)
  })
})
