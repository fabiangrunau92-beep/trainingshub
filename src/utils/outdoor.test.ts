import { describe, expect, it } from 'vitest'
import { bestOutdoor, freeSlots, sunTimes } from './outdoor'
import type { Shift } from './shifts'

const D = '2026-12-21'
const at = (h: number, m = 0, off = 0) => new Date(2026, 11, 21 + off, h, m).getTime()
const S = (kind: Shift['kind'], a: number, b: number): Shift => ({ day: D, kind, title: '', start: a, end: b })
const H = (rain: (h: number) => number, temp = (_h: number) => 10) => Array.from({ length: 24 }, (_, h) => ({ t: `${D}T${String(h).padStart(2, '0')}:00`, temp: temp(h), rain: rain(h), wind: 5 }))
const sun = { from: 8 * 60 + 20, to: 16 * 60 + 10 }

describe('freie Zeit', () => {
  it('freier Tag: Aufstehen + 30 min bis 2 h vor der Bettzeit', () => expect(freeSlots(null, 420, -90)).toEqual([{ from: 450, to: 1230 }]))
  it('Spätdienst teilt den Tag, abends bleibt zu wenig', () => expect(freeSlots(S('spaet', at(13), at(20)), 480, 1380)).toEqual([{ from: 510, to: 720 }]))
  it('Frühdienst: nur danach', () => expect(freeSlots(S('frueh', at(8), at(15, 30)), 420, 1350)).toEqual([{ from: 975, to: 1230 }]))
  it('geteilter Dienst: nur die Zeit dazwischen', () => expect(freeSlots([S('frueh', at(8), at(11)), S('spaet', at(16), at(21))], 420, 1380)).toEqual([{ from: 705, to: 900 }]))
  it('Nachtdienst: bis zum Vorschlaf', () => expect(freeSlots(S('nacht', at(20), at(6, 0, 1)), 480, 405)).toEqual([{ from: 510, to: 1050 }]))
  it('vergangene Zeit zählt nicht', () => {
    expect(freeSlots(null, 420, -90, 900)[0].from).toBe(900)
    expect(freeSlots(null, 420, -90, 1200)).toEqual([])
  })
})
describe('Sonne', () => {
  // Tageslänge ist unabhängig von der Zeitzone des Rechners
  const len = (d: string, lat: number) => { const s = sunTimes(d, lat, 13.4)!; return (s.to - s.from + 1440) % 1440 }
  it('Berlin: Wintersonnenwende 7:39 h, Sommersonnenwende 16:50 h', () => {
    expect(Math.abs(len('2026-12-21', 52.52) - 459)).toBeLessThanOrEqual(3)
    expect(Math.abs(len('2026-06-21', 52.52) - 1010)).toBeLessThanOrEqual(3)
  })
  it('Polarnacht', () => expect(sunTimes('2026-12-21', 78, 15)).toBeNull())
})
describe('bestes Fenster', () => {
  const free = [{ from: 450, to: 1230 }]
  it('hell und trocken, höchstens 3 h, wärmste Zeit', () => {
    const w = bestOutdoor(free, sun, H(() => 0, (h) => (h >= 12 && h < 15 ? 8 : 2)))!
    expect(w).toMatchObject({ kind: 'good', from: 720, to: 900, span: { from: 500, to: 970 } })
  })
  it('Regen am Mittag: trockener Teil', () => expect(bestOutdoor(free, sun, H((h) => (h >= 11 ? 80 : 5)))).toMatchObject({ kind: 'good', from: 500, to: 660 }))
  it('nur abends trocken → dunkel', () => expect(bestOutdoor(free, sun, H((h) => (h >= 17 ? 0 : 90)))!.kind).toBe('dark'))
  it('überall nass → hell mit Regenrisiko', () => expect(bestOutdoor(free, sun, H(() => 90))).toMatchObject({ kind: 'wet', wx: { rain: 90 } }))
  it('ohne Wetter: ganze helle Zeit', () => expect(bestOutdoor(free, sun, [])).toMatchObject({ kind: 'good', from: 500, to: 970, wx: null }))
  it('kein Platz', () => expect(bestOutdoor([], sun, [])).toBeNull())
})
