import { describe, expect, it } from 'vitest'
import { bestWindow, hourScore } from './weather'

const H = (h: number, temp: number, rain: number, wind = 5) => ({ t: `2026-12-21T${String(h).padStart(2, '0')}:00`, temp, rain, wind })
describe('weather', () => {
  it('trocken + mild schlägt Regen', () => expect(hourScore(H(8, 12, 0))).toBeGreaterThan(hourScore(H(8, 12, 80))))
  it('bestes Fenster', () => {
    const hours = [H(5, 10, 0), H(7, 4, 70), H(8, 5, 60), H(9, 8, 5), H(10, 10, 0), H(11, 11, 0), H(12, 3, 90)]
    const w = bestWindow(hours, '2026-12-21T00:00')!
    expect(w.start.t.slice(11, 13)).toBe('10')
  })
})
