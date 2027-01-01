import { describe, expect, it } from 'vitest'
import { emptyHours, fitHr, solveLinear, tensionAt, type HoursByDay } from './dayHours'
import { alertness, energyRun, hardestHour, tiredSpan, type EnergyInput } from './energyDay'
import { dataGap, energyText } from './energyText'

const base: EnergyInput = { day: '2026-12-10', recovery: 70, acts: [{ start: 17 * 60, end: 18 * 60, load: 60, foot: false }], wake: 7 * 60, end: 23 * 60, sleepH: 8, now: null, stepLoad: 0 }
const at = (i: EnergyInput, t: number) => energyRun({ ...i, now: t }).value
const strain = (l: number) => 6.2 * Math.log(1 + l / 22)

/** erfundene Tage: Puls = 70 + 8 je 1.000 Schritte ± etwas Streuung */
const days = (n: number): HoursByDay =>
  Object.fromEntries(
    Array.from({ length: n }, (_, k) => {
      const d = emptyHours()
      for (let h = 0; h < 24; h++) {
        d.steps[h] = h >= 7 && h < 23 ? ((h * 7 + k * 13) % 10) * 150 : 0
        d.hr[h] = Math.round(70 + 8 * (d.steps[h]! / 1000) + (((h * 5 + k * 3) % 7) - 3))
      }
      return [`2026-12-${String(k + 1).padStart(2, '0')}`, d]
    }),
  )
const model = (h: HoursByDay) => fitHr(h, () => 420, () => [[1380, 1440]], '2026-12-10').model

describe('Puls und Bewegung', () => {
  it('löst Gleichungen', () => {
    expect(solveLinear([[2, 1], [1, 3]], [5, 10])!.map((x) => +x.toFixed(6))).toEqual([1, 3])
    expect(solveLinear([[1, 1], [1, 1]], [1, 2])).toBeNull()
  })
  it('lernt den eigenen Zusammenhang und erkennt Puls ohne Bewegung', () => {
    const h = days(9)
    const m = model(h)!
    const d = emptyHours()
    d.steps[13] = 200
    d.steps[14] = 100
    d.hr[14] = 95
    const t = tensionAt(m, d, 14)!
    expect(t.expect).toBeGreaterThan(67)
    expect(t.expect).toBeLessThan(75)
    expect(t.z).toBeGreaterThan(2)
    // gleicher Puls beim zügigen Gehen ist normal
    d.steps[13] = 3000
    d.steps[14] = 3000
    expect(tensionAt(m, d, 14)!.z).toBeLessThan(1)
  })
  it('zu wenig Stunden: kein Urteil', () => {
    expect(fitHr(days(3), () => 420, () => []).model).toBeNull()
  })
})

