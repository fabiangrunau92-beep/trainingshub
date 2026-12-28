import { describe, expect, it } from 'vitest'
import { nightSteps, stepNow } from './nightSteps'
import { minOfDay, type Shift } from './shifts'

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
const night = (from: number, to: number): Shift => ({ day: '2026-12-28', kind: 'nacht', title: 'Nachtdienst', start: from, end: to })

describe('Fahrplan für den Nachtdienst', () => {
  const s = night(at(28, 20), at(29, 6))
  const steps = nightSteps(s, { needH: 8, window: { from: 420, to: 1050, hardUntil: 1050 } })
  it('Schritte in zeitlicher Reihenfolge', () => {
    expect(steps.map((x) => x.id)).toEqual(['train', 'nap', 'start', 'coffee', 'break', 'drive', 'sleep'])
    for (let i = 1; i < steps.length; i++) expect(steps[i].from).toBeGreaterThan(steps[i - 1].from)
  })
  it('letzter Kaffee 6 h vor Dienstende, Schlaf 45 min danach', () => {
    const t = Object.fromEntries(steps.map((x) => [x.id, minOfDay(x.from)]))
    expect(t).toMatchObject({ train: 420, nap: 17 * 60 + 30, coffee: 0, drive: 360, sleep: 405 })
  })
  it('kein Vorschlaf, wenn der Tagschlaf erst kurz her ist', () => {
    expect(nightSteps(s, { needH: 8, wokeAt: at(28, 15) }).some((x) => x.id === 'nap')).toBe(false)
    expect(nightSteps(s, { needH: 8, wokeAt: at(28, 12) }).some((x) => x.id === 'nap')).toBe(true)
  })
  it('kurzer Dienst: kein Kaffee-Schritt vor Dienstbeginn', () => {
    const k = nightSteps(night(at(28, 22), at(29, 3)), { needH: 8 })
    expect(k.map((x) => x.id)).toEqual(['nap', 'start', 'break', 'drive', 'sleep'])
    expect(k.find((x) => x.id === 'start')!.text).not.toContain('Kaffee')
  })
  it('laufender Schritt', () => {
    expect(stepNow(steps, at(28, 5))).toBe(-1)
    expect(steps[stepNow(steps, at(29, 0, 30))].id).toBe('coffee')
  })
})
