import { describe, expect, it } from 'vitest'
import type { DailyRow } from '../api/queries'
import { addDaysIso } from './biometricsEngine'
import { tenseShare } from './dayHours'
import { expected, forecast, links, relative } from './brain'
import { expectedPoint, forecastPoint, linkText } from './brainText'

/** gleichverteilte Zufallszahlen mit festem Anfang */
const rng = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
const noise = (r: () => number) => r() + r() + r() + r() - 2

/** effect = Wirkung von Last und Schlaf auf Erholung und HRV; 0 = reiner Zufall */
function make(n: number, effect: number, seed = 7): DailyRow[] {
  const r = rng(seed)
  const out: DailyRow[] = []
  for (let i = 0; i < n; i++) {
    const load = r() < 0.45 ? 30 + r() * 60 : 0
    const sleepH = 7 + 1.5 * noise(r)
    const y = out[i - 1]
    const z = effect * (-(y?.load ?? 25) / 40 + 0.6 + (sleepH - 7) * 0.7) + noise(r) * 0.5
    out.push({ date: addDaysIso('2026-01-01', i), era: 0, load, sleepH, steps: 9000 + noise(r) * 2000, recovery: Math.round(Math.min(99, Math.max(1, 60 + z * 18))), hrv: 45 + z * 5, rhr: 54 + noise(r), strain: 0 } as DailyRow)
  }
  return out
}

describe('links', () => {
  it('findet eingebaute Zusammenhänge mit richtiger Richtung', () => {
    const l = links({ rows: make(160, 1), acts: [] })
    const get = (t: string, k: string) => l.find((x) => x.target === t && x.key === k)!
    expect(get('hrv', 'load')).toMatchObject({ sure: true })
    expect(get('hrv', 'load').diff).toBeLessThan(-3)
    expect(get('hrv', 'sleep').diff).toBeGreaterThan(2)
    expect(l.some((x) => x.target === 'recovery' && x.key === 'sleep')).toBe(false)
    expect(linkText(get('hrv', 'load'))).toMatch(/^Nach viel Training am Vortag liegt deine HRV im Schnitt \d+ ms tiefer als nach ruhigen Tagen\.$/)
  })
  it('meldet bei reinem Zufall fast nie etwas', () => {
    let runs = 0
    for (let s = 1; s <= 60; s++) runs += +links({ rows: make(150, 0, s * 101), acts: [] }).some((x) => x.sure)
    expect(runs).toBeLessThanOrEqual(6)
  })
  it('vergleicht ja/nein-Signale erst ab 8 Tagen je Gruppe', () => {
    const rows = make(120, 1)
    const duty = (n: number) => rows.filter((_, i) => i % 7 === 3).slice(-n).map((r) => ({ day: r.date, kind: 'nacht' as const }))
    const has = (n: number) => links({ rows, acts: [], shifts: duty(n), covered: () => true }).some((l) => l.key === 'nacht')
    expect(has(5)).toBe(false)
    expect(has(14)).toBe(true)
  })
})

it('Puls ohne Bewegung: Anteil nur aus ruhigen, wachen Stunden', () => {
  const m = { w: [70, 5, 0, 0], sd: 5, n: 100 }
  const d = { hr: Array.from({ length: 24 }, (_, h) => (h >= 14 && h < 16 ? 85 : 70)), steps: Array(24).fill(0) }
  expect(tenseShare(m, d, 7 * 60, [[22 * 60, 1440]])).toBeCloseTo(2 / 15)
  expect(tenseShare(m, d, 7 * 60, [[10 * 60, 1440]])).toBeNull()
})

describe('Vorhersage', () => {
  it('erscheint nur, wenn sie besser ist als der Schnitt', () => {
    const f = forecast(make(160, 1))!
    expect(f.check.gain).toBeGreaterThan(0.08)
    expect(f.check.err).toBeLessThan(f.check.errMean)
    expect(f.low).toBeLessThan(f.p)
    expect(f.high).toBeGreaterThan(f.p)
    expect(f.bySleep.at(-1)!.p).toBeGreaterThan(f.bySleep[0].p)
    expect(forecastPoint(f).text).not.toMatch(/NaN|undefined/)
    let shown = 0
    for (let s = 1; s <= 40; s++) shown += +!!forecast(make(150, 0, s * 77))
    expect(shown).toBeLessThanOrEqual(2)
  })
  it('kennt die Zukunft nicht: spätere Tage ändern die Erwartung für einen Tag nicht', () => {
    const rows = make(160, 1)
    const a = expected(rows.slice(0, 120))!
    const changed = rows.slice(0, 120).map((r, i) => (i === 119 ? { ...r, recovery: 5 } : r))
    expect(expected(changed)!.p).toBe(a.p)
    expect(expectedPoint(expected(changed)!).tone).toBe('warn')
  })
  it('gibt ohne genug Tage oder ohne heutigen Wert nichts aus', () => {
    expect(forecast(make(40, 1))).toBeNull()
    expect(forecast(make(160, 1).map((r, i) => (i === 159 ? { ...r, recovery: null } : r)))).toBeNull()
  })
})

it('relative vergleicht nur innerhalb einer Uhr', () => {
  const rows = make(60, 0).map((r, i) => (i < 40 ? r : { ...r, era: 1, hrv: r.hrv! + 30 }))
  const v = relative(rows, 'hrv')
  expect(v[42]).toBeNull()
  expect(Math.abs(v[55]!)).toBeLessThan(10)
})
