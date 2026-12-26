import { describe, expect, it } from 'vitest'
import { hourScore } from './weather'

const H = (h: number, temp: number, rain: number, wind = 5) => ({ t: `2026-12-21T${String(h).padStart(2, '0')}:00`, temp, rain, wind })
describe('weather', () => {
  it('trocken + mild schlägt Regen', () => expect(hourScore(H(8, 12, 0))).toBeGreaterThan(hourScore(H(8, 12, 80))))
})