describe('Energie im Tagesverlauf', () => {
  it('wache Zeit und Training zur richtigen Zeit', () => {
    expect(at({ ...base, acts: [] }, 12 * 60)).toBe(66) // 70 − 4
    expect(at(base, 17 * 60)).toBe(62) // 70 − 8
    expect(at(base, 18 * 60)).toBe(Math.round(70 - 8.8 - 2.5 * strain(60)))
  })
  it('Fahrt vor dem Tagschlaf zählt am neuen Tag nicht noch einmal', () => {
    const day = { ...base, wake: 14 * 60, end: 22 * 60, acts: [{ start: 420, end: 460, load: 40, foot: false }] }
    expect(energyRun(day).points[1].v).toBeCloseTo(69.8, 1)
    expect(energyRun(day).parts.train).toBeCloseTo(0)
    // reicht sie über das Aufstehen hinaus, zählt nur der Teil danach
    expect(energyRun({ ...day, wake: 440 }).parts.train).toBeCloseTo(-2.5 * strain(20), 1)
    // am Vortag zählt sie ganz
    expect(energyRun({ ...day, end: 1440 + 465, acts: [{ start: 1860, end: 1900, load: 40, foot: false }] }).parts.train).toBeCloseTo(-2.5 * strain(40), 1)
  })
  it('Abzüge ergeben zusammen den Stand', () => {
    const h = days(12)
    const r = energyRun({ ...base, stepLoad: 18, hours: h, model: model(h), naps: [[780, 810]], now: 21 * 60 })
    const s = r.parts
    expect(s.start + s.train + s.steps + s.awake + s.pulse + s.nap).toBeCloseTo(r.points.find((p) => p.t === 21 * 60)!.v, 0)
    expect(s.nap).toBeCloseTo(2.5)
  })
  it('stressige Stunde um 14 Uhr ist deutlich sichtbar', () => {
    const h = days(12)
    const calm = energyRun({ ...base, acts: [], hours: h, model: model(h) })
    h['2026-12-10'].hr[14] = 105
    const r = energyRun({ ...base, acts: [], hours: h, model: model(h) })
    const v = (x: typeof r, t: number) => x.points.find((p) => p.t === t)!.v
    expect(v(r, 840)).toBeCloseTo(v(calm, 840), 1)
    expect(v(r, 840) - v(r, 900)).toBeGreaterThan(5)
    expect(hardestHour(r.hours)?.t).toBe(840)
    const d = { ...r, now: null, tired: null, data: { steps: true, hr: true, learned: 100, ready: true, hrv: false } }
    expect(energyText(d)[1]).toContain('von 14 bis 15 Uhr')
    expect(dataGap(d)).toBeNull()
  })
  it('eingetippter Stress wirkt auch ohne Puls', () => {
    const a = energyRun({ ...base, acts: [] })
    const b = energyRun({ ...base, acts: [], stressed: [14 * 60 + 5] })
    expect(a.value - b.value).toBeGreaterThanOrEqual(3)
  })
  it('üblicher Puls über den ganzen Tag ändert fast nichts', () => {
    const h = days(12)
    expect(Math.abs(energyRun({ ...base, hours: h, model: model(h) }).parts.pulse)).toBeLessThan(6)
  })
  it('Schritte ohne Stundenwerte verteilen sich, Grenzen halten', () => {
    const r = energyRun({ ...base, acts: [], stepLoad: 20 })
    expect(r.parts.steps).toBeCloseTo(-2.5 * strain(20), 1)
    expect(energyRun({ ...base, recovery: 10, stepLoad: 300 }).value).toBe(5)
  })
  it('Zukunft nutzt übliche Schritte, aber keinen Puls', () => {
    const h = days(12)
    const r = energyRun({ ...base, acts: [], hours: h, model: model(h), now: 12 * 60 })
    expect(r.hours.at(-1)!.t).toBeLessThan(12 * 60)
    expect(r.points.at(-1)!.v).toBeLessThan(r.value)
  })
  it('normaler Tag ohne müde Stunden, Nachtdienst ab etwa halb zwei', () => {
    expect(alertness(23 * 60, 420, 8)).toBeCloseTo(8.9, 0)
    expect(tiredSpan(energyRun(base).points)).toBeNull()
    const night = { ...base, end: 1440 + 7 * 60 }
    const t = tiredSpan(energyRun(night).points)!
    expect(t[0]).toBeGreaterThanOrEqual(1440 + 60)
    expect(t[0]).toBeLessThanOrEqual(1440 + 120)
    const b = tiredSpan(energyRun({ ...night, naps: [[1140, 1230]] }).points)
    expect(b == null || b[0] > t[0]).toBe(true)
    expect(tiredSpan(energyRun({ ...night, sleepH: null }).points)).toBeNull()
  })
  it('kurzes Tief am frühen Morgen verdeckt die müde Nacht nicht', () => {
    const p = (l: [number, boolean][]) => l.map(([t, tired]) => ({ t, v: 50, tired }))
    expect(tiredSpan(p([[240, true], [255, true], [270, false], [1400, true], [1430, true], [1490, true]]))).toEqual([1400, 1490])
    expect(tiredSpan(p([[240, true], [270, false], [300, false]]))).toBeNull()
  })
})
